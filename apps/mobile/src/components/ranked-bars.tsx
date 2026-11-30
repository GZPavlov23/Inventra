import { View } from 'react-native'

import { Col, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { useColors } from '@/theme/theme-provider'

export type RankedRow = {
  key: string
  label: string
  // The bar's length.
  amount: number
  value: string
  detail?: string
}

// Horizontal bars from one baseline, each with its value written beside it.
export function RankedBars({ rows, label }: { rows: RankedRow[]; label: string }) {
  const colors = useColors()
  const largest = Math.max(...rows.map((row) => row.amount), 0)

  return (
    <Col gap={12} role="list" aria-label={label}>
      {rows.map((row) => (
        <Col key={row.key} gap={4}>
          <Row align="baseline" gap={10}>
            <T numberOfLines={1} style={{ flex: 1 }}>{row.label}</T>
            {row.detail && <T size="xs" color="mutedForeground">{row.detail}</T>}
            <T weight="medium" figures>{row.value}</T>
          </Row>
          {/* Every bar has the full width to itself, so the lengths compare honestly. */}
          <View style={{
            height: 8, borderTopRightRadius: 6, borderBottomRightRadius: 6, backgroundColor: colors.chart1,
            width: `${largest > 0 ? Math.max((row.amount / largest) * 100, 1) : 0}%`,
          }} />
        </Col>
      ))}
    </Col>
  )
}
