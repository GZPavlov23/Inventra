import { View } from 'react-native'

import { Col, Row } from '@/components/ui/layout'
import { Badge } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import type { AccuracyReport } from '@/lib/forecasts-api'
import { formatShare } from '@/lib/format'
import type { ColorName } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

// A forecast model keeps its colour everywhere.
const COLORS: Record<string, ColorName> = {
  'Machine learning': 'chart1', 'Average of the last 7 days': 'chart2', 'Same weekday, last 4 weeks': 'chart3',
}
export const modelColor = (method: string): ColorName => COLORS[method] ?? 'mutedForeground'

// The error of each forecast model, lower is better; the one the store uses is marked.
export function ModelBars({ report, field }: { report: AccuracyReport; field: 'weekly_wape' | 'daily_wape' }) {
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const largest = Math.max(0.01, ...report.models.map((model) => Number(model[field] ?? 0)))
  return (
    <Col gap={14}>
      {report.models.map((model) => {
        const used = model.method === report.chosen
        return (
          <Col key={model.method} gap={6}>
            <Row between>
              <Row gap={8} wrap style={{ flex: 1 }}>
                <T weight={used ? 'bold' : 'normal'}>{t.common.models[model.method] ?? model.method}</T>
                {used && <Badge tone="good">{texts.accuracy.inUse}</Badge>}
              </Row>
              <T weight="bold" figures>{formatShare(model[field])}</T>
            </Row>
            <View style={{ height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.secondary }}>
              <View style={{
                height: '100%', borderRadius: 5, backgroundColor: colors[modelColor(model.method)], opacity: used ? 1 : 0.55,
                width: `${(Number(model[field] ?? 0) / largest) * 100}%`,
              }} />
            </View>
          </Col>
        )
      })}
    </Col>
  )
}
