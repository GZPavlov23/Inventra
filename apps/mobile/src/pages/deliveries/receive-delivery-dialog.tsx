import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { DateInput, FormField, Input, NumberInput } from '@/components/ui/field'
import { Col, Divided, Divider, Pair, Row } from '@/components/ui/layout'
import { ErrorAlert, Total } from '@/components/ui/small'
import { B, T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { deliveriesApi, type Delivery, type DeliveryLine } from '@/lib/deliveries-api'
import { formatDay, formatMoney, formatQuantity, lineCents } from '@/lib/format'

type ArrivedLine = { quantity: string; expiryDate: string; lotCode: string; unitCost: string }

function asArrivedInFull(line: DeliveryLine): ArrivedLine {
  return { quantity: String(Number(line.ordered_quantity)), expiryDate: '', lotCode: '', unitCost: line.unit_cost }
}

type Props = { delivery?: Delivery; currency: string; onClose: () => void }

export function ReceiveDeliveryDialog({ delivery, currency, onClose }: Props) {
  const t = useT()
  return (
    <Dialog open={delivery !== undefined} onOpenChange={onClose} title={t.deliveries.receiveNumber(delivery?.id ?? '')} description={t.deliveries.receiveText}>
      {delivery && <ReceiveForm key={delivery.id} delivery={delivery} currency={currency} onClose={onClose} />}
    </Dialog>
  )
}

function ReceiveForm({ delivery, currency, onClose }: { delivery: Delivery; currency: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const t = useT()
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [arrived, setArrived] = useState<Record<number, ArrivedLine>>(() =>
    Object.fromEntries(delivery.items.map((line) => [line.id, asArrivedInFull(line)])),
  )

  const receive = useMutation({
    mutationFn: () =>
      deliveriesApi.receive(delivery.id, {
        invoice_number: invoiceNumber,
        items: delivery.items.map((line) => {
          const { quantity, expiryDate, lotCode, unitCost } = arrived[line.id]
          return { item_id: line.id, quantity, expiry_date: expiryDate || null, lot_code: lotCode, unit_cost: unitCost }
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['deliveries'] })
      void queryClient.invalidateQueries({ queryKey: ['batches'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success(t.deliveries.wasReceived(delivery.id))
      onClose()
    },
    // A refusal can mean someone else already received it, so the list should show the truth.
    onError: () => void queryClient.invalidateQueries({ queryKey: ['deliveries'] }),
  })

  const updateLine = (lineId: number, changes: Partial<ArrivedLine>) => {
    if (receive.isError) receive.reset()
    setArrived((current) => ({ ...current, [lineId]: { ...current[lineId], ...changes } }))
  }

  const lines = Object.values(arrived)
  const totalCents = lines.reduce((sum, line) => sum + lineCents(line.quantity, line.unitCost), 0)
  const nothingArrived = lines.every((line) => Number(line.quantity) === 0)

  return (
    <>
      {receive.error && <ErrorAlert error={receive.error} />}
      <Col gap={2}>
        <Total label={t.deliveries.from} value={delivery.supplier.name} strong />
        <Total label={t.deliveries.ordered} value={formatDay(delivery.created_at.slice(0, 10))} />
        {delivery.expected_on && <Total label={t.deliveries.expected} value={formatDay(delivery.expected_on)} />}
      </Col>
      <FormField label={t.deliveries.invoiceNumber}>
        <Input maxLength={64} autoComplete="off" autoCorrect={false} accessibilityLabel={t.deliveries.invoiceNumber}
          value={invoiceNumber} onChangeText={setInvoiceNumber} />
      </FormField>
      <Divider dashed />
      <Divided dashed label={t.deliveries.inThisDelivery}>
        {delivery.items.map((line, index) => (
          <ArrivedRow key={line.id} number={index + 1} line={line} arrived={arrived[line.id]} onChange={(changes) => updateLine(line.id, changes)} />
        ))}
      </Divided>
      <Divider />
      <Total strong large label={t.deliveries.totalAtPrices} value={formatMoney(totalCents / 100, currency)} />
      {nothingArrived && <T color="mutedForeground">{t.deliveries.nothingArrived}</T>}
      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.deliveries.back}</Button>
        <Button loading={receive.isPending} disabled={nothingArrived} onPress={() => receive.mutate()}>{t.deliveries.receiveGoods}</Button>
      </DialogFooter>
    </>
  )
}

function ArrivedRow({ number, line, arrived, onChange }: {
  number: number
  line: DeliveryLine
  arrived: ArrivedLine
  onChange: (changes: Partial<ArrivedLine>) => void
}) {
  const { product } = line
  const missing = Number(arrived.quantity) === 0
  const t = useT()

  return (
    <Col gap={10} style={{ paddingVertical: 14 }}>
      <Row between align="baseline">
        <T weight="medium" figures style={{ flex: 1 }}><B weight="medium" color="mutedForeground">{String(number).padStart(2, '0')}</B>  {product.name}</T>
        <T size="xs" color="mutedForeground" figures>{t.deliveries.orderedAmount(formatQuantity(line.ordered_quantity, product.unit))}</T>
      </Row>
      <Pair>
        <FormField small label={t.deliveries.arrived}>
          <NumberInput whole={product.unit === 'pcs'} selectTextOnFocus accessibilityLabel={t.shared.fieldOf(t.deliveries.arrived, product.name)}
            value={arrived.quantity} onChangeText={(quantity) => onChange({ quantity })} />
        </FormField>
        <FormField small label={t.deliveries.cost}>
          <NumberInput selectTextOnFocus editable={!missing} accessibilityLabel={t.shared.fieldOf(t.deliveries.cost, product.name)}
            value={arrived.unitCost} onChangeText={(unitCost) => onChange({ unitCost })} />
        </FormField>
      </Pair>
      <FormField small label={t.deliveries.expiryDate}>
        <DateInput label={t.deliveries.expiryDate} disabled={missing} value={arrived.expiryDate} onChange={(expiryDate) => onChange({ expiryDate })} />
      </FormField>
      <FormField small label={t.deliveries.lotLabel}>
        <Input maxLength={64} autoComplete="off" autoCorrect={false} editable={!missing}
          accessibilityLabel={t.shared.fieldOf(t.deliveries.lotLabel, product.name)}
          value={arrived.lotCode} onChangeText={(lotCode) => onChange({ lotCode })} />
      </FormField>
    </Col>
  )
}
