import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Share2, TrendingUp, Truck } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { BuySheet, type ToBuy } from '@/components/buy/buy-sheet'
import { StatPanel, StatTile } from '@/components/stat-tile'
import { Button } from '@/components/ui/button'
import { NumberInput } from '@/components/ui/field'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { Tabs } from '@/components/ui/menu'
import { AllGood, Empty, ErrorAlert, ListSkeleton } from '@/components/ui/small'
import { PageTitle, T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useListParams } from '@/hooks/use-list-params'
import type { Messages } from '@/i18n/en'
import { currentLocale } from '@/i18n/language'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { toApiError } from '@/lib/api'
import { downloadCsv } from '@/lib/csv'
import { forecastsApi, type OrderLine, recommendedQuantity } from '@/lib/forecasts-api'
import { formatExpected, formatMoney, formatPercent, formatQuantity, lineCents, today } from '@/lib/format'
import { CreateDeliveriesDialog } from '@/pages/orders/create-deliveries-dialog'

const PERIODS = [7, 14]

export function OrdersPage() {
  const { store } = useCurrentUser()
  const t = useT()
  const texts = useMobileTexts()
  const [buying, setBuying] = useState<ToBuy | undefined>()
  const { params, updateParams } = useListParams()
  const days = params.days === '14' ? 14 : 7

  const orders = useQuery({
    // Sales and stock both change this page, so it is asked for again on every visit.
    queryKey: ['sales', 'orders', days],
    queryFn: () => forecastsApi.orders(days),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  })

  // Only what the owner changed by hand. Everything else stays the recommendation.
  const [quantities, setQuantities] = useState<Record<number, string>>({})
  const lines = orders.data?.items
  const quantityOf = (line: OrderLine) => quantities[line.product.id] ?? recommendedQuantity(line)
  const totalCents = lines?.reduce((sum, line) => sum + lineCents(quantityOf(line), line.unit_cost), 0)
  const ordered = lines?.filter((line) => Number(quantityOf(line)) > 0)
  const edited = Object.keys(quantities).length > 0
  const [createOpen, setCreateOpen] = useState(false)

  const changePeriod = (value: string) => {
    setQuantities({})
    updateParams({ days: value === '14' ? '14' : null })
  }

  const download = () => {
    downloadCsv(`inventra-order-${today()}.csv`, [
      t.orders.csvColumns,
      ...(ordered ?? []).map((line) => [
        line.product.name,
        line.product.barcode ?? '',
        quantityOf(line),
        t.units[line.product.unit],
        line.unit_cost,
        (lineCents(quantityOf(line), line.unit_cost) / 100).toFixed(2),
        line.supplier?.name ?? '',
      ]),
    ]).catch((error) => toast.error(toApiError(error).message))
  }

  return (
    <>
      <Col gap={14}>
        <PageTitle title={t.nav.orders} subtitle={t.orders.subtitle} />
        <Row wrap gap={8}>
          <Button variant="outline" icon={Share2} disabled={!ordered?.length} onPress={download}>{texts.orders.share}</Button>
          <Button icon={Truck} disabled={!ordered?.length} onPress={() => setCreateOpen(true)}>{t.orders.create}</Button>
        </Row>
      </Col>

      {orders.isError ? (
        <ErrorAlert error={orders.error} onRetry={() => void orders.refetch()} />
      ) : orders.data?.products_checked === 0 ? (
        <Empty icon={TrendingUp} title={t.forecast.notEnough} text={t.orders.notEnoughText}>
          <Button variant="outline" onPress={() => router.push('/sales')}>{t.forecast.goToSales}</Button>
        </Empty>
      ) : (
        <>
          <StatPanel>
            <StatTile label={t.orders.toOrder} value={ordered?.length.toLocaleString(currentLocale())}
              note={orders.data && t.orders.outOf(orders.data.products_checked)} />
            <StatTile label={t.orders.estimatedCost} value={totalCents === undefined ? undefined : formatMoney(totalCents / 100, store.currency)}
              note={t.orders.atCurrentPrices} />
            <StatTile label={t.orders.buffer} value={orders.data && formatPercent(Number(orders.data.buffer_share) * 100, 0)} note={t.orders.bufferNote} />
          </StatPanel>

          <Col gap={10}>
            <Tabs value={String(days)} onChange={changePeriod} options={PERIODS.map((period) => ({ value: String(period), label: t.orders.cover(period) }))} />
            {edited && <Row><Button variant="ghost" size="sm" onPress={() => setQuantities({})}>{t.orders.backToRecommendation}</Button></Row>}
          </Col>

          {!lines ? (
            <ListSkeleton />
          ) : lines.length === 0 ? (
            <Panel style={{ paddingHorizontal: 18, paddingVertical: 6 }}><AllGood>{t.orders.covered(days)}</AllGood></Panel>
          ) : (
            <Panel style={{ opacity: orders.isPlaceholderData ? 0.6 : 1 }}>
              <Divided label={t.orders.caption}>
                {lines.map((line) => (
                  <OrderRow key={line.product.id} line={line} quantity={quantityOf(line)} currency={store.currency}
                    onBuy={() => setBuying({ product: line.product, quantity: Number(quantityOf(line)) || Number(line.order), supplierId: line.supplier?.id })}
                    onChange={(quantity) => setQuantities((current) => ({ ...current, [line.product.id]: quantity }))} />
                ))}
              </Divided>
            </Panel>
          )}

          {orders.data && <T size="xs" color="mutedForeground">{t.orders.footer(t.common.models[orders.data.method] ?? orders.data.method)}</T>}
        </>
      )}

      <CreateDeliveriesDialog lines={ordered ?? []} quantityOf={quantityOf} currency={store.currency} open={createOpen}
        onOpenChange={setCreateOpen} onCreated={() => setQuantities({})} />
      <BuySheet item={buying} onClose={() => setBuying(undefined)} />
    </>
  )
}

// The sum behind the number, so nobody has to trust a quantity they can't follow.
function explanation(line: OrderLine, t: Messages): string {
  const { unit } = line.product
  const stock = Number(line.from_stock) + Number(line.left_over)
  const sum = t.orders.explanation(formatExpected(line.expected, unit), formatExpected(line.buffer, unit), formatExpected(stock, unit))
  return Number(line.on_the_way) > 0 ? t.orders.onTheWay(sum, formatExpected(line.on_the_way, unit)) : sum
}

function OrderRow({ line, quantity, currency, onChange, onBuy }: {
  line: OrderLine
  quantity: string
  currency: string
  onChange: (quantity: string) => void
  onBuy: () => void
}) {
  const t = useT()
  const texts = useMobileTexts()
  const [open, setOpen] = useState(false)
  const { product } = line
  const edited = Number(quantity) !== Number(line.order)
  return (
    <Col gap={10} style={{ paddingHorizontal: 18, paddingVertical: 14 }}>
      <View>
        <T size="base" weight="bold">{product.name}</T>
        <T color="mutedForeground">{line.supplier?.name ?? t.orders.noSupplier}</T>
        {Number(line.expiring_unsold) > 0 && (
          <T size="xs" color="warningForeground">{t.orders.willExpire(formatExpected(line.expiring_unsold, product.unit))}</T>
        )}
        {edited && <T size="xs" color="mutedForeground">{t.orders.recommended(formatQuantity(line.order, product.unit))}</T>}
      </View>
      <Row between>
        <Row gap={8}>
          <NumberInput whole={product.unit === 'pcs'} selectTextOnFocus accessibilityLabel={t.orders.orderOf(product.name)}
            value={quantity} onChangeText={onChange} style={{ width: 96 }} />
          <T size="xs" color="mutedForeground">{t.units[product.unit]}</T>
        </Row>
        <T size="base" weight="medium" figures>{formatMoney(lineCents(quantity, line.unit_cost) / 100, currency)}</T>
      </Row>
      <Row between>
        <Button variant="link" color="mutedForeground" onPress={() => setOpen(!open)}>{texts.orders.how}</Button>
        <Button size="sm" label={`${texts.buy.button}: ${product.name}`} onPress={onBuy}>{texts.buy.button}</Button>
      </Row>
      {open && <T size="xs" color="mutedForeground">{explanation(line, t)}</T>}
    </Col>
  )
}
