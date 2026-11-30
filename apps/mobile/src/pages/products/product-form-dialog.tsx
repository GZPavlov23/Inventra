import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { FormField, Input, NumberInput } from '@/components/ui/field'
import { Pair, Row } from '@/components/ui/layout'
import { Select } from '@/components/ui/menu'
import { Alert } from '@/components/ui/small'
import { B, T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { formatMoney, formatPercent, marginPercent, markupPercent } from '@/lib/format'
import { type Product, productsApi, type ProductInput, type ProductUnit } from '@/lib/products-api'
import { suppliersApi } from '@/lib/suppliers-api'
import { CategoryPicker } from '@/pages/products/category-picker'
import { RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

const EMPTY_PRODUCT: ProductInput = {
  name: '', brand: '', category: '', barcode: '', unit: 'pcs', purchase_price: '', sale_price: '', supplier_id: null,
}
// A Select can't hold an empty value, so "no supplier" needs a name of its own.
const NO_SUPPLIER = 'none'
const UNITS: ProductUnit[] = ['pcs', 'kg', 'l']

// The sale price for a markup on top of the purchase price, in whole cents so 1.005 can't round
// the wrong way. Empty while either number is missing or isn't a number.
function priceWithMarkup(purchasePrice: string, markup: string): string {
  if (purchasePrice === '' || markup === '') return ''
  const cents = Math.round(Number(purchasePrice) * 100)
  const percent = Number(markup)
  if (!Number.isFinite(cents) || !Number.isFinite(percent)) return ''
  return (Math.round(cents * (1 + percent / 100)) / 100).toFixed(2)
}

function toFormValues(product: Product): ProductInput {
  return {
    name: product.name,
    brand: product.brand ?? '',
    category: product.category ?? '',
    barcode: product.barcode ?? '',
    unit: product.unit,
    purchase_price: product.purchase_price,
    sale_price: product.sale_price,
    supplier_id: product.supplier?.id ?? null,
  }
}

type Props = {
  // With a product it edits that product; without one it creates a new product.
  product?: Product
  // What is already known about a new product, such as the barcode that was just scanned.
  start?: Partial<ProductInput>
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: (product: Product) => void
}

export function ProductFormDialog({ product, start, open, onOpenChange, onSaved }: Props) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={product ? t.products.editTitle : t.products.add}
      description={product ? t.products.editText : t.products.addText}>
      <ProductForm key={product?.id} product={product} start={start} onSaved={onSaved} onClose={() => onOpenChange(false)} />
    </Dialog>
  )
}

function ProductForm({ product, start, onSaved, onClose }: {
  product?: Product
  start?: Partial<ProductInput>
  onSaved?: (product: Product) => void
  onClose: () => void
}) {
  const { store } = useCurrentUser()
  const t = useT()
  const queryClient = useQueryClient()
  const initialValues = product ? toFormValues(product) : { ...EMPTY_PRODUCT, ...start }
  const [form, setForm] = useState<ProductInput>(initialValues)
  // What the person typed into the markup field. Empty means the field only shows the markup of
  // the two prices; once typed, the sale price follows it, also when the purchase price changes.
  const [typedMarkup, setTypedMarkup] = useState<string | null>(null)

  const suppliers = useQuery({ queryKey: ['suppliers', 'choices'], queryFn: suppliersApi.choices })
  const choices = suppliers.data?.items ?? []
  // A product keeps a supplier that was archived, so it stays in the list for this product only.
  const current = product?.supplier
  const keepCurrent = current && !choices.some((choice) => choice.id === current.id)

  const save = useMutation({
    mutationFn: (values: ProductInput) => (product ? productsApi.update(product.id, values) : productsApi.create(values)),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success(product ? t.products.saved(saved.name) : t.products.added(saved.name))
      onSaved?.(saved)
      onClose()
    },
  })

  const update = <Field extends keyof ProductInput>(field: Field, value: ProductInput[Field]) => {
    setForm((values) => ({ ...values, [field]: value }))
    if (save.isError) save.reset()
  }

  const error = save.error ? toApiError(save.error) : null
  // The server's conflicts each belong to one field: a taken barcode or a unit that is locked.
  const fieldErrors: Record<string, string> =
    error?.code === 'conflict' ? { barcode: error.message }
      : error?.code === 'unit_locked' ? { unit: error.message }
        : error?.code === 'supplier_archived' ? { supplier_id: error.message }
          : (error?.fieldErrors ?? {})

  const bothPrices = Boolean(form.purchase_price && form.sale_price)
  const markup = bothPrices ? markupPercent(form.purchase_price, form.sale_price) : null
  const margin = bothPrices ? marginPercent(form.purchase_price, form.sale_price) : null
  const shownMarkup = typedMarkup ?? (markup === null || !Number.isFinite(markup) ? '' : String(Math.round(markup * 10) / 10))

  const changePurchasePrice = (value: string) => {
    update('purchase_price', value)
    if (typedMarkup !== null) {
      const price = priceWithMarkup(value, typedMarkup)
      if (price) update('sale_price', price)
    }
  }
  const changeMarkup = (value: string) => {
    setTypedMarkup(value)
    const price = priceWithMarkup(form.purchase_price, value)
    if (price) update('sale_price', price)
  }
  const changeSalePrice = (value: string) => {
    // A price typed by hand wins: the markup goes back to showing what it comes to.
    setTypedMarkup(null)
    update('sale_price', value)
  }
  const hasChanges = JSON.stringify(form) !== JSON.stringify(initialValues)
  const filled = form.name.trim() !== '' && bothPrices

  return (
    <>
      {error && Object.keys(fieldErrors).length === 0 && <Alert destructive>{error.message}</Alert>}

      <FormField label={t.products.name} required error={fieldErrors.name}>
        <Input maxLength={200} invalid={Boolean(fieldErrors.name)} placeholder={t.products.namePlaceholder} accessibilityLabel={t.products.name}
          value={form.name} onChangeText={(text) => update('name', text)} />
      </FormField>
      <FormField label={t.products.brand} error={fieldErrors.brand}>
        <Input maxLength={120} invalid={Boolean(fieldErrors.brand)} accessibilityLabel={t.products.brand}
          value={form.brand} onChangeText={(text) => update('brand', text)} />
      </FormField>
      <FormField label={t.products.category} error={fieldErrors.category}>
        <CategoryPicker invalid={Boolean(fieldErrors.category)} value={form.category} onChange={(category) => update('category', category)} />
      </FormField>
      <Pair>
        <FormField label={t.products.barcode} error={fieldErrors.barcode}>
          <Input keyboardType="number-pad" maxLength={14} autoComplete="off" invalid={Boolean(fieldErrors.barcode)} accessibilityLabel={t.products.barcode}
            value={form.barcode} onChangeText={(text) => update('barcode', text)} />
        </FormField>
        <FormField label={t.products.soldBy} required error={fieldErrors.unit}>
          <Select value={form.unit} label={t.products.soldBy} invalid={Boolean(fieldErrors.unit)} onChange={(unit) => update('unit', unit)}
            options={UNITS.map((value) => ({ value, label: t.products.units[value] }))} />
        </FormField>
      </Pair>
      <FormField label={t.products.supplier} error={fieldErrors.supplier_id}>
        <Select
          label={t.products.supplier}
          invalid={Boolean(fieldErrors.supplier_id)}
          value={form.supplier_id === null ? NO_SUPPLIER : String(form.supplier_id)}
          onChange={(value) => update('supplier_id', value === NO_SUPPLIER ? null : Number(value))}
          options={[
            { value: NO_SUPPLIER, label: t.products.noSupplier },
            ...(current && keepCurrent ? [{ value: String(current.id), label: `${current.name}${current.active ? '' : t.products.archivedSuffix}` }] : []),
            ...choices.map((choice) => ({ value: String(choice.id), label: choice.name })),
          ]}
        />
      </FormField>
      <Pair>
        <FormField label={t.products.purchasePriceIn(store.currency)} required error={fieldErrors.purchase_price}>
          <NumberInput invalid={Boolean(fieldErrors.purchase_price)} accessibilityLabel={t.products.purchasePrice}
            value={form.purchase_price} onChangeText={changePurchasePrice} />
        </FormField>
        {/* Only a help for typing: the server keeps the two prices, the markup follows from them. */}
        <FormField label={t.products.markupField} hint={t.products.markupHint}>
          <NumberInput negative accessibilityLabel={t.products.markup} value={shownMarkup} onChangeText={changeMarkup} />
        </FormField>
      </Pair>
      <FormField label={t.products.salePriceIn(store.currency)} required error={fieldErrors.sale_price}>
        <NumberInput invalid={Boolean(fieldErrors.sale_price)} accessibilityLabel={t.products.salePrice}
          value={form.sale_price} onChangeText={changeSalePrice} />
      </FormField>

      {form.sale_price !== '' && (
        <ShelfLabel name={form.name} barcode={form.barcode} price={form.sale_price} unit={form.unit} currency={store.currency} />
      )}
      {margin !== null && Number.isFinite(margin) && (
        <T color={margin < 0 ? 'destructive' : 'mutedForeground'}>
          {margin < 0 ? t.products.belowPurchase : ''}
          {t.products.marginLabel} <B weight="medium">{formatPercent(margin)}</B>
        </T>
      )}

      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button loading={save.isPending} disabled={!filled || (Boolean(product) && !hasChanges)} onPress={() => save.mutate(form)}>
          {product ? t.products.saveChanges : t.products.add}
        </Button>
      </DialogFooter>
    </>
  )
}

// How the price will read on the shelf, so a typo like 15.90 instead of 1.59 is caught here.
function ShelfLabel({ name, barcode, price, unit, currency }: {
  name: string
  barcode: string
  price: string
  unit: ProductUnit
  currency: string
}) {
  const t = useT()
  const colors = useColors()
  return (
    <View aria-label={t.products.labelPreview} style={{
      flexDirection: 'row', overflow: 'hidden', borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
    }}>
      <View style={{ width: 6, backgroundColor: colors.primary }} />
      <Row between align="flex-end" gap={16} style={{ flex: 1, paddingHorizontal: 12, paddingVertical: 8 }}>
        <View style={{ flex: 1 }}>
          <T weight="medium" numberOfLines={1}>{name || t.products.productName}</T>
          <T size="xs" color="mutedForeground" figures>{barcode || '—'}</T>
        </View>
        <T size="xl" weight="medium" figures>
          {formatMoney(price, currency)}
          <T size="xs" color="mutedForeground"> / {t.units[unit]}</T>
        </T>
      </Row>
    </View>
  )
}
