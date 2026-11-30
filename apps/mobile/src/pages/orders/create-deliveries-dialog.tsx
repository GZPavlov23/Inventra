import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { DateInput, FormField } from '@/components/ui/field'
import { Col, Divided, Row } from '@/components/ui/layout'
import { ErrorAlert } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { deliveriesApi } from '@/lib/deliveries-api'
import type { OrderLine } from '@/lib/forecasts-api'
import { formatMoney, lineCents } from '@/lib/format'
import type { SupplierRef } from '@/lib/suppliers-api'

type FormProps = {
  // Only the lines with something to order.
  lines: OrderLine[]
  quantityOf: (line: OrderLine) => string
  currency: string
  onCreated: () => void
}

export function CreateDeliveriesDialog({ open, onOpenChange, ...form }: FormProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.orders.create} description={t.orders.dialogText} dismissable>
      <DeliveriesForm {...form} onClose={() => onOpenChange(false)} />
    </Dialog>
  )
}

type SupplierGroup = { supplier: SupplierRef; lines: OrderLine[] }

function groupBySupplier(lines: OrderLine[]): SupplierGroup[] {
  const groups = new Map<number, SupplierGroup>()
  for (const line of lines) {
    if (!line.supplier) continue
    const group = groups.get(line.supplier.id) ?? { supplier: line.supplier, lines: [] }
    group.lines.push(line)
    groups.set(line.supplier.id, group)
  }
  return [...groups.values()]
}

function DeliveriesForm({ lines, quantityOf, currency, onClose, onCreated }: FormProps & { onClose: () => void }) {
  const queryClient = useQueryClient()
  const t = useT()
  const [expectedOn, setExpectedOn] = useState('')

  const ready = lines.filter((line) => line.supplier?.active)
  const leftOut = lines.filter((line) => !line.supplier?.active)
  const groups = groupBySupplier(ready)
  const costOf = (group: SupplierGroup) => group.lines.reduce((sum, line) => sum + lineCents(quantityOf(line), line.unit_cost), 0)

  const create = useMutation({
    mutationFn: () =>
      deliveriesApi.fromOrder({
        expected_on: expectedOn || null,
        items: ready.map((line) => ({ product_id: line.product.id, quantity: quantityOf(line), unit_cost: line.unit_cost })),
      }),
    onSuccess: (deliveries) => {
      void queryClient.invalidateQueries({ queryKey: ['deliveries'] })
      // What is on the way now doesn't need ordering again.
      void queryClient.invalidateQueries({ queryKey: ['sales', 'orders'] })
      toast.success(t.orders.created(deliveries.length), {
        action: { label: t.orders.view, onClick: () => router.push('/deliveries') },
      })
      onCreated()
      onClose()
    },
  })

  return (
    <>
      {create.error && <ErrorAlert error={create.error} />}
      {groups.length > 0 && (
        <Divided label={t.orders.toCreate}>
          {groups.map((group) => (
            <Row key={group.supplier.id} between align="flex-start" gap={16} style={{ paddingVertical: 10 }}>
              <Col style={{ flex: 1 }}>
                <T weight="medium">{group.supplier.name}</T>
                <T color="mutedForeground">{group.lines.map((line) => line.product.name).join(', ')}</T>
              </Col>
              <T weight="medium" figures>{formatMoney(costOf(group) / 100, currency)}</T>
            </Row>
          ))}
        </Divided>
      )}
      {leftOut.length > 0 && <T color="warningForeground">{t.orders.leftOut(leftOut.map((line) => line.product.name).join(', '))}</T>}
      {groups.length > 0 && (
        <FormField label={t.orders.expectedOn}>
          <DateInput label={t.orders.expectedOn} value={expectedOn} onChange={setExpectedOn} />
        </FormField>
      )}
      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button loading={create.isPending} disabled={groups.length === 0} onPress={() => create.mutate()}>{t.orders.createCount(groups.length)}</Button>
      </DialogFooter>
    </>
  )
}
