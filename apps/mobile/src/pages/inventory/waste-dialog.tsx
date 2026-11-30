import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { FormField, NumberInput } from '@/components/ui/field'
import { Pair } from '@/components/ui/layout'
import { Select } from '@/components/ui/menu'
import { Alert } from '@/components/ui/small'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { formatQuantity } from '@/lib/format'
import { type Batch, inventoryApi, type WasteReason } from '@/lib/inventory-api'

const REASONS: WasteReason[] = ['expired', 'damaged', 'other']

type Props = { batch?: Batch; open: boolean; onOpenChange: (open: boolean) => void }

export function WasteDialog({ batch, open, onOpenChange }: Props) {
  const t = useT()
  return (
    <Dialog open={open && batch !== undefined} onOpenChange={onOpenChange} title={t.inventory.writeOffTitle} dismissable
      description={batch && t.inventory.leftInBatch(batch.product.name, formatQuantity(batch.remaining_quantity, batch.product.unit))}>
      {batch && <WasteForm key={batch.id} batch={batch} onClose={() => onOpenChange(false)} />}
    </Dialog>
  )
}

function WasteForm({ batch, onClose }: { batch: Batch; onClose: () => void }) {
  const queryClient = useQueryClient()
  const t = useT()
  // Most often the whole batch goes, and an expired batch goes because it expired.
  const [quantity, setQuantity] = useState(String(Number(batch.remaining_quantity)))
  const [reason, setReason] = useState<WasteReason>(batch.expiry_status === 'expired' ? 'expired' : 'damaged')
  const { unit, name } = batch.product

  const refreshStock = () => {
    void queryClient.invalidateQueries({ queryKey: ['batches'] })
    void queryClient.invalidateQueries({ queryKey: ['products'] })
  }

  const writeOff = useMutation({
    mutationFn: () => inventoryApi.writeOff(batch.id, { quantity, reason }),
    onSuccess: () => {
      refreshStock()
      toast.success(t.inventory.writtenOff(formatQuantity(quantity, unit), name))
      onClose()
    },
    // A refusal can mean a colleague changed this batch meanwhile, so show the real numbers.
    onError: refreshStock,
  })

  const error = writeOff.error ? toApiError(writeOff.error) : null
  const fieldErrors: Record<string, string> = error?.code === 'insufficient_stock' || error?.code === 'invalid_quantity'
    ? { quantity: error.message }
    : (error?.fieldErrors ?? {})

  return (
    <>
      {error && Object.keys(fieldErrors).length === 0 && <Alert destructive>{error.message}</Alert>}
      <Pair>
        <FormField label={t.inventory.quantityIn(t.units[unit])} required error={fieldErrors.quantity}>
          <NumberInput whole={unit === 'pcs'} selectTextOnFocus invalid={Boolean(fieldErrors.quantity)} accessibilityLabel={t.inventory.quantity}
            value={quantity} onChangeText={setQuantity} />
        </FormField>
        <FormField label={t.inventory.reason} required error={fieldErrors.reason}>
          <Select value={reason} onChange={setReason} label={t.inventory.reason}
            options={REASONS.map((value) => ({ value, label: t.inventory.reasons[value] }))} />
        </FormField>
      </Pair>
      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button variant="destructive" loading={writeOff.isPending} disabled={!(Number(quantity) > 0)} onPress={() => writeOff.mutate()}>
          {t.inventory.writeOff}
        </Button>
      </DialogFooter>
    </>
  )
}
