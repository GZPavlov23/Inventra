import { useQuery } from '@tanstack/react-query'
import { ShoppingBag, Tag } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { useCan, useCurrentUser } from '@/auth/use-auth'
import { AdjustStock } from '@/components/adjust-stock'
import { BuySheet, roundUp, type ToBuy } from '@/components/buy/buy-sheet'
import { MarkdownSheet } from '@/components/markdown-sheet'
import { Button } from '@/components/ui/button'
import { Card, Col, Row } from '@/components/ui/layout'
import { Badge, ErrorAlert, Skeleton } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { signed } from '@/components/weather-card'
import { WhatIf } from '@/components/what-if'
import { currentLocale } from '@/i18n/language'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { coverTone, halfDays } from '@/lib/cover'
import { forecastsApi } from '@/lib/forecasts-api'
import { addDays, formatExpected, formatMoney, formatQuantity, formatWeekday, today } from '@/lib/format'
import { saleOf } from '@/lib/markdowns'
import { outlookOf } from '@/lib/outlook'
import { overstockOf } from '@/lib/overstock'
import type { Product } from '@/lib/products-api'
import { reportsApi } from '@/lib/reports-api'
import { ForecastChart } from '@/pages/products/forecast-chart'
import { alpha, RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'
import { useWeather } from '@/weather/weather-provider'

const PAST = 28
const AHEAD = 14
const RECENT = 14

// Where a product stands: how long it lasts, what to buy, and how it has been selling.
export function ProductOverview({ product }: { product: Product }) {
  const can = useCan()
  const plan = can('plan')
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const { store } = useCurrentUser()
  const { adjust, percent } = useWeather()
  const [marking, setMarking] = useState(false)
  const [buying, setBuying] = useState<ToBuy | undefined>()

  const trend = useQuery({
    queryKey: ['sales', 'trend', PAST, [product.id]],
    queryFn: () => reportsApi.salesTrend([product.id], PAST),
  })
  const forecast = useQuery({
    queryKey: ['sales', 'forecast', AHEAD],
    queryFn: () => forecastsApi.forecast(AHEAD),
    enabled: plan,
  })

  const sold = trend.data?.[0]?.quantities.map(Number) ?? []
  const expected = forecast.data?.items.find((item) => item.product.id === product.id)
  const outlook = expected && outlookOf(expected, adjust)
  const ahead = outlook?.daily
  const cover = outlook?.cover ?? null
  const short = outlook?.shortage ?? 0
  const overstock = outlook ? overstockOf(outlook.stock, outlook.daily, Number(product.purchase_price)) : null
  const sale = saleOf(product, store.id)
  const tone = coverTone(cover)
  const toneText = tone === 'warning' ? 'warningForeground' : tone
  const recent = sold.slice(-RECENT).map((quantity, index, list) => ({ day: addDays(today(), index - list.length), quantity })).reverse()
  const most = Math.max(1, ...recent.map(({ quantity }) => quantity))

  return (
    <>
      {ahead && (
        <View style={{ borderRadius: RADIUS['2xl'], padding: 18, gap: 4, backgroundColor: tone === 'warning' ? colors.warning : alpha(colors[tone], 0.12) }}>
          <T size="xl" weight="bold" font="heading" color={toneText}>
            {cover === null ? texts.product.coveredFor(AHEAD)
              : cover < 0.5 ? texts.product.runsOutToday
                : texts.product.runsOutIn(halfDays(cover).toLocaleString(currentLocale()))}
          </T>
          <T figures>{short > 0 ? texts.product.orderAtLeast(formatQuantity(roundUp(short, product.unit), product.unit)) : texts.product.enough}</T>
        </View>
      )}
      {plan && product.active && (sale || overstock) && (
        <View style={{ borderRadius: RADIUS['2xl'], padding: 18, gap: 12, backgroundColor: colors.warning }}>
          <Col gap={4}>
            <T size="xl" weight="bold" font="heading" color="warningForeground">{sale ? texts.markdown.onSaleTitle(sale.percent) : texts.markdown.tooMuch}</T>
            <T figures>
              {sale ? texts.markdown.prices(formatMoney(sale.salePrice, store.currency), formatMoney(sale.originalPrice, store.currency))
                : overstock && texts.markdown.why(formatExpected(overstock.excess, product.unit), formatMoney(overstock.atRisk, store.currency))}
            </T>
          </Col>
          <Row><Button size="sm" icon={Tag} onPress={() => setMarking(true)}>{sale ? texts.markdown.manage : texts.markdown.button}</Button></Row>
        </View>
      )}
      {plan && product.active && (
        <Button icon={ShoppingBag} style={{ height: 48 }}
          onPress={() => setBuying({ product, quantity: roundUp(short, product.unit), supplierId: product.supplier?.id })}>
          {texts.buy.button}
        </Button>
      )}

      {trend.isError ? <ErrorAlert error={trend.error} onRetry={() => void trend.refetch()} /> : (
        <Card badge={percent !== 0 && ahead ? <Badge tone="warning">{texts.weather.tag(signed(percent))}</Badge> : undefined}
          title={plan ? texts.product.chart : t.story.soldDays(PAST)} description={plan && ahead ? texts.product.chartHint : undefined}>
          {!trend.data || (plan && forecast.isPending) ? <Skeleton height={180} />
            : <ForecastChart sold={sold} ahead={ahead ?? []} unit={product.unit} />}
          {plan && forecast.data && !ahead && <T color="mutedForeground" style={{ marginTop: 10 }}>{texts.product.tooNew}</T>}
        </Card>
      )}

      {outlook && <WhatIf outlook={outlook} unit={product.unit} />}
      {can('handle_stock') && product.active && <AdjustStock product={product} />}

      {recent.length > 0 && (
        <Card title={texts.product.recent}>
          <Col gap={9}>
            {recent.map(({ day, quantity }) => (
              <Row key={day} gap={10}>
                <T color="mutedForeground" figures style={{ width: 92 }}>{formatWeekday(day)}</T>
                <View style={{ flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.secondary }}>
                  <View style={{ height: '100%', borderRadius: 4, width: `${(quantity / most) * 100}%`, backgroundColor: colors.chart1 }} />
                </View>
                <T weight="medium" figures align="right" style={{ width: 66 }}>{formatExpected(quantity, product.unit)}</T>
              </Row>
            ))}
            <T size="xs" color="mutedForeground" style={{ marginTop: 4 }}>{texts.product.recentNote}</T>
          </Col>
        </Card>
      )}

      <MarkdownSheet open={marking} product={product} overstock={overstock} onClose={() => setMarking(false)} />
      <BuySheet item={buying} onClose={() => setBuying(undefined)} />
    </>
  )
}
