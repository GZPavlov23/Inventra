import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { Button, IconButton } from '@/components/ui/button'
import { DetailsPanel } from '@/components/ui/dialog'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { Alert, ErrorAlert, Skeleton } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { addDays, daysUntil, formatLongDay, formatMoney, formatMonthDay, formatQuantity, startOfWeek, today } from '@/lib/format'
import { type ExpiryCalendar, inventoryApi } from '@/lib/inventory-api'
import { alpha, type Colors, RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

// Five weeks: about a month, starting on this week's Monday, so today is always in it.
const WEEKS = 5
// The same rule as the inventory list's "Expiring soon": today and the next 7 days.
const SOON_DAYS = 7

type Day = ExpiryCalendar['days'][number]

function tone(day: string, colors: Colors) {
  const days = daysUntil(day)
  if (days < 0) return { square: alpha(colors.destructive, 0.12), amount: 'destructive' } as const
  if (days <= SOON_DAYS) return { square: colors.warning, amount: 'warningForeground' } as const
  return { square: alpha(colors.good, 0.12), amount: 'good' } as const
}

// The shelf's calendar as the website shows it on a phone: the days that have something on them,
// what expires and what was paid for it.
export function ExpiryCalendarView() {
  const { store } = useCurrentUser()
  const t = useT()
  const colors = useColors()
  const money = (amount: string) => formatMoney(amount, store.currency)
  const [offset, setOffset] = useState(0)
  const [openDay, setOpenDay] = useState<Day | undefined>()

  const first = addDays(startOfWeek(today()), offset * WEEKS * 7)
  const last = addDays(first, WEEKS * 7 - 1)
  const calendar = useQuery({
    // Starts with 'batches', so receiving, selling or writing off refreshes it too.
    queryKey: ['batches', 'expiry-calendar', first, last],
    queryFn: () => inventoryApi.expiryCalendar(first, last),
    placeholderData: keepPreviousData,
  })
  const heaviest = calendar.data?.days.reduce<Day | undefined>(
    (top, day) => (!top || Number(day.value) > Number(top.value) ? day : top), undefined)

  const legend = [
    [alpha(colors.destructive, 0.4), t.calendar.legendExpired],
    [colors.signal, t.calendar.legendSoon(SOON_DAYS)],
    [alpha(colors.good, 0.5), t.calendar.legendLater],
  ]

  return (
    <Col gap={16}>
      <Col gap={8}>
        <Row wrap gap={8}>
          <IconButton icon={ChevronLeft} variant="secondary" label={t.calendar.earlier} onPress={() => setOffset(offset - 1)} />
          <T size="base" weight="bold" figures align="center" style={{ minWidth: 136 }}>{formatMonthDay(first)} – {formatMonthDay(last)}</T>
          <IconButton icon={ChevronRight} variant="secondary" label={t.calendar.later} onPress={() => setOffset(offset + 1)} />
          {offset !== 0 && <Button variant="ghost" size="sm" onPress={() => setOffset(0)}>{t.common.thisWeek}</Button>}
        </Row>
        {calendar.data && <T color="mutedForeground" figures>{t.calendar.total(money(calendar.data.total), WEEKS)}</T>}
      </Col>

      {calendar.data && calendar.data.overdue.length > 0 && (
        <Alert destructive action={
          <Button size="sm" variant="outline" onPress={() => router.push('/inventory?status=expired')}>{t.calendar.seeThem}</Button>
        }>
          {t.calendar.overdue(calendar.data.overdue.length, formatMonthDay(first), money(calendar.data.overdue_value))}
        </Alert>
      )}

      {calendar.isError ? (
        <ErrorAlert error={calendar.error} onRetry={() => void calendar.refetch()} />
      ) : !calendar.data ? (
        <Skeleton height={320} radius={RADIUS['2xl']} />
      ) : (
        <>
          <Col gap={8} role="list" aria-label={t.calendar.phoneLabel}>
            {calendar.data.days.length === 0 && (
              <Panel style={{ padding: 20 }}><T align="center" color="mutedForeground">{t.calendar.nothing}</T></Panel>
            )}
            {calendar.data.days.map((day) => {
              const { square, amount } = tone(day.day, colors)
              return (
                <Pressable key={day.day} onPress={() => setOpenDay(day)} accessibilityRole="button"
                  accessibilityLabel={t.calendar.dayLabel(formatLongDay(day.day), money(day.value), day.batches.length)}
                  style={({ pressed }) => ({
                    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16,
                    borderRadius: RADIUS['2xl'], backgroundColor: square, opacity: pressed ? 0.8 : 1,
                    borderWidth: 2, borderColor: day.day === today() ? colors.foreground : 'transparent',
                  })}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size="base" weight="bold">{formatLongDay(day.day)}</T>
                    <T numberOfLines={1}>{day.batches.map((batch) => batch.product.name).join(', ')}</T>
                  </View>
                  <T size="lg" weight="bold" font="heading" color={amount} figures>{money(day.value)}</T>
                </Pressable>
              )
            })}
          </Col>

          <Row wrap gap={14} aria-label={t.calendar.legend}>
            {legend.map(([color, text]) => (
              <Row key={text} gap={6}>
                <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: color }} />
                <T size="xs" color="mutedForeground">{text}</T>
              </Row>
            ))}
          </Row>
          {heaviest && <T size="2xl" font="hand" color="warningForeground">{t.calendar.heaviest(formatLongDay(heaviest.day), money(heaviest.value))}</T>}
        </>
      )}

      <DetailsPanel open={openDay !== undefined} onOpenChange={() => setOpenDay(undefined)} title={openDay ? formatLongDay(openDay.day) : ''}
        description={openDay && t.calendar.dayText(money(openDay.value))}>
        {openDay && (
          <Divided>
            {openDay.batches.map((batch) => (
              <Row key={batch.batch_id} between align="flex-start" style={{ paddingVertical: 12 }}>
                <Col style={{ flex: 1, alignItems: 'flex-start' }}>
                  <T weight="bold">{batch.product.name}</T>
                  <T color="mutedForeground" figures>
                    {t.calendar.left(formatQuantity(batch.remaining_quantity, batch.product.unit))}
                    {batch.lot_code && t.calendar.lot(batch.lot_code)}
                  </T>
                  <Button variant="link" style={{ marginTop: 4 }} onPress={() => {
                    setOpenDay(undefined)
                    // Leaves the calendar for the list, showing only these goods.
                    router.setParams({ view: undefined, q: batch.product.barcode ?? batch.product.name })
                  }}>
                    {t.calendar.showInList}
                  </Button>
                </Col>
                <T weight="bold" figures>{money(batch.value)}</T>
              </Row>
            ))}
          </Divided>
        )}
      </DetailsPanel>
    </Col>
  )
}
