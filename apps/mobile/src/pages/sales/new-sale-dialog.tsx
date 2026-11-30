import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useCurrentUser } from '@/auth/use-auth'
import { linesCents, type ProductLine, ProductLineRow, withProduct } from '@/components/product-line-row'
import { ProductPicker } from '@/components/product-picker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { Divided, Divider } from '@/components/ui/layout'
import { Alert, Total } from '@/components/ui/small'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { formatMoney } from '@/lib/format'
import { salesApi } from '@/lib/sales-api'

export function NewSaleDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.newSale.button} description={t.sales.newText}>
      <SaleForm onClose={() => onOpenChange(false)} />
    </Dialog>
  )
}

function SaleForm({ onClose }: { onClose: () => void }) {
  const { store } = useCurrentUser()
  const t = useT()
  const queryClient = useQueryClient()
  const [cart, setCart] = useState<ProductLine[]>([])

  const refreshStock = () => {
    void queryClient.invalidateQueries({ queryKey: ['batches'] })
    void queryClient.invalidateQueries({ queryKey: ['products'] })
  }

  const record = useMutation({
    mutationFn: () =>
      salesApi.create({
        items: cart.map(({ product, quantity, unitPrice }) => ({ product_id: product.id, quantity, unit_price: unitPrice })),
      }),
    onSuccess: (sale) => {
      void queryClient.invalidateQueries({ queryKey: ['sales'] })
      refreshStock()
      toast.success(t.sales.recorded(formatMoney(sale.total, store.currency)))
      onClose()
    },
    // A refusal can mean the stock changed, so the picker should show the real numbers.
    onError: refreshStock,
  })

  const change = (next: (current: ProductLine[]) => ProductLine[]) => {
    if (record.isError) record.reset()
    setCart(next)
  }
  const error = record.error ? toApiError(record.error) : null

  return (
    <>
      {error && <Alert destructive>{error.fieldErrors.items ?? error.message}</Alert>}
      <ProductPicker value={null} placeholder={t.sales.addProduct}
        onChange={(product) => change((lines) => withProduct(lines, product, product.sale_price))} />
      {cart.length > 0 && (
        <Divided label={t.sales.inThisSale}>
          {cart.map((line) => (
            <ProductLineRow key={line.product.id} line={line} priceLabel={t.sales.price} currency={store.currency}
              onChange={(changes) => change((lines) => lines.map((item) => (item.product.id === line.product.id ? { ...item, ...changes } : item)))}
              onRemove={() => change((lines) => lines.filter((item) => item.product.id !== line.product.id))} />
          ))}
        </Divided>
      )}
      <Divider />
      <Total strong large label={t.sales.total} value={formatMoney(linesCents(cart) / 100, store.currency)} />
      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button loading={record.isPending} disabled={cart.length === 0} onPress={() => record.mutate()}>{t.sales.record}</Button>
      </DialogFooter>
    </>
  )
}
