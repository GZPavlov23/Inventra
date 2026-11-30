import { ChevronRight, type LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Pressable } from 'react-native'

import { Col, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { useColors } from '@/theme/theme-provider'

// A line of a list that leads somewhere.
export function LinkRow({ icon: Icon, title, subtitle, right, onPress }: {
  icon?: LucideIcon
  title: string
  subtitle?: string
  right?: ReactNode
  onPress: () => void
}) {
  const colors = useColors()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Row gap={14} style={{ paddingHorizontal: 18, paddingVertical: 13, minHeight: 54 }}>
        {Icon && <Icon size={20} color={colors.mutedForeground} />}
        <Col style={{ flex: 1, minWidth: 0 }}>
          <T size="base" weight="medium">{title}</T>
          {subtitle && <T color="mutedForeground" numberOfLines={2} figures>{subtitle}</T>}
        </Col>
        {right}
        <ChevronRight size={18} color={colors.mutedForeground} />
      </Row>
    </Pressable>
  )
}
