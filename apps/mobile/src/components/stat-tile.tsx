import { Children, type ReactNode } from 'react'
import { View } from 'react-native'

import { Col, Panel, Row } from '@/components/ui/layout'
import { Skeleton } from '@/components/ui/small'
import { T } from '@/components/ui/text'

// Readings, each a small card resting on the page. A last one without a neighbour keeps its size.
export function StatPanel({ columns = 2, children }: { columns?: 1 | 2; children: ReactNode }) {
  const tiles = Children.toArray(children)
  return (
    <Col gap={12}>
      {Array.from({ length: Math.ceil(tiles.length / columns) }, (_, row) => (
        <Row key={row} gap={12} align="stretch">
          {Array.from({ length: columns }, (_, column) => (
            <View key={column} style={{ flex: 1 }}>{tiles[row * columns + column]}</View>
          ))}
        </Row>
      ))}
    </Col>
  )
}

export function StatTile({ label, value, note }: { label: string; value?: string; note?: string }) {
  return (
    <Panel style={{ flex: 1, gap: 4, paddingHorizontal: 16, paddingVertical: 16 }} role="group" aria-label={label}>
      <T weight="bold" color="mutedForeground">{label}</T>
      {value === undefined ? (
        <Skeleton height={30} width={96} />
      ) : (
        // Long amounts shrink to fit half a phone instead of being cut.
        <T size="3xl" weight="bold" font="heading" figures numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
          style={value.length >= 8 && { fontSize: value.length >= 10 ? 22 : 27 }}>
          {value}
        </T>
      )}
      <T size="xs" color="mutedForeground" style={{ minHeight: 16 }}>{note}</T>
    </Panel>
  )
}
