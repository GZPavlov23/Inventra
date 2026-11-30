import { Children, isValidElement, type ReactNode } from 'react'
import { View, type ViewProps } from 'react-native'

import { T } from '@/components/ui/text'
import { RADIUS, softShadow } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

type RowProps = ViewProps & {
  gap?: number
  wrap?: boolean
  between?: boolean
  align?: 'center' | 'flex-start' | 'flex-end' | 'baseline' | 'stretch'
}

export function Row({ gap = 12, wrap, between, align = 'center', style, ...props }: RowProps) {
  return (
    <View
      {...props}
      style={[
        { flexDirection: 'row', alignItems: align, gap, flexWrap: wrap ? 'wrap' : 'nowrap' },
        between && { justifyContent: 'space-between' },
        style,
      ]}
    />
  )
}

export function Col({ gap = 0, style, ...props }: ViewProps & { gap?: number }) {
  return <View {...props} style={[{ gap }, style]} />
}

// White paper resting on the page. Lists go in without padding, so their lines reach the edges.
export function Panel({ radius = '2xl', style, ...props }: ViewProps & { radius?: '2xl' | '3xl' }) {
  const colors = useColors()
  return (
    <View
      {...props}
      style={[{ backgroundColor: colors.card, borderRadius: RADIUS[radius], boxShadow: softShadow(colors) }, style]}
    />
  )
}

export function Card({ title, description, badge, action, children }: {
  title?: string
  description?: string
  badge?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <Panel style={{ padding: 20, gap: 20 }}>
      {title && (
        <Col gap={14}>
          <Col gap={4}>
            <Row gap={8} wrap>
              <T accessibilityRole="header" size="base" weight="medium" font="heading">{title}</T>
              {badge}
            </Row>
            {description && <T color="mutedForeground">{description}</T>}
          </Col>
          {action && <Row>{action}</Row>}
        </Col>
      )}
      <View>{children}</View>
    </Panel>
  )
}

// Children with a thin line between them, like a table's rows.
export function Divided({ children, dashed, padding = 0, label }: {
  children: ReactNode
  dashed?: boolean
  padding?: number
  label?: string
}) {
  const colors = useColors()
  return (
    <View role="list" aria-label={label}>
      {Children.toArray(children).map((child, index) => (
        <View key={isValidElement(child) ? child.key : index} style={[
          { paddingHorizontal: padding },
          index > 0 && { borderTopWidth: 1, borderColor: colors.border, borderStyle: dashed ? 'dashed' : 'solid' },
        ]}>
          {child}
        </View>
      ))}
    </View>
  )
}

export function Divider({ dashed }: { dashed?: boolean }) {
  const colors = useColors()
  return <View style={{ borderTopWidth: 1, borderColor: colors.border, borderStyle: dashed ? 'dashed' : 'solid' }} />
}

// Two fields next to each other.
export function Pair({ children }: { children: ReactNode }) {
  return (
    <Row gap={12} align="flex-start">
      {Children.toArray(children).map((child, index) => <View key={index} style={{ flex: 1, minWidth: 0 }}>{child}</View>)}
    </Row>
  )
}
