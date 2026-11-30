import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ReceiptText } from 'lucide-react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { StatPanel, StatTile } from '@/components/stat-tile'
import { Button } from '@/components/ui/button'
import { Card, Col } from '@/components/ui/layout'
import { Empty, ErrorAlert, Skeleton } from '@/components/ui/small'
import { PageTitle } from '@/components/ui/text'
import type { Messages } from '@/i18n/en'
import { currentLocale } from '@/i18n/language'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { daysAgo, formatMoney, formatPercent, today } from '@/lib/format'
import { inventoryApi } from '@/lib/inventory-api'
import { salesApi } from '@/lib/sales-api'
import { AttentionList } from '@/pages/dashboard/attention-list'
import { ReportsCard } from '@/pages/dashboard/reports-card'
import { SalesChart } from '@/pages/dashboard/sales-chart'

const CHART_DAYS = 30
const ATTENTION_ROWS = 6
const COMPARED_DAYS = 7
const LIVE_EVERY_MS = 60_000

// What the shop earned, lost and holds: the website's dashboard, without the day's to-do list.
export function ReportsPage() {
  const { store } = useCurrentUser()
  const t = useT()
  const texts = useMobileTexts()
  const money = (amount: string) => formatMoney(amount, store.currency)

  const thisDay = { dateFrom: today(), dateTo: today() }
  const lastMonth = { dateFrom: daysAgo(CHART_DAYS - 1), dateTo: today() }
  // Finished days only: today would make every comparison look like a drop.
  const lastWeek = { dateFrom: daysAgo(COMPARED_DAYS), dateTo: daysAgo(1) }
  const weekBefore = { dateFrom: daysAgo(COMPARED_DAYS * 2), dateTo: daysAgo(COMPARED_DAYS + 1) }

  // Keys start with 'sales' and 'batches', so every sale or stock change refreshes this page too.
  const todaysSales = useQuery({
    queryKey: ['sales', 'summary', thisDay],
    queryFn: () => salesApi.summary(thisDay),
    refetchInterval: LIVE_EVERY_MS,
  })
  const monthSales = useQuery({ queryKey: ['sales', 'summary', lastMonth], queryFn: () => salesApi.summary(lastMonth) })
  const weekSales = useQuery({ queryKey: ['sales', 'summary', lastWeek], queryFn: () => salesApi.summary(lastWeek) })
  const previousWeekSales = useQuery({ queryKey: ['sales', 'summary', weekBefore], queryFn: () => salesApi.summary(weekBefore) })
  const daily = useQuery({
    queryKey: ['sales', 'daily', lastMonth],
    queryFn: () => salesApi.daily(lastMonth),
    refetchInterval: LIVE_EVERY_MS,
  })
  const stock = useQuery({ queryKey: ['batches', 'summary'], queryFn: inventoryApi.summary })
  const expired = useQuery({
    queryKey: ['batches', { search: '', status: 'expired', page: 1 }, ATTENTION_ROWS],
    queryFn: () => inventoryApi.list({ search: '', status: 'expired', limit: ATTENTION_ROWS, offset: 0 }),
  })
  const expiring = useQuery({
    queryKey: ['batches', { search: '', status: 'expiring', page: 1 }, ATTENTION_ROWS],
    queryFn: () => inventoryApi.list({ search: '', status: 'expiring', limit: ATTENTION_ROWS, offset: 0 }),
  })

  const queries = [todaysSales, weekSales, previousWeekSales, monthSales, daily, stock, expired, expiring]
  const failed = queries.find((query) => query.isError)
  const attention = expired.data && expiring.data
    ? [...expired.data.items, ...expiring.data.items].slice(0, ATTENTION_ROWS)
    : undefined
  const attentionTotal = (expired.data?.total ?? 0) + (expiring.data?.total ?? 0)

  return (
    <>
      <PageTitle title={texts.menu.reports} subtitle={t.dashboard.chartLastShort(CHART_DAYS)} />

      {failed && (
        <ErrorAlert error={failed.error}
          onRetry={() => queries.filter((query) => query.isError).forEach((query) => void query.refetch())} />
      )}

      <StatPanel>
        <StatTile
          label={t.dashboard.revenueToday}
          value={todaysSales.data && money(todaysSales.data.revenue)}
          note={todaysSales.data && t.dashboard.sales(todaysSales.data.sales, todaysSales.data.sales.toLocaleString(currentLocale()))}
        />
        <StatTile
          label={t.dashboard.revenueWeek}
          value={weekSales.data && money(weekSales.data.revenue)}
          note={weekSales.data && previousWeekSales.data
            && changeNote(weekSales.data.revenue, previousWeekSales.data.revenue, t)}
        />
        <StatTile label={t.dashboard.stockValue} value={stock.data && money(stock.data.stock_value)} note={t.dashboard.stockValueNote} />
        <StatTile
          label={t.dashboard.expiredStock}
          value={stock.data && money(stock.data.expired_value)}
          note={stock.data && t.dashboard.toWriteOff(t.dashboard.batches(stock.data.expired_batches, stock.data.expired_batches.toLocaleString(currentLocale())))}
        />
        <StatTile
          label={t.dashboard.expiringSoon}
          value={stock.data?.expiring_batches.toLocaleString(currentLocale())}
          note={t.dashboard.expiringNote}
        />
      </StatPanel>

      <Card
        title={t.dashboard.chartTitle}
        description={monthSales.data
          ? t.dashboard.chartLast(CHART_DAYS, money(monthSales.data.revenue), money(monthSales.data.profit))
          : t.dashboard.chartLastShort(CHART_DAYS)}
      >
        {!daily.data || !monthSales.data ? (
          <Skeleton height={256} />
        ) : monthSales.data.sales === 0 ? (
          <Empty icon={ReceiptText} title={t.dashboard.noSalesYet} text={t.dashboard.chartFills}>
            <Button variant="outline" onPress={() => router.push('/sales')}>{t.dashboard.goToSales}</Button>
          </Empty>
        ) : (
          <SalesChart days={daily.data} currency={store.currency} />
        )}
      </Card>

      <Card
        title={t.dashboard.attentionTitle}
        description={attentionTotal > ATTENTION_ROWS
          ? t.dashboard.attentionFirst(ATTENTION_ROWS, attentionTotal)
          : t.dashboard.attentionOrder}
      >
        {attention ? <AttentionList batches={attention} /> : (
          <Col gap={12}>
            <Skeleton height={40} />
            <Skeleton height={40} />
            <Skeleton height={40} />
          </Col>
        )}
      </Card>

      <ReportsCard />
    </>
  )
}

function changeNote(current: string, previous: string, t: Messages): string {
  if (Number(previous) === 0) return t.dashboard.nothingToCompare
  const change = ((Number(current) - Number(previous)) / Number(previous)) * 100
  return t.dashboard.change(`${change > 0 ? '+' : ''}${formatPercent(change)}`)
}
