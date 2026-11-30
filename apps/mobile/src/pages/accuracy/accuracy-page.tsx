import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'

import { ModelBars, modelColor } from '@/components/model-bars'
import { Card, Col, Panel, Row } from '@/components/ui/layout'
import { Badge, ErrorAlert, ListSkeleton, Total } from '@/components/ui/small'
import { PageTitle, T } from '@/components/ui/text'
import type { Messages } from '@/i18n/en'
import { currentLocale } from '@/i18n/language'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { type AccuracyReport, forecastsApi } from '@/lib/forecasts-api'
import { formatShare } from '@/lib/format'
import { useColors } from '@/theme/theme-provider'

const number = (value: number) => new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 }).format(value)

// Why the store uses the forecast it uses, from the same numbers it was chosen by.
function reason(report: AccuracyReport, t: Messages, texts: ReturnType<typeof useMobileTexts>): string {
  const name = (method: string) => t.common.models[method] ?? method
  const chosen = report.models.find(({ method }) => method === report.chosen)
  if (!chosen?.weekly_wape) return texts.accuracy.noHistory
  const second = report.models
    .filter(({ method, weekly_wape: error }) => method !== report.chosen && error !== null)
    .sort((a, b) => Number(a.weekly_wape) - Number(b.weekly_wape))[0]
  if (!second) return texts.accuracy.onlyOne(name(report.chosen))
  const points = (Number(second.weekly_wape) - Number(chosen.weekly_wape)) * 100
  return texts.accuracy.best(name(report.chosen), number(points), name(second.method))
}

export function AccuracyPage() {
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const accuracy = useQuery({ queryKey: ['sales', 'forecast', 'accuracy'], queryFn: forecastsApi.accuracy })
  const bias = (value: number) => (Math.abs(value) < 0.5 ? texts.accuracy.right
    : value > 0 ? texts.accuracy.tooMuch(number(value)) : texts.accuracy.tooLittle(number(-value)))

  return (
    <>
      <PageTitle title={texts.accuracy.title} subtitle={texts.accuracy.subtitle} />
      {accuracy.isError ? (
        <ErrorAlert error={accuracy.error} onRetry={() => void accuracy.refetch()} />
      ) : !accuracy.data ? (
        <ListSkeleton />
      ) : (
        <>
          <Card title={texts.accuracy.inUse} badge={<Badge tone="good">{t.common.models[accuracy.data.chosen] ?? accuracy.data.chosen}</Badge>}>
            <T size="base">{reason(accuracy.data, t, texts)}</T>
          </Card>
          <Card title={texts.accuracy.weekly} description={texts.accuracy.weeklyHint}>
            <ModelBars report={accuracy.data} field="weekly_wape" />
          </Card>
          <Card title={texts.accuracy.daily} description={texts.accuracy.dailyHint}>
            <ModelBars report={accuracy.data} field="daily_wape" />
          </Card>
          {accuracy.data.models.map((model) => (
            <Panel key={model.method} style={{ padding: 20, gap: 8 }}>
              <Row gap={10}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors[modelColor(model.method)] }} />
                <T size="base" weight="bold" style={{ flex: 1 }}>{t.common.models[model.method] ?? model.method}</T>
                {model.method === accuracy.data.chosen && <Badge tone="good">{texts.accuracy.inUse}</Badge>}
              </Row>
              <T color="mutedForeground">{texts.accuracy.explain[model.method]}</T>
              <Col gap={4}>
                <Total strong label={texts.accuracy.weekly} value={formatShare(model.weekly_wape)} />
                <Total label={texts.accuracy.daily} value={formatShare(model.daily_wape)} />
                <Total label={texts.accuracy.bias} value={bias(Number(model.bias))} />
                <Total label={texts.accuracy.scored} value={texts.accuracy.scoredOn(model.days, model.products)} />
              </Col>
            </Panel>
          ))}
          <Card title={texts.accuracy.how}>
            <Col gap={10}>
              <T color="mutedForeground">{t.forecast.accuracyText}</T>
              {t.forecast.notes.map((note) => <T key={note} color="mutedForeground">{note}</T>)}
            </Col>
          </Card>
        </>
      )}
    </>
  )
}
