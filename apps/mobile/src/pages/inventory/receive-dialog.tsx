import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useCurrentUser } from '@/auth/use-auth'
import { ProductPicker } from '@/components/product-picker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { DateInput, FormField, Input, NumberInput } from '@/components/ui/field'
import { Pair } from '@/components/ui/layout'
import { Alert } from '@/components/ui/small'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { formatQuantity } from '@/lib/format'
import { type Batch, inventoryApi } from '@/lib/inventory-api'
import type { Product } from '@/lib/products-api'

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onReceived?: (batch: Batch) => void }

export function ReceiveDialog({ open, onOpenChange, onReceived }: Props) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.inventory.receive} description={t.inventory.receiveText}>
      <ReceiveForm onReceived={onReceived} onClose={() => onOpenChange(false)} />
    </Dialog>
  )
}

function ReceiveForm({ onReceived, onClose }: { onReceived?: (batch: Batch) => void; onClose: () => void }) {
  const { store } = useCurrentUser()
  const t = useT()
  const queryClient = useQueryClient()
  const [product, setProduct] = useState<Product | null>(null)
  const [quantity, setQuantity] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [lotCode, setLotCode] = useState('')
  const [purchasePrice, setPurchasePrice] = useState('')

  const receive = useMutation({
    mutationFn: (productId: number) =>
      inventoryApi.receive({
        product_id: productId,
        quantity,
        expiry_date: expiryDate || null,
        lot_code: lotCode,
        // Left empty, the batch takes the product's current purchase price.
        purchase_price: purchasePrice || null,
      }),
    onSuccess: (batch) => {
      void queryClient.invalidateQueries({ queryKey: ['batches'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success(t.inventory.received(formatQuantity(batch.received_quantity, batch.product.unit), batch.product.name))
      onReceived?.(batch)
      onClose()
    },
  })

  const error = receive.error ? toApiError(receive.error) : null
  const fieldErrors: Record<string, string> = error?.code === 'invalid_receipt'
    ? { expiry_date: error.message }
    : error?.code === 'invalid_quantity' ? { quantity: error.message } : (error?.fieldErrors ?? {})

  return (
    <>
      {error && Object.keys(fieldErrors).length === 0 && <Alert destructive>{error.message}</Alert>}
      <FormField label={t.inventory.product} required>
        <ProductPicker value={product} onChange={setProduct} />
      </FormField>
      <Pair>
        <FormField label={product ? t.inventory.quantityIn(t.units[product.unit]) : t.inventory.quantity} required error={fieldErrors.quantity}>
          <NumberInput whole={product?.unit === 'pcs'} invalid={Boolean(fieldErrors.quantity)} accessibilityLabel={t.inventory.quantity}
            value={quantity} onChangeText={setQuantity} />
        </FormField>
        <FormField label={t.inventory.purchasePriceIn(store.currency)} error={fieldErrors.purchase_price}>
          <NumberInput placeholder={product?.purchase_price} invalid={Boolean(fieldErrors.purchase_price)}
            accessibilityLabel={t.inventory.purchasePrice} value={purchasePrice} onChangeText={setPurchasePrice} />
        </FormField>
      </Pair>
      <FormField label={t.inventory.expiryDate} error={fieldErrors.expiry_date} hint={t.inventory.expiryHint}>
        <DateInput label={t.inventory.expiryDate} invalid={Boolean(fieldErrors.expiry_date)} value={expiryDate} onChange={setExpiryDate} />
      </FormField>
      <FormField label={t.inventory.lotNumber} error={fieldErrors.lot_code}>
        <Input maxLength={64} autoComplete="off" autoCorrect={false} invalid={Boolean(fieldErrors.lot_code)} accessibilityLabel={t.inventory.lotNumber}
          value={lotCode} onChangeText={setLotCode} />
      </FormField>
      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button loading={receive.isPending} disabled={!product || !(Number(quantity) > 0)} onPress={() => product && receive.mutate(product.id)}>
          {t.inventory.receive}
        </Button>
      </DialogFooter>
    </>
  )
}
