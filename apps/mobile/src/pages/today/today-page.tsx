import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Layers } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { BuySheet, roundUp, type ToBuy } from '@/components/buy/buy-sheet'
import { Underline } from '@/components/drawings'
import { Button } from '@/components/ui/button'
import { Card, Col, Divided, Panel, Row } from '@/components/ui/layout'
import { LinkRow } from '@/components/ui/link-row'
import { AllGood, Badge, ErrorAlert, Skeleton } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useCurrentUser } from '@/auth/use-auth'
import { signed, WeatherCard } from '@/components/weather-card'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { forecastsApi, type ProductForecast } from '@/lib/forecasts-api'
import { formatExpected, formatLongDay, formatQuantity, formatShare, formatShortage, partOfDay, today } from '@/lib/format'
import { type Outlook, outlookOf } from '@/lib/outlook'
import type { ProductUnit } from '@/lib/products-api'
import { useDeck } from '@/pages/briefing/use-deck'
import { TodaysBriefing } from '@/pages/dashboard/briefing'
import { SetupChecklist } from '@/pages/dashboard/setup-checklist'
import { useStoreSetup } from '@/pages/dashboard/use-store-setup'
import { useWeather } from '@/weather/weather-provider'

const SHORT_ROWS = 5

type Row7 = { item: ProductForecast; outlook: Outlook }

// Pieces, kilograms and litres can't be added together, so totals are kept per unit.
function perUnit(rows: Row7[], amount: (row: Row7) => number): string {
  const totals = new Map<ProductUnit, number>()
  for (const row of rows) totals.set(row.item.product.unit, (totals.get(row.item.product.unit) ?? 0) + amount(row))
  return [...totals].map(([unit, total]) => formatExpected(total, unit)).join(' · ') || '—'
}

// The day at a glance: what to expect, what needs you, and what to buy. The money is in Reports.
export function TodayPage() {
  const t = useT()
  const texts = useMobileTexts()
  const [buying, setBuying] = useState<ToBuy | undefined>()
  const forecast = useQuery({
    queryKey: ['sales', 'forecast', 7],
    queryFn: () => forecastsApi.forecast(7),
    refetchOnMount: 'always',
  })
  const accuracy = useQuery({ queryKey: ['sales', 'forecast', 'accuracy'], queryFn: forecastsApi.accuracy })

  const model = (method: string) => t.common.models[method] ?? method
  const { adjust, percent } = useWeather()
  const deck = useDeck()
  const rows = forecast.data?.items.map((item) => ({ item, outlook: outlookOf(item, adjust) })) ?? []
  const short = rows.filter(({ outlook }) => outlook.shortage > 0).sort((a, b) => b.outlook.shortage - a.outlook.shortage)
  const chosen = accuracy.data?.models.find(({ method }) => method === accuracy.data.chosen)

  return (
    <>
      <Greeting />
      <SetupChecklist />

      {forecast.isError ? (
        <ErrorAlert error={forecast.error} onRetry={() => void forecast.refetch()} />
      ) : (
        <Panel style={{ padding: 20, gap: 12 }}>
          {!forecast.data ? <Skeleton height={110} /> : (
            <>
              <Row between align="flex-start">
                <Col>
                  <T weight="bold" color="mutedForeground">{texts.today.expectedToday}</T>
                  <T size="3xl" weight="bold" font="heading" figures>{perUnit(rows, ({ outlook }) => outlook.daily[0] ?? 0)}</T>
                </Col>
              </Row>
              <Row between gap={10} wrap>
                <T color="mutedForeground" figures>{texts.today.next7}: {perUnit(rows, ({ outlook }) => outlook.week)}</T>
                <Badge>{model(forecast.data.method)}</Badge>
                {percent !== 0 && <Badge tone="warning">{texts.weather.tag(signed(percent))}</Badge>}
              </Row>
            </>
          )}
        </Panel>
      )}

      <WeatherCard />

      <TodaysBriefing onBuy={setBuying} />
      {deck.cards.length > 0 && (
        <Button variant="secondary" icon={Layers} onPress={() => router.push('/briefing')}>{texts.deck.open(deck.cards.length)}</Button>
      )}

      {forecast.data && forecast.data.items.length > 0 && (
        <Card title={texts.today.short}>
          {short.length === 0 ? <AllGood>{texts.today.covered}</AllGood> : (
            <Col gap={10}>
              <Divided>
                {short.slice(0, SHORT_ROWS).map(({ item: { product }, outlook: { week, stock, shortage } }) => (
                  <Row key={product.id} between style={{ paddingVertical: 10 }}>
                    <Col style={{ flex: 1, minWidth: 0 }}>
                      <T weight="bold" numberOfLines={1} accessibilityRole="link" onPress={() => router.push(`/products/${product.id}`)}>{product.name}</T>
                      <T size="xs" color="mutedForeground" figures>
                        {texts.today.needs(formatExpected(week, product.unit), formatQuantity(stock, product.unit))}
                      </T>
                    </Col>
                    <T weight="extrabold" color="destructive" figures>−{formatShortage(shortage, product.unit)}</T>
                    <Button size="sm" label={`${texts.buy.button}: ${product.name}`}
                      onPress={() => setBuying({ product, quantity: roundUp(shortage, product.unit) })}>
                      {texts.buy.button}
                    </Button>
                  </Row>
                ))}
              </Divided>
              {short.length > SHORT_ROWS && (
                <Button variant="secondary" onPress={() => router.navigate('/orders')}>{texts.today.all(short.length)}</Button>
              )}
            </Col>
          )}
        </Card>
      )}

      <Panel>
        <LinkRow title={texts.today.reliable} onPress={() => router.push('/accuracy')}
          subtitle={chosen?.weekly_wape ? texts.today.offBy(formatShare(chosen.weekly_wape), model(chosen.method)) : texts.today.notYet} />
      </Panel>

      <BuySheet item={buying} onClose={() => setBuying(undefined)} />
    </>
  )
}

// The day starts with a person, not a page title.
function Greeting() {
  const user = useCurrentUser()
  const t = useT()
  const setup = useStoreSetup()
  const firstName = user.full_name.trim().split(/\s+/)[0]
  // A new store isn't "your shop today" yet: first it has to be set up.
  const settingUp = setup.data !== undefined && !setup.data.done
  return (
    <View style={{ alignItems: 'center' }}>
      <T size="2xl" font="hand" color="destructive">{formatLongDay(today())}</T>
      <T accessibilityRole="header" size="3xl" weight="bold" font="heading" align="center" style={{ marginTop: 2, marginBottom: 8 }}>
        {t.dashboard.greeting(partOfDay(), firstName)}{settingUp ? ` ${t.dashboard.getReady(user.store.name)}` : ''}
      </T>
      <Underline />
    </View>
  )
}
