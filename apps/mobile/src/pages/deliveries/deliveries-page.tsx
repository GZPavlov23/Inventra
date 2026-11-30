import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Plus, Truck } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable } from 'react-native'

import { useCan, useCurrentUser } from '@/auth/use-auth'
import { NewRow } from '@/components/new-row'
import { Pagination } from '@/components/pagination'
import { Button } from '@/components/ui/button'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { Tabs } from '@/components/ui/menu'
import { Empty, ErrorAlert, ListSkeleton } from '@/components/ui/small'
import { B, PageTitle, T } from '@/components/ui/text'
import { PAGE_SIZE, useListParams, useReturnToLastPage } from '@/hooks/use-list-params'
import type { Messages } from '@/i18n/en'
import { useT } from '@/i18n/language-context'
import { deliveriesApi, type Delivery, type DeliveryFilter } from '@/lib/deliveries-api'
import { formatDateTime, formatDay, formatMoney } from '@/lib/format'
import { DeliveryDetailsPanel } from '@/pages/deliveries/delivery-details-panel'
import { DeliveryStatusBadge } from '@/pages/deliveries/delivery-status'
import { NewDeliveryDialog } from '@/pages/deliveries/new-delivery-dialog'
import { ReceiveDeliveryDialog } from '@/pages/deliveries/receive-delivery-dialog'

const STATUSES: DeliveryFilter[] = ['ordered', 'received', 'cancelled', 'all']
const LINES_SHOWN = 2

export function DeliveriesPage() {
  const { store } = useCurrentUser()
  const t = useT()
  const can = useCan()
  const { params, page, updateParams } = useListParams()
  const status = STATUSES.find((value) => value === params.status) ?? 'ordered'

  const deliveries = useQuery({
    queryKey: ['deliveries', { status, page }],
    queryFn: () => deliveriesApi.list(status, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    placeholderData: keepPreviousData,
  })
  useReturnToLastPage(deliveries.data, updateParams)

  const [viewing, setViewing] = useState<Delivery | undefined>()
  const [receiving, setReceiving] = useState<Delivery | undefined>()
  const [justAdded, setJustAdded] = useState<number | undefined>()
  const openReceive = (delivery: Delivery) => {
    setViewing(undefined)
    setReceiving(delivery)
  }

  return (
    <>
      <Col gap={14}>
        <PageTitle title={t.nav.deliveries} subtitle={t.deliveries.subtitle} />
        {can('plan') && <Row><NewDeliveryButton onCreated={(delivery) => setJustAdded(delivery.id)} /></Row>}
      </Col>

      <Tabs value={status} onChange={(value) => updateParams({ status: value === 'ordered' ? null : value, page: null })}
        options={STATUSES.map((value) => ({ value, label: t.deliveries.statuses[value] }))} />

      {deliveries.isError ? (
        <ErrorAlert error={deliveries.error} onRetry={() => void deliveries.refetch()} />
      ) : deliveries.isPending ? (
        <ListSkeleton rows={4} />
      ) : deliveries.data.total === 0 ? (
        <Empty icon={Truck} title={status === 'ordered' ? t.deliveries.nothingOnTheWay : t.deliveries.noneHere}
          text={status !== 'ordered' ? t.deliveries.noneInList : can('plan') ? t.deliveries.addWhenOrdering : t.deliveries.showUpHere}>
          {status === 'ordered' && can('plan') && <NewDeliveryButton onCreated={(delivery) => setJustAdded(delivery.id)} />}
        </Empty>
      ) : (
        <>
          <Panel style={{ opacity: deliveries.isPlaceholderData ? 0.6 : 1 }}>
            <Divided label={t.deliveries.caption}>
              {deliveries.data.items.map((delivery) => (
                <NewRow key={delivery.id} isNew={delivery.id === justAdded}>
                  <DeliveryRow delivery={delivery} currency={store.currency} onOpen={() => setViewing(delivery)} onReceive={() => openReceive(delivery)} />
                </NewRow>
              ))}
            </Divided>
          </Panel>
          <Pagination page={page} total={deliveries.data.total} onPageChange={(next) => updateParams({ page: next === 1 ? null : String(next) })} />
        </>
      )}

      <DeliveryDetailsPanel delivery={viewing} currency={store.currency} onClose={() => setViewing(undefined)} onReceive={openReceive} />
      <ReceiveDeliveryDialog delivery={receiving} currency={store.currency} onClose={() => setReceiving(undefined)} />
    </>
  )
}

function dateText(delivery: Delivery): string {
  if (delivery.received_at) return formatDateTime(delivery.received_at)
  return delivery.expected_on ? formatDay(delivery.expected_on) : '—'
}

function linesText(delivery: Delivery, t: Messages): string {
  const shown = delivery.items.slice(0, LINES_SHOWN).map((line) => line.product.name)
  const hidden = delivery.items.length - shown.length
  return hidden > 0 ? t.deliveries.andMore(shown.join(', '), hidden) : shown.join(', ')
}

function DeliveryRow({ delivery, currency, onOpen, onReceive }: {
  delivery: Delivery
  currency: string
  onOpen: () => void
  onReceive: () => void
}) {
  const t = useT()
  return (
    // Not one big button for screen readers: they would never reach the one inside it.
    <Pressable onPress={onOpen} accessible={false} style={{ paddingHorizontal: 18, paddingVertical: 14 }}>
      <Row gap={12} align="flex-start">
        <Col gap={4} style={{ flex: 1, minWidth: 0 }}>
          <T weight="medium" onPress={onOpen} accessibilityRole="button"><B weight="medium" color="mutedForeground">#{delivery.id}</B>  {delivery.supplier.name}</T>
          <T color="mutedForeground" numberOfLines={2}>{linesText(delivery, t)}</T>
          <Row gap={8} wrap>
            <DeliveryStatusBadge delivery={delivery} />
            <T size="xs" color="mutedForeground" figures>{dateText(delivery)}</T>
          </Row>
        </Col>
        <Col gap={10} style={{ alignItems: 'flex-end' }}>
          <T weight="medium" figures>{formatMoney(delivery.received_total ?? delivery.ordered_total, currency)}</T>
          {delivery.status === 'ordered' && (
            <Button size="sm" variant="outline" label={t.deliveries.receiveNumber(delivery.id)} onPress={onReceive}>{t.deliveries.receive}</Button>
          )}
        </Col>
      </Row>
    </Pressable>
  )
}

function NewDeliveryButton({ onCreated }: { onCreated: (delivery: Delivery) => void }) {
  const [open, setOpen] = useState(false)
  const t = useT()
  return (
    <>
      <Button icon={Plus} onPress={() => setOpen(true)}>{t.deliveries.new}</Button>
      <NewDeliveryDialog open={open} onOpenChange={setOpen} onCreated={onCreated} />
    </>
  )
}
