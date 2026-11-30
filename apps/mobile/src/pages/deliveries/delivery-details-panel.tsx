import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'

import { useCan } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { DetailsPanel } from '@/components/ui/dialog'
import { Col, Divided, Divider, Row } from '@/components/ui/layout'
import { ErrorAlert, Total } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import type { Messages } from '@/i18n/en'
import { useT } from '@/i18n/language-context'
import { deliveriesApi, type Delivery, type DeliveryLine } from '@/lib/deliveries-api'
import { dayOf, formatDateTime, formatDay, formatMoney, formatQuantity } from '@/lib/format'
import { DeliveryStatusBadge } from '@/pages/deliveries/delivery-status'
import { alpha } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

type Props = { delivery?: Delivery; currency: string; onClose: () => void; onReceive: (delivery: Delivery) => void }

export function DeliveryDetailsPanel({ delivery, currency, onClose, onReceive }: Props) {
  const t = useT()
  return (
    <DetailsPanel
      open={delivery !== undefined}
      onOpenChange={onClose}
      title={t.deliveries.number(delivery?.id ?? '')}
      badge={delivery && delivery.status !== 'received' && <DeliveryStatusBadge delivery={delivery} />}
      description={delivery && summaryText(delivery, t)}
      aside={delivery?.received_at && <ReceivedStamp day={dayOf(delivery.received_at)} />}
    >
      {delivery && (
        <Details key={delivery.id} delivery={delivery} currency={currency} onClose={onClose} onReceive={() => onReceive(delivery)} />
      )}
    </DetailsPanel>
  )
}

function ReceivedStamp({ day }: { day: string }) {
  const t = useT()
  const colors = useColors()
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{
      alignItems: 'center', marginTop: 4, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 2, borderRadius: 9,
      borderColor: alpha(colors.good, 0.7), transform: [{ rotate: '-4deg' }], opacity: 0.85,
    }}>
      <T size="xs" weight="semibold" color="good" style={{ letterSpacing: 1.2, textTransform: 'uppercase' }}>{t.deliveries.stamp}</T>
      <T size="xs" color="good" figures>{formatDay(day)}</T>
    </View>
  )
}

function summaryText(delivery: Delivery, t: Messages): string {
  const parts = [delivery.supplier.name]
  if (delivery.received_at) parts.push(t.deliveries.receivedOn(formatDateTime(delivery.received_at)))
  else if (delivery.expected_on) parts.push(t.deliveries.expectedOn(formatDay(delivery.expected_on)))
  if (delivery.invoice_number) parts.push(t.deliveries.invoice(delivery.invoice_number))
  return parts.join(' · ')
}

function Details({ delivery, currency, onClose, onReceive }: {
  delivery: Delivery
  currency: string
  onClose: () => void
  onReceive: () => void
}) {
  const queryClient = useQueryClient()
  const t = useT()
  const can = useCan()
  // Cancelling can't be undone, so the button asks once more before it does anything.
  const [confirming, setConfirming] = useState(false)

  const cancel = useMutation({
    mutationFn: () => deliveriesApi.cancel(delivery.id),
    onSuccess: () => {
      toast.success(t.deliveries.cancelled(delivery.id))
      onClose()
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['deliveries'] }),
  })

  return (
    <>
      {cancel.error && <ErrorAlert error={cancel.error} />}
      <Divided>
        {delivery.items.map((line) => <LineRow key={line.id} line={line} delivery={delivery} currency={currency} />)}
      </Divided>
      <Divider />
      <Col gap={4}>
        {delivery.received_total !== null && <Total strong label={t.deliveries.received} value={formatMoney(delivery.received_total, currency)} />}
        <Total strong={delivery.received_total === null} label={t.deliveries.ordered} value={formatMoney(delivery.ordered_total, currency)} />
      </Col>
      {delivery.status === 'ordered' && (
        <>
          <Divider />
          <Row wrap gap={8} style={{ justifyContent: 'flex-end' }}>
            {confirming ? (
              <>
                <Button variant="outline" onPress={() => setConfirming(false)}>{t.deliveries.keepIt}</Button>
                <Button variant="destructive" loading={cancel.isPending} onPress={() => cancel.mutate()}>{t.deliveries.yesCancel}</Button>
              </>
            ) : (
              <>
                {/* Cancelling is planning, receiving is shelf work: staff only receive. */}
                {can('plan') && <Button variant="outline" onPress={() => setConfirming(true)}>{t.deliveries.cancel}</Button>}
                <Button onPress={onReceive}>{t.deliveries.receiveGoods}</Button>
              </>
            )}
          </Row>
        </>
      )}
    </>
  )
}

function LineRow({ line, delivery, currency }: { line: DeliveryLine; delivery: Delivery; currency: string }) {
  const { product, batch } = line
  const ordered = formatQuantity(line.ordered_quantity, product.unit)
  const received = line.received_quantity === null ? null : Number(line.received_quantity)
  const short = received !== null && received < Number(line.ordered_quantity)
  const t = useT()

  return (
    <Row between align="flex-start" gap={16} style={{ paddingVertical: 10 }}>
      <Col style={{ flex: 1 }}>
        <T weight="medium">{product.name}</T>
        {delivery.status === 'received' && received !== null ? (
          <T color={short ? 'destructive' : 'mutedForeground'} figures>
            {received === 0 ? t.deliveries.neverArrivedOf(ordered) : t.deliveries.arrivedOf(formatQuantity(received, product.unit), ordered)}
          </T>
        ) : <T color="mutedForeground" figures>{ordered}</T>}
        {batch && (
          <T size="xs" color="mutedForeground">
            {batch.expiry_date ? t.deliveries.expires(formatDay(batch.expiry_date)) : t.deliveries.noExpiry}
            {batch.lot_code && t.deliveries.lot(batch.lot_code)}
          </T>
        )}
      </Col>
      <T color="mutedForeground" figures>{formatMoney(batch?.purchase_price ?? line.unit_cost, currency)} / {t.units[product.unit]}</T>
    </Row>
  )
}
