import { useInfiniteQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Phone } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { useCan } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { Col, Panel, Row } from '@/components/ui/layout'
import { Badge, ErrorAlert, Skeleton } from '@/components/ui/small'
import { B, T } from '@/components/ui/text'
import type { Messages } from '@/i18n/en'
import { useT } from '@/i18n/language-context'
import { sentence } from '@/i18n/sentence'
import { daysUntil, formatChange, formatDay, formatLongDay, formatMonthDay, formatQuantity, formatTime } from '@/lib/format'
import { call } from '@/lib/links'
import { type Product, productsApi, type ProductUnit, type StoryEvent } from '@/lib/products-api'
import { alpha, type ColorName, RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

const DOTS: Record<StoryEvent['kind'], ColorName> = {
  received: 'foreground', sold: 'good', written_off: 'destructive', corrected: 'signal', ordered: 'mutedForeground',
}

// "Today", "Yesterday", or the date written out.
function dayTitle(day: string, t: Messages): string {
  const days = daysUntil(day)
  return days === 0 ? t.story.today : days === -1 ? t.story.yesterday : formatLongDay(day)
}

// One line of the story, in words.
function tell(event: StoryEvent, unit: ProductUnit, t: Messages): ReactNode {
  const amount = <B>{formatQuantity(event.quantity, unit)}</B>
  const by = event.actor && <B weight="normal" color="mutedForeground">{t.story.by(event.actor)}</B>
  switch (event.kind) {
    case 'received':
      return (
        <>
          {sentence(t.story.received(amount))}
          {event.supplier && t.story.fromSupplier(event.supplier, event.delivery_id ?? 0)}
          {event.expiry_date ? t.story.expiring(formatDay(event.expiry_date)) : t.story.noExpiry}
          {event.lot_code && t.story.lot(event.lot_code)}
          {by}
        </>
      )
    case 'sold':
      return sentence(t.story.sold(amount, event.sales ?? 0))
    case 'written_off':
      return <>{sentence(t.story.wroteOff(amount, t.story.wasteReasons[event.reason ?? 'other'] ?? event.reason ?? ''))}{by}</>
    case 'corrected':
      return <>{sentence(t.story.corrected(<B>{formatChange(event.quantity, unit)}</B>, event.reason ?? ''))}{by}</>
    case 'ordered':
      return (
        <>
          {sentence(t.story.ordered(amount, event.supplier ?? '', event.delivery_id ?? 0))}
          {event.expected_on && t.story.expected(formatDay(event.expected_on))}
        </>
      )
  }
}

// Everything that happened to one product in the store, the newest first.
export function ProductStory({ item }: { item: Product }) {
  const t = useT()
  const colors = useColors()
  const can = useCan()

  // Starts with 'batches', so a sale, a delivery or a write-off elsewhere refreshes it.
  const story = useInfiniteQuery({
    queryKey: ['batches', 'story', item.id],
    queryFn: ({ pageParam }) => productsApi.story(item.id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.earlier ?? undefined,
  })
  const attention = story.data?.pages[0].attention
  const days = story.data?.pages.flatMap((page) => page.days) ?? []

  return (
    <Col gap={16}>
      {attention && (attention.expired.length > 0 || attention.late.length > 0) && (
        <Col gap={8} role="list" aria-label={t.story.needsDoing}>
          {attention.expired.map((batch) => (
            <Col key={batch.batch_id} gap={10} style={{
              alignItems: 'flex-start', borderRadius: RADIUS['2xl'], padding: 16, backgroundColor: alpha(colors.destructive, 0.12),
            }}>
              <T size="base" figures>
                {sentence(t.story.expiredOn(<B>{formatQuantity(batch.quantity, item.unit)}</B>, formatMonthDay(batch.expiry_date)))}
              </T>
              {can('handle_stock') && (
                <Button size="sm" variant="secondary"
                  onPress={() => router.push({ pathname: '/inventory', params: { status: 'expired', q: item.barcode ?? item.name } })}>
                  {t.story.writeOff}
                </Button>
              )}
            </Col>
          ))}
          {attention.late.map(({ delivery_id: id, supplier, expected_on: expected, phone }) => (
            <Col key={id} gap={10} style={{ alignItems: 'flex-start', borderRadius: RADIUS['2xl'], padding: 16, backgroundColor: colors.warning }}>
              <T size="base" color="warningForeground">{t.story.lateDelivery(id, supplier, formatMonthDay(expected))}</T>
              {phone && <Button size="sm" variant="secondary" icon={Phone} onPress={() => call(phone)}>{t.story.call(phone)}</Button>}
            </Col>
          ))}
        </Col>
      )}

      {story.isError ? (
        <ErrorAlert error={story.error} onRetry={() => void story.refetch()} />
      ) : !story.data ? (
        <Skeleton height={288} radius={RADIUS['3xl']} />
      ) : days.length === 0 ? (
        <Panel radius="3xl" style={{ padding: 24 }}><T align="center" color="mutedForeground">{t.story.empty}</T></Panel>
      ) : (
        <View role="list" aria-label={t.story.label} style={{ paddingLeft: 24 }}>
          {/* The thread of the story. */}
          <View style={{ position: 'absolute', left: 6, top: 4, bottom: 0, width: 2, borderLeftWidth: 2, borderColor: colors.border, borderStyle: 'dashed' }} />
          <Col gap={20}>
            {days.map((day) => (
              <Col key={day.day} gap={8}>
                <T weight="extrabold" color="mutedForeground">{dayTitle(day.day, t)}</T>
                {day.events.map((event, index) => (
                  <View key={`${event.kind}-${event.at}-${index}`}>
                    <View style={{
                      position: 'absolute', left: -27, top: 14, width: 20, height: 20, borderRadius: 10, borderWidth: 4,
                      borderColor: colors.background, backgroundColor: colors[DOTS[event.kind]],
                    }} />
                    <Panel style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 6, alignItems: 'flex-start' }}>
                      <T figures style={{ fontSize: 15, lineHeight: 23 }}>
                        {event.kind !== 'sold' && <T size="xs" color="mutedForeground">{formatTime(event.at)}  </T>}
                        {tell(event, item.unit, t)}
                      </T>
                      {event.kind === 'ordered' && event.status === 'received' && <Badge tone="good">{t.story.arrived}</Badge>}
                      {event.kind === 'ordered' && event.status === 'cancelled' && <Badge>{t.story.cancelled}</Badge>}
                    </Panel>
                  </View>
                ))}
              </Col>
            ))}
          </Col>
        </View>
      )}

      {story.hasNextPage && (
        <Row>
          <Button variant="secondary" loading={story.isFetchingNextPage} onPress={() => void story.fetchNextPage()}>
            {story.isFetchingNextPage ? t.common.loading : t.common.showEarlier}
          </Button>
        </Row>
      )}
      {story.data && !story.hasNextPage && days.length > 0 && <T size="2xl" font="hand" color="mutedForeground">{t.story.began}</T>}
    </Col>
  )
}
