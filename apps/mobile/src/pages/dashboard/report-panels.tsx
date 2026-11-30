import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { type RankedRow, RankedBars } from '@/components/ranked-bars'
import { Col, Divided, Row } from '@/components/ui/layout'
import { AllGood, Badge, ErrorAlert, Skeleton } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import type { Messages } from '@/i18n/en'
import { useT } from '@/i18n/language-context'
import { daysAgo, formatMoney, formatPercent, formatQuantity, today } from '@/lib/format'
import { openBatchesOf } from '@/lib/links'
import { reportsApi } from '@/lib/reports-api'

const REPORT_DAYS = 30
const RUNNING_OUT_ROWS = 6
// Anything past this many categories is folded into "Other", so the list stays readable.
const CATEGORY_ROWS = 6

const reportPeriod = () => ({ from: daysAgo(REPORT_DAYS - 1), to: today() })

function ReportState({ query, children }: {
  query: { isError: boolean; error: Error | null; isPending: boolean; refetch: () => unknown }
  children: ReactNode
}) {
  if (query.isError) return <ErrorAlert error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) {
    return (
      <Col gap={12}>
        <Skeleton height={32} />
        <Skeleton height={32} />
        <Skeleton height={32} />
      </Col>
    )
  }
  return children
}

export function WastePanel() {
  const { store } = useCurrentUser()
  const t = useT()
  const { from, to } = reportPeriod()
  const waste = useQuery({
    // Starts with 'batches', so a write-off refreshes this report too.
    queryKey: ['batches', 'report', 'waste', from, to],
    queryFn: () => reportsApi.waste(from, to),
  })

  return (
    <ReportState query={waste}>
      {waste.data?.reasons.length === 0 ? (
        <AllGood>{t.reports.noWaste(REPORT_DAYS)}</AllGood>
      ) : waste.data && (
        <Col gap={16}>
          <T color="mutedForeground">
            <T size="2xl" weight="semibold">{formatMoney(waste.data.total, store.currency)}</T>
            {t.reports.writtenOff(REPORT_DAYS)}
          </T>
          <RankedBars
            label={t.reports.wasteLabel}
            rows={waste.data.reasons.map(({ reason, value, write_offs: writeOffs }) => ({
              key: reason,
              label: t.reports.reasons[reason],
              amount: Number(value),
              value: formatMoney(value, store.currency),
              detail: t.reports.writeOffs(writeOffs),
            }))}
          />
        </Col>
      )}
    </ReportState>
  )
}

function daysLeftText(days: number, t: Messages): string {
  if (days === 0) return t.reports.noneLeft
  if (days < 1) return t.reports.lessThanDay
  return t.reports.aboutDays(Math.round(days))
}

export function RunningOutPanel() {
  const t = useT()
  const running = useQuery({
    // Sales and stock both change this list, so it is asked for again on every visit.
    queryKey: ['sales', 'report', 'running-out'],
    queryFn: reportsApi.runningOut,
    refetchOnMount: 'always',
  })
  const items = running.data ?? []

  return (
    <ReportState query={running}>
      {items.length === 0 ? (
        <AllGood>{t.reports.noRunningOut}</AllGood>
      ) : (
        <Col gap={12}>
          <T color="mutedForeground">{t.reports.runningOutExplained}</T>
          <Divided label={t.reports.runningOutLabel}>
            {items.slice(0, RUNNING_OUT_ROWS).map(({ product, stock, average_daily_sales: average, days_left: days }) => (
              <Pressable key={product.id} accessibilityRole="link" onPress={() => openBatchesOf(product.name)}>
                <Row between style={{ paddingVertical: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T weight="medium" numberOfLines={1}>{product.name}</T>
                    <T size="xs" color="mutedForeground" figures>
                      {t.reports.leftToSell(formatQuantity(stock, product.unit), formatQuantity(Number(average).toFixed(1), product.unit))}
                    </T>
                  </View>
                  <Badge tone={Number(days) === 0 ? 'destructive' : 'warning'}>{daysLeftText(Number(days), t)}</Badge>
                </Row>
              </Pressable>
            ))}
          </Divided>
          {items.length > RUNNING_OUT_ROWS && <T size="xs" color="mutedForeground">{t.reports.andMore(items.length - RUNNING_OUT_ROWS)}</T>}
        </Col>
      )}
    </ReportState>
  )
}

export function TopProductsPanel() {
  const { store } = useCurrentUser()
  const t = useT()
  const { from, to } = reportPeriod()
  const top = useQuery({
    queryKey: ['sales', 'report', 'top-products', from, to],
    queryFn: () => reportsApi.topProducts(from, to),
  })
  const items = top.data ?? []

  return (
    <ReportState query={top}>
      {items.length === 0 ? (
        <AllGood>{t.reports.noSales(REPORT_DAYS)}</AllGood>
      ) : (
        <Col gap={12}>
          <T color="mutedForeground">{t.reports.profitIn(REPORT_DAYS)}</T>
          <RankedBars
            label={t.reports.topLabel}
            rows={items.map(({ product, quantity, profit }) => ({
              key: String(product.id),
              label: product.name,
              amount: Number(profit),
              value: formatMoney(profit, store.currency),
              detail: t.reports.sold(formatQuantity(quantity, product.unit)),
            }))}
          />
        </Col>
      )}
    </ReportState>
  )
}

export function CategoriesPanel() {
  const { store } = useCurrentUser()
  const t = useT()
  const { from, to } = reportPeriod()
  const categories = useQuery({
    queryKey: ['sales', 'report', 'categories', from, to],
    queryFn: () => reportsApi.categories(from, to),
  })
  const items = categories.data ?? []
  const total = items.reduce((sum, item) => sum + Number(item.revenue), 0)

  const toRow = (key: string, label: string, revenue: number): RankedRow => ({
    key,
    label,
    amount: revenue,
    value: formatMoney(revenue, store.currency),
    detail: formatPercent((revenue / total) * 100),
  })
  const rows = items
    .slice(0, CATEGORY_ROWS)
    .map(({ category, revenue }) => toRow(category ?? 'none', category ?? t.reports.noCategory, Number(revenue)))
  const rest = items.slice(CATEGORY_ROWS).reduce((sum, item) => sum + Number(item.revenue), 0)
  if (rest > 0) rows.push(toRow('other', t.reports.otherCategories, rest))

  return (
    <ReportState query={categories}>
      {items.length === 0 ? (
        <AllGood>{t.reports.noSales(REPORT_DAYS)}</AllGood>
      ) : (
        <Col gap={12}>
          <T color="mutedForeground">{t.reports.revenueIn(REPORT_DAYS)}</T>
          <RankedBars label={t.reports.categoriesLabel} rows={rows} />
        </Col>
      )}
    </ReportState>
  )
}
