import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { Pressable, View } from 'react-native'

import { Col, Panel, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { useColors } from '@/theme/theme-provider'

// Something useful now and then: a line that opens into a card.
export function Fold({ icon: Icon, title, subtitle, children }: {
  icon: LucideIcon
  title: string
  subtitle?: string
  children: ReactNode
}) {
  const colors = useColors()
  const [open, setOpen] = useState(false)
  const Chevron = open ? ChevronUp : ChevronDown
  return (
    <Panel>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Row gap={14} style={{ paddingHorizontal: 18, paddingVertical: 14 }}>
          <Icon size={20} color={colors.mutedForeground} />
          <Col style={{ flex: 1 }}>
            <T size="base" weight="medium">{title}</T>
            {subtitle && <T color="mutedForeground">{subtitle}</T>}
          </Col>
          <Chevron size={18} color={colors.mutedForeground} />
        </Row>
      </Pressable>
      {open && <View style={{ paddingHorizontal: 18, paddingBottom: 18, gap: 14 }}>{children}</View>}
    </Panel>
  )
}
