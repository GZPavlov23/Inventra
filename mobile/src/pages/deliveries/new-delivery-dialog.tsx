import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'

import { useCurrentUser } from '@/auth/use-auth'
import { linesCents, type ProductLine, ProductLineRow, withProduct } from '@/components/product-line-row'
import { ProductPicker } from '@/components/product-picker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { DateInput, FormField } from '@/components/ui/field'
import { Divided, Divider } from '@/components/ui/layout'
import { Select } from '@/components/ui/menu'
import { Alert, Total } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { deliveriesApi, type Delivery } from '@/lib/deliveries-api'
import { formatMoney } from '@/lib/format'
import { suppliersApi } from '@/lib/suppliers-api'

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onCreated?: (delivery: Delivery) => void }

export function NewDeliveryDialog({ open, onOpenChange, onCreated }: Props) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.deliveries.new} description={t.deliveries.newText}>
      <DeliveryForm onCreated={onCreated} onClose={() => onOpenChange(false)} />
    </Dialog>
  )
}

function DeliveryForm({ onCreated, onClose }: { onCreated?: (delivery: Delivery) => void; onClose: () => void }) {
  const { store } = useCurrentUser()
  const t = useT()
  const queryClient = useQueryClient()
  const [supplierId, setSupplierId] = useState('')
  const [expectedOn, setExpectedOn] = useState('')
  const [lines, setLines] = useState<ProductLine[]>([])
  const suppliers = useQuery({ queryKey: ['suppliers', 'choices'], queryFn: suppliersApi.choices })

  const create = useMutation({
    mutationFn: () =>
      deliveriesApi.create({
        supplier_id: Number(supplierId),
        expected_on: expectedOn || null,
        items: lines.map(({ product, quantity, unitPrice }) => ({ product_id: product.id, quantity, unit_cost: unitPrice })),
      }),
    onSuccess: (delivery) => {
      void queryClient.invalidateQueries({ queryKey: ['deliveries'] })
      toast.success(t.deliveries.added(delivery.id, delivery.supplier.name))
      onCreated?.(delivery)
      onClose()
    },
  })

  const change = (next: (current: ProductLine[]) => ProductLine[]) => {
    if (create.isError) create.reset()
    setLines(next)
  }

  if (suppliers.data?.total === 0) {
    return (
      <>
        <T color="mutedForeground">{t.deliveries.noSuppliers}</T>
        <DialogFooter>
          <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
          <Button onPress={() => {
            onClose()
            router.push('/suppliers')
          }}>
            {t.deliveries.goToSuppliers}
          </Button>
        </DialogFooter>
      </>
    )
  }

  const error = create.error ? toApiError(create.error) : null
  const fieldErrors: Record<string, string> = error?.code === 'invalid_receipt' ? { expected_on: error.message } : (error?.fieldErrors ?? {})

  return (
    <>
      {error && !fieldErrors.expected_on && <Alert destructive>{fieldErrors.items ?? error.message}</Alert>}
      <FormField label={t.deliveries.supplier} required>
        <Select value={supplierId} onChange={setSupplierId} label={t.deliveries.supplier} placeholder={t.deliveries.chooseSupplier}
          options={(suppliers.data?.items ?? []).map((supplier) => ({ value: String(supplier.id), label: supplier.name }))} />
      </FormField>
      <FormField label={t.deliveries.expectedLabel} error={fieldErrors.expected_on}>
        <DateInput label={t.deliveries.expectedLabel} invalid={Boolean(fieldErrors.expected_on)} value={expectedOn} onChange={setExpectedOn} />
      </FormField>
      <ProductPicker value={null} placeholder={t.sales.addProduct}
        onChange={(product) => change((current) => withProduct(current, product, product.purchase_price))} />
      {lines.length > 0 && (
        <Divided label={t.deliveries.inThisDelivery}>
          {lines.map((line) => (
            <ProductLineRow key={line.product.id} line={line} priceLabel={t.deliveries.cost} currency={store.currency}
              onChange={(changes) => change((current) => current.map((item) => (item.product.id === line.product.id ? { ...item, ...changes } : item)))}
              onRemove={() => change((current) => current.filter((item) => item.product.id !== line.product.id))} />
          ))}
        </Divided>
      )}
      <Divider />
      <Total strong large label={t.deliveries.total} value={formatMoney(linesCents(lines) / 100, store.currency)} />
      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button loading={create.isPending} disabled={lines.length === 0 || !supplierId} onPress={() => create.mutate()}>{t.deliveries.add}</Button>
      </DialogFooter>
    </>
  )
}
