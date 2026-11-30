import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { FormField, Input, NumberInput } from '@/components/ui/field'
import { Alert } from '@/components/ui/small'
import { B, T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { formatChange, formatQuantity } from '@/lib/format'
import { type Batch, inventoryApi } from '@/lib/inventory-api'

type Props = { batch?: Batch; open: boolean; onOpenChange: (open: boolean) => void }

export function CorrectionDialog({ batch, open, onOpenChange }: Props) {
  const t = useT()
  return (
    <Dialog open={open && batch !== undefined} onOpenChange={onOpenChange} title={t.inventory.correct}
      description={batch && t.inventory.systemShows(batch.product.name, formatQuantity(batch.remaining_quantity, batch.product.unit))}>
      {batch && <CorrectionForm key={batch.id} batch={batch} onClose={() => onOpenChange(false)} />}
    </Dialog>
  )
}

function CorrectionForm({ batch, onClose }: { batch: Batch; onClose: () => void }) {
  const queryClient = useQueryClient()
  const t = useT()
  const [counted, setCounted] = useState('')
  const [reason, setReason] = useState('')
  const { unit, name } = batch.product

  // People count what is on the shelf, so they type that number and the difference follows.
  // toFixed removes the tiny errors of decimal arithmetic in JavaScript (0.1 + 0.2).
  const difference = counted === '' || !Number.isFinite(Number(counted))
    ? null
    : (Number(counted) - Number(batch.remaining_quantity)).toFixed(3)
  const changed = difference !== null && Number(difference) !== 0

  const refreshStock = () => {
    void queryClient.invalidateQueries({ queryKey: ['batches'] })
    void queryClient.invalidateQueries({ queryKey: ['products'] })
  }

  const correct = useMutation({
    mutationFn: (quantityDelta: string) =>
      inventoryApi.adjust(batch.id, { quantity_delta: quantityDelta, reason, expected_quantity: batch.remaining_quantity }),
    onSuccess: () => {
      refreshStock()
      toast.success(t.inventory.correctedTo(name, formatQuantity(counted, unit)))
      onClose()
    },
    // Refused because a colleague changed this batch: show the new number and the new difference.
    onError: refreshStock,
  })

  const error = correct.error ? toApiError(correct.error) : null
  const fieldErrors: Record<string, string> = error?.code === 'invalid_quantity' ? { counted: error.message } : (error?.fieldErrors ?? {})

  return (
    <>
      {error && Object.keys(fieldErrors).length === 0 && (
        <Alert destructive>{error.code === 'stock_changed' ? t.inventory.checkCount(error.message) : error.message}</Alert>
      )}
      <FormField label={t.inventory.countedIn(t.units[unit])} required error={fieldErrors.counted}>
        <NumberInput whole={unit === 'pcs'} invalid={Boolean(fieldErrors.counted)} accessibilityLabel={t.inventory.countedIn(t.units[unit])}
          value={counted} onChangeText={setCounted} />
      </FormField>
      <FormField label={t.inventory.reason} required error={fieldErrors.reason}>
        <Input maxLength={200} placeholder={t.inventory.stocktaking} invalid={Boolean(fieldErrors.reason)} accessibilityLabel={t.inventory.reason}
          value={reason} onChangeText={setReason} />
      </FormField>
      {difference !== null && (
        <T color="mutedForeground">
          {changed
            ? <>{t.inventory.difference} <B weight="medium">{formatChange(difference, unit)}</B></>
            : t.inventory.nothingToCorrect}
        </T>
      )}
      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button loading={correct.isPending} disabled={!changed || reason.trim() === ''} onPress={() => difference !== null && correct.mutate(difference)}>
          {t.inventory.saveCorrection}
        </Button>
      </DialogFooter>
    </>
  )
}
