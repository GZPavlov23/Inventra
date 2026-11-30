import { Minus, Plus } from 'lucide-react-native'
import { Pressable, View } from 'react-native'

import { NumberInput } from '@/components/ui/field'
import { Col, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import type { ProductUnit } from '@/lib/products-api'
import { useColors } from '@/theme/theme-provider'

// What was typed as an amount, or null if it isn't one. Pieces are whole.
export function readQuantity(text: string, unit: ProductUnit): number | null {
  const value = Number(text)
  if (text.trim() === '' || !Number.isFinite(value) || value < 0) return null
  if (unit === 'pcs' && !Number.isInteger(value)) return null
  return Math.round(value * 1000) / 1000
}

// Big minus and plus around a number that can also be typed.
export function QuantityPicker({ value, onChange, unit, max, tone = 'primary', label }: {
  value: string
  onChange: (text: string) => void
  unit: ProductUnit
  max?: number
  tone?: 'primary' | 'destructive'
  label: string
}) {
  const t = useT()
  const texts = useMobileTexts()
  // Pieces step by 1; weighed goods by a tenth, which is what a till usually shows.
  const step = unit === 'pcs' ? 1 : 0.1
  const move = (by: number) => {
    const next = Math.max(0, Math.round(((Number(value) || 0) + by) * 1000) / 1000)
    onChange(String(max === undefined ? next : Math.min(max, next)))
  }
  return (
    <Col gap={4}>
      <Row gap={14}>
        <Step icon="minus" label={texts.less} tone={tone} onPress={() => move(-step)} />
        <NumberInput whole={unit === 'pcs'} selectTextOnFocus accessibilityLabel={label} value={value} onChangeText={onChange}
          invalid={readQuantity(value, unit) === null}
          style={{ flex: 1, height: 60, fontSize: 28, textAlign: 'center', fontFamily: 'Nunito-700' }} />
        <Step icon="plus" label={texts.more} tone={tone} onPress={() => move(step)} />
      </Row>
      <T size="xs" color="mutedForeground" align="center">{t.products.units[unit]}</T>
    </Col>
  )
}

function Step({ icon, label, tone, onPress }: { icon: 'minus' | 'plus'; label: string; tone: 'primary' | 'destructive'; onPress: () => void }) {
  const colors = useColors()
  const Icon = icon === 'minus' ? Minus : Plus
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: colors[tone] }}>
        <Icon size={26} strokeWidth={2.6} color={colors.primaryForeground} />
      </View>
    </Pressable>
  )
}
