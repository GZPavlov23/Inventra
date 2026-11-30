import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { FileUp, Plus, ReceiptText, ShoppingCart } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable } from 'react-native'

import { useCan, useCurrentUser } from '@/auth/use-auth'
import { useOpenNewSale } from '@/components/new-sale/new-sale-context'
import { Pagination } from '@/components/pagination'
import { StatPanel, StatTile } from '@/components/stat-tile'
import { Button } from '@/components/ui/button'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { Tabs } from '@/components/ui/menu'
import { Empty, ErrorAlert, ListSkeleton } from '@/components/ui/small'
import { PageTitle, T } from '@/components/ui/text'
import { PAGE_SIZE, useListParams, useReturnToLastPage } from '@/hooks/use-list-params'
import type { Messages } from '@/i18n/en'
import { currentLocale } from '@/i18n/language'
import { useT } from '@/i18n/language-context'
import { daysAgo, formatDateTime, formatMoney, formatPercent, formatQuantity, today } from '@/lib/format'
import { type Sale, type SalePeriod, salesApi } from '@/lib/sales-api'
import { ImportDialog } from '@/pages/sales/import-dialog'
import { SaleDetailsPanel } from '@/pages/sales/sale-details-panel'

const LINES_SHOWN = 2

const PERIODS: { value: string; period: () => SalePeriod }[] = [
  { value: 'today', period: () => ({ dateFrom: today(), dateTo: today() }) },
  { value: '7d', period: () => ({ dateFrom: daysAgo(6), dateTo: today() }) },
  { value: '30d', period: () => ({ dateFrom: daysAgo(29), dateTo: today() }) },
  { value: 'all', period: () => ({}) },
]

export function SalesPage() {
  const can = useCan()
  return can('see_finances') ? <SalesOverview canImport={can('plan')} /> : <TillOnly />
}

// For staff: sales go straight into the stock, but the list with its money isn't theirs to see.
function TillOnly() {
  const t = useT()
  return (
    <>
      <Col gap={14}>
        <PageTitle title={t.nav.sales} subtitle={t.sales.tillSubtitle} />
        <Row><NewSaleButton /></Row>
      </Col>
      <Empty icon={ShoppingCart} title={t.sales.ready} text={t.sales.readyText} />
    </>
  )
}

function SalesOverview({ canImport }: { canImport: boolean }) {
  const { store } = useCurrentUser()
  const t = useT()
  const { params, page, updateParams } = useListParams()
  const selected = PERIODS.find(({ value }) => value === params.period) ?? PERIODS[0]
  const period = selected.period()

  const summary = useQuery({
    queryKey: ['sales', 'summary', period],
    queryFn: () => salesApi.summary(period),
    placeholderData: keepPreviousData,
  })
  const sales = useQuery({
    queryKey: ['sales', 'list', period, page],
    queryFn: () => salesApi.list(period, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    placeholderData: keepPreviousData,
  })
  useReturnToLastPage(sales.data, updateParams)
  const [viewing, setViewing] = useState<Sale | undefined>()
  const [importOpen, setImportOpen] = useState(false)

  return (
    <>
      <Col gap={14}>
        <PageTitle title={t.nav.sales} subtitle={t.sales.subtitle} />
        <Row wrap gap={8}>
          {canImport && <Button variant="outline" icon={FileUp} onPress={() => setImportOpen(true)}>{t.sales.importCsv}</Button>}
          <NewSaleButton />
        </Row>
      </Col>

      <Tabs value={selected.value} onChange={(value) => updateParams({ period: value === 'today' ? null : value, page: null })}
        options={PERIODS.map(({ value }) => ({ value, label: t.sales.periods[value] }))} />

      <StatPanel columns={1}>
        <StatTile label={t.sales.sales} value={summary.data?.sales.toLocaleString(currentLocale())} />
        <StatTile label={t.sales.revenue} value={summary.data && formatMoney(summary.data.revenue, store.currency)} />
        <StatTile label={t.sales.profit} value={summary.data && formatMoney(summary.data.profit, store.currency)}
          note={marginNote(t, summary.data?.revenue, summary.data?.profit)} />
      </StatPanel>

      {sales.isError ? (
        <ErrorAlert error={sales.error} onRetry={() => void sales.refetch()} />
      ) : sales.isPending ? (
        <ListSkeleton />
      ) : sales.data.total === 0 ? (
        <Empty icon={ReceiptText} title={t.sales.noSales} text={t.sales.noSalesText}><NewSaleButton /></Empty>
      ) : (
        <>
          <Panel style={{ opacity: sales.isPlaceholderData ? 0.6 : 1 }}>
            <Divided label={t.sales.caption}>
              {sales.data.items.map((sale) => (
                <Pressable key={sale.id} onPress={() => setViewing(sale)} accessibilityRole="button">
                  <Row gap={12} align="flex-start" style={{ paddingHorizontal: 18, paddingVertical: 14 }}>
                    <Col gap={3} style={{ flex: 1, minWidth: 0 }}>
                      <T weight="medium" numberOfLines={2}>{linesText(sale, t)}</T>
                      <T size="xs" color="mutedForeground" figures>{formatDateTime(sale.sold_at)} · {sale.actor.full_name}</T>
                    </Col>
                    <Col gap={3} style={{ alignItems: 'flex-end' }}>
                      <T weight="medium" figures>{formatMoney(sale.total, store.currency)}</T>
                      <T size="xs" figures color={Number(sale.profit) < 0 ? 'destructive' : 'mutedForeground'}>
                        {t.sales.profit} {formatMoney(sale.profit, store.currency)}
                      </T>
                    </Col>
                  </Row>
                </Pressable>
              ))}
            </Divided>
          </Panel>
          <Pagination page={page} total={sales.data.total} onPageChange={(next) => updateParams({ page: next === 1 ? null : String(next) })} />
        </>
      )}

      <SaleDetailsPanel sale={viewing} currency={store.currency} onClose={() => setViewing(undefined)} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </>
  )
}

function linesText(sale: Sale, t: Messages): string {
  const shown = sale.items
    .slice(0, LINES_SHOWN)
    .map(({ product, quantity }) => `${product.name} × ${formatQuantity(quantity, product.unit)}`)
  const hidden = sale.items.length - shown.length
  return hidden > 0 ? t.sales.andMore(shown.join(', '), hidden) : shown.join(', ')
}

// Markup on what the goods cost, and margin on what they sold for.
function marginNote(t: Messages, revenue?: string, profit?: string): string | undefined {
  if (!revenue || !profit || Number(revenue) === 0) return undefined
  const cost = Number(revenue) - Number(profit)
  const margin = formatPercent((Number(profit) / Number(revenue)) * 100)
  return cost > 0 ? t.sales.markupAndMargin(formatPercent((Number(profit) / cost) * 100), margin) : t.sales.margin(margin)
}

function NewSaleButton() {
  const openNewSale = useOpenNewSale()
  const t = useT()
  return <Button icon={Plus} onPress={openNewSale}>{t.newSale.button}</Button>
}
