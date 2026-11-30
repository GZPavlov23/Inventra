import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { Col, Panel, Row } from '@/components/ui/layout'
import { ErrorAlert, Skeleton } from '@/components/ui/small'
import { B, T } from '@/components/ui/text'
import { useListParams } from '@/hooks/use-list-params'
import { currentLocale } from '@/i18n/language'
import { useT } from '@/i18n/language-context'
import { sentence } from '@/i18n/sentence'
import { forecastsApi } from '@/lib/forecasts-api'
import { formatMoney, formatMonthDay, formatPercent, formatQuantity, formatShare } from '@/lib/format'
import type { WasteReason } from '@/lib/inventory-api'
import { reportsApi } from '@/lib/reports-api'
import { salesApi } from '@/lib/sales-api'
import { monthPeriod } from '@/pages/month/month-period'
import { alpha, type ColorName, RADIUS, softShadow } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

const REASON_COLORS: Record<WasteReason, ColorName> = { expired: 'destructive', damaged: 'signal', other: 'mutedForeground' }

// The month told as a short story: what came in, what was lost, what sold best and how it
// compares. Everything comes from the same reports as the dashboard, for one calendar month.
export function MonthPage() {
  const { store } = useCurrentUser()
  const t = useT()
  const colors = useColors()
  const money = (amount: string | number) => formatMoney(amount, store.currency)
  const { params, updateParams } = useListParams()
  const month = monthPeriod(params.month ?? null)
  const period = { dateFrom: month.dateFrom, dateTo: month.dateTo }
  const before = { dateFrom: month.previous.dateFrom, dateTo: month.previous.dateTo }

  const summary = useQuery({ queryKey: ['sales', 'summary', period], queryFn: () => salesApi.summary(period) })
  // Day by day, to see whether the shop already had sales back then (see `comparable` below).
  const previousDays = useQuery({ queryKey: ['sales', 'daily', before], queryFn: () => salesApi.daily(before) })
  const waste = useQuery({ queryKey: ['batches', 'waste', period], queryFn: () => reportsApi.waste(period.dateFrom, period.dateTo) })
  const previousWaste = useQuery({ queryKey: ['batches', 'waste', before], queryFn: () => reportsApi.waste(before.dateFrom, before.dateTo) })
  const top = useQuery({ queryKey: ['sales', 'top-products', period], queryFn: () => reportsApi.topProducts(period.dateFrom, period.dateTo) })
  // Measured on the last four weeks, so it belongs to this month only.
  const accuracy = useQuery({ queryKey: ['sales', 'forecast-accuracy'], queryFn: forecastsApi.accuracy, enabled: month.isCurrent })

  const queries = [summary, previousDays, waste, previousWaste, top]
  const failed = queries.find((query) => query.isError)

  return (
    <>
      <Col gap={14}>
        <View>
          <T size="2xl" font="hand" color="destructive">{formatMonthDay(month.dateFrom)} – {formatMonthDay(month.dateTo)}</T>
          <T accessibilityRole="header" size="4xl" weight="bold" font="heading">{t.month.title(month.label)}</T>
          <T size="base" color="mutedForeground">{t.month.at(store.name)}</T>
        </View>
        <Row wrap gap={8} role="navigation" aria-label={t.month.months}>
          <Button variant="secondary" icon={ChevronLeft} onPress={() => updateParams({ month: month.previous.month })}>{month.previous.label}</Button>
          {month.next && (
            <Button variant="secondary" iconRight={ChevronRight} onPress={() => updateParams({ month: month.next })}>{monthPeriod(month.next).label}</Button>
          )}
        </Row>
      </Col>

      {failed ? (
        <ErrorAlert error={failed.error} onRetry={() => queries.filter((query) => query.isError).forEach((query) => void query.refetch())} />
      ) : !summary.data || !previousDays.data || !waste.data || !previousWaste.data || !top.data ? (
        <Col gap={16}>{Array.from({ length: 3 }, (_, index) => <Skeleton key={index} height={200} radius={RADIUS['3xl']} />)}</Col>
      ) : summary.data.sales === 0 ? (
        <Panel radius="3xl" style={{ padding: 36, gap: 4 }}>
          <T size="3xl" font="hand" align="center">{t.month.quiet}</T>
          <T size="base" color="mutedForeground" align="center">{t.month.noSales(month.label)}</T>
        </Panel>
      ) : (() => {
        const revenue = Number(summary.data.revenue)
        const profit = Number(summary.data.profit)
        const previousRevenue = previousDays.data.reduce((sum, day) => sum + Number(day.revenue), 0)
        // A shop that started in the middle of last month would look like it grew tenfold. So
        // compare only when there were sales in the first days of that period.
        const comparable = previousDays.data.slice(0, 3).some((day) => day.sales > 0)
        const lost = Number(waste.data.total)
        const previousLost = Number(previousWaste.data.total)
        const reasons = [...waste.data.reasons].sort((a, b) => Number(b.value) - Number(a.value))
        const star = top.data[0]
        const model = accuracy.data?.models.find((item) => item.method === accuracy.data?.chosen)
        const compared = month.isCurrent ? t.month.sameDaysOf(month.previous.label) : month.previous.label
        const change = comparable && previousRevenue > 0 ? ((revenue - previousRevenue) / previousRevenue) * 100 : null

        return (
          <Col gap={16}>
            <Story title={t.month.youSold} tone="ink">
              <Big color="inkForeground">{money(revenue)}</Big>
              <T size="md" color="inkForeground">
                {sentence(t.month.kept(
                  <B color="signal">{money(profit)}</B>,
                  Math.round((profit / revenue) * 100),
                  summary.data.sales.toLocaleString(currentLocale()),
                ))}
              </T>
            </Story>

            <Story title={t.month.thrownAway}>
              <Big color="destructive">{money(lost)}</Big>
              {lost === 0 ? <T size="md">{t.month.nothingWasted}</T> : (
                <>
                  <T size="md">{t.month.mostlyText(t.month.mostly[reasons[0].reason])}</T>
                  <Row gap={0} style={{ marginTop: 12, height: 12, borderRadius: 6, overflow: 'hidden' }}>
                    {reasons.map((reason) => (
                      <View key={reason.reason} style={{ flex: Number(reason.value), height: '100%', backgroundColor: colors[REASON_COLORS[reason.reason]] }} />
                    ))}
                  </Row>
                  <T color="mutedForeground" figures>
                    {reasons.map((reason) => `${t.month.reasons[reason.reason]} ${money(reason.value)}`).join(' · ')}
                  </T>
                </>
              )}
            </Story>

            {star && (
              <Story title={t.month.star} tone="good">
                <T size="3xl" weight="bold" font="heading">{star.product.name}</T>
                <T size="md" figures>{t.month.starText(money(star.profit), formatQuantity(star.quantity, star.product.unit))}</T>
              </Story>
            )}

            <Story title={t.month.comparedWith(compared)} tone="soon">
              {change === null ? (
                <T size="2xl" weight="bold" font="heading">{t.month.nothingToCompare}</T>
              ) : (
                <>
                  <Big>{`${change >= 0 ? '+' : '−'}${formatPercent(Math.abs(change))}`}</Big>
                  <T size="md" figures>
                    {t.month.soldChange(change >= 0, money(previousRevenue))}
                    {lost === previousLost
                      ? t.month.sameWaste
                      : t.month.wasteChange(money(Math.abs(lost - previousLost)), lost < previousLost)}
                  </T>
                </>
              )}
            </Story>

            {month.isCurrent && model && (
              <Story title={t.month.forecastTitle}>
                <Big>{formatShare(model.weekly_wape)}</Big>
                <T size="md">
                  {t.month.offPerWeek}
                  {model.weekly_wape && Number(model.weekly_wape) > 0 ? t.month.roughly(Math.round(1 / Number(model.weekly_wape))) : ''}.
                </T>
              </Story>
            )}

            <View aria-label={t.month.inShort} style={{ borderRadius: RADIUS['3xl'], borderWidth: 2, borderStyle: 'dashed', borderColor: colors.border, padding: 26 }}>
              <T size="3xl" font="hand">
                {change !== null && (change >= 0 && lost <= previousLost
                  ? t.month.better(month.previous.shortLabel)
                  : change < 0 ? t.month.quieter(month.previous.shortLabel) : '')}
                {star && t.month.earnedMost(star.product.name)}
                {reasons[0]?.reason === 'expired' && lost > 0 && t.month.watchExpiry}
                {reasons[0]?.reason === 'damaged' && lost > 0 && t.month.handleWithCare}
              </T>
            </View>
          </Col>
        )
      })()}
    </>
  )
}

function Story({ title, tone = 'plain', children }: { title: string; tone?: 'plain' | 'ink' | 'good' | 'soon'; children: ReactNode }) {
  const colors = useColors()
  const background = { plain: colors.card, ink: colors.ink, good: alpha(colors.good, 0.12), soon: colors.warning }[tone]
  return (
    <View style={{ gap: 8, borderRadius: RADIUS['3xl'], padding: 26, backgroundColor: background, boxShadow: tone === 'plain' ? softShadow(colors) : undefined }}>
      <T accessibilityRole="header" weight="extrabold" color={tone === 'ink' ? 'inkForeground' : 'mutedForeground'} style={tone === 'ink' && { opacity: 0.75 }}>
        {title}
      </T>
      {children}
    </View>
  )
}

function Big({ children, color }: { children: string; color?: ColorName }) {
  return <T size="5xl" weight="bold" font="heading" figures color={color} numberOfLines={1} adjustsFontSizeToFit>{children}</T>
}
