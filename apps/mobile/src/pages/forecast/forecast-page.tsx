import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { TrendingUp } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { RankedBars } from '@/components/ranked-bars'
import { StatPanel, StatTile } from '@/components/stat-tile'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { LinkRow } from '@/components/ui/link-row'
import { Tabs } from '@/components/ui/menu'
import { Badge, Empty, ErrorAlert, ListSkeleton } from '@/components/ui/small'
import { PageTitle, T } from '@/components/ui/text'
import { useListParams } from '@/hooks/use-list-params'
import { currentLocale } from '@/i18n/language'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { forecastsApi, type ProductForecast } from '@/lib/forecasts-api'
import { formatExpected, formatQuantity, formatShare, formatShortage, formatWeekday } from '@/lib/format'
import { useColors } from '@/theme/theme-provider'

const HORIZONS = [7, 14]

export function ForecastPage() {
  const t = useT()
  const texts = useMobileTexts()
  const { params, updateParams } = useListParams()
  const horizon = params.days === '14' ? 14 : 7

  const forecast = useQuery({
    // Sales and stock both change this page, so it is asked for again on every visit.
    queryKey: ['sales', 'forecast', horizon],
    queryFn: () => forecastsApi.forecast(horizon),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  })
  const accuracy = useQuery({
    queryKey: ['sales', 'forecast', 'accuracy'],
    queryFn: forecastsApi.accuracy,
    refetchOnMount: 'always',
  })
  const [viewing, setViewing] = useState<ProductForecast | undefined>()

  const failed = [forecast, accuracy].find((query) => query.isError)
  const items = forecast.data?.items
  const short = items?.filter((item) => Number(item.shortage) > 0).length
  const chosen = accuracy.data?.models.find((model) => model.method === accuracy.data.chosen)

  return (
    <>
      <PageTitle title={t.nav.forecast} subtitle={t.forecast.subtitle} />

      {failed ? (
        <ErrorAlert error={failed.error} onRetry={() => {
          void forecast.refetch()
          void accuracy.refetch()
        }} />
      ) : items?.length === 0 ? (
        <Empty icon={TrendingUp} title={t.forecast.notEnough} text={t.forecast.notEnoughText}>
          <Button variant="outline" onPress={() => router.push('/sales')}>{t.forecast.goToSales}</Button>
        </Empty>
      ) : (
        <>
          <StatPanel>
            <StatTile label={t.forecast.runningShort} value={short?.toLocaleString(currentLocale())} note={t.forecast.withinDays(horizon)} />
            <StatTile label={t.forecast.enoughStock} note={t.forecast.forDays(horizon)}
              value={items && short !== undefined ? (items.length - short).toLocaleString(currentLocale()) : undefined} />
            <StatTile label={t.forecast.errorPerWeek} value={accuracy.data && formatShare(chosen?.weekly_wape ?? null)} note={t.forecast.measured} />
          </StatPanel>

          <Col gap={10}>
            <Tabs value={String(horizon)} onChange={(value) => updateParams({ days: value === '14' ? '14' : null })}
              options={HORIZONS.map((days) => ({ value: String(days), label: t.forecast.nextDays(days) }))} />
            {forecast.data && <T color="mutedForeground">{t.forecast.model(t.common.models[forecast.data.method] ?? forecast.data.method)}</T>}
          </Col>

          {!items ? <ListSkeleton /> : (
            <Panel style={{ opacity: forecast.isPlaceholderData ? 0.6 : 1 }}>
              <Divided label={t.forecast.caption}>
                {items.map((item) => <ForecastRow key={item.product.id} item={item} onOpen={() => setViewing(item)} />)}
              </Divided>
            </Panel>
          )}

          {forecast.data && forecast.data.not_enough_history > 0 && (
            <T color="mutedForeground">{t.forecast.tooLittle(forecast.data.not_enough_history)}</T>
          )}
          <Panel><LinkRow title={texts.menu.accuracy} subtitle={texts.accuracy.subtitle} onPress={() => router.push('/accuracy')} /></Panel>
        </>
      )}

      <Dialog open={viewing !== undefined} onOpenChange={() => setViewing(undefined)} title={viewing?.product.name ?? ''} dismissable
        description={viewing && t.forecast.basedOn(viewing.history_days)}>
        {viewing && (
          <RankedBars label={t.forecast.perDay} rows={viewing.days.map(({ day, quantity }) => ({
            key: day,
            label: formatWeekday(day),
            amount: Number(quantity),
            value: formatExpected(quantity, viewing.product.unit),
          }))} />
        )}
      </Dialog>
    </>
  )
}

function ForecastRow({ item, onOpen }: { item: ProductForecast; onOpen: () => void }) {
  const t = useT()
  const { product } = item
  const isShort = Number(item.shortage) > 0
  return (
    <Pressable onPress={onOpen} accessibilityRole="button">
      <Row gap={12} style={{ paddingHorizontal: 18, paddingVertical: 14 }}>
        <Col gap={4} style={{ flex: 1, minWidth: 0 }}>
          <T weight="medium">{product.name}</T>
          <T size="xs" color="mutedForeground" figures>{t.forecast.expectedSales}: {formatExpected(item.total, product.unit)}</T>
          <T size="xs" color="mutedForeground" figures>{t.forecast.canBeSold}: {formatQuantity(item.stock, product.unit)}</T>
        </Col>
        <Col gap={8} style={{ alignItems: 'flex-end' }}>
          {isShort
            ? <Badge tone="warning">{t.forecast.short(formatShortage(item.shortage, product.unit))}</Badge>
            : <T color="mutedForeground">{t.forecast.enough}</T>}
          <DayBars days={item.days} />
        </Col>
      </Row>
    </Pressable>
  )
}

// One small bar per day. Only a shape to glance at: the numbers are in the details.
function DayBars({ days }: { days: ProductForecast['days'] }) {
  const colors = useColors()
  const largest = Math.max(...days.map(({ quantity }) => Number(quantity)), 0)
  return (
    <Row gap={2} align="flex-end" style={{ height: 24 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {days.map(({ day, quantity }) => (
        <View key={day} style={{
          width: 6, borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: colors.chart1,
          height: `${largest > 0 ? Math.max((Number(quantity) / largest) * 100, 4) : 4}%`,
        }} />
      ))}
    </Row>
  )
}
