import type { ReactNode } from 'react'
import { Text, type TextProps, View } from 'react-native'

import { useLanguage } from '@/i18n/language-context'
import type { ColorName } from '@/theme/colors'
import { type FontKind, fontFamily, type Weight } from '@/theme/fonts'
import { useColors } from '@/theme/theme-provider'

// Tailwind's sizes and their line heights.
const SIZES = {
  tiny: [11, 15], xs: [12, 16], sm: [14, 20], base: [16, 24], md: [17, 24], lg: [18, 26],
  xl: [20, 28], '2xl': [24, 32], '3xl': [30, 37], '4xl': [36, 44], '5xl': [46, 54],
} as const

export type TProps = TextProps & {
  size?: keyof typeof SIZES
  weight?: Weight
  color?: ColorName
  font?: FontKind
  align?: 'left' | 'center' | 'right'
  // Every digit the same width, so columns line up.
  figures?: boolean
}

export function T({ size = 'sm', weight = 'normal', color = 'foreground', font = 'sans', align, figures, style, ...props }: TProps) {
  const colors = useColors()
  // Headings have their own letters in Bulgarian, so a switch of language draws them again.
  useLanguage()
  const [fontSize, lineHeight] = SIZES[size]
  return (
    <Text
      {...props}
      style={[
        {
          fontFamily: fontFamily(font, weight), fontSize, color: colors[color], textAlign: align,
          lineHeight: font === 'hand' ? Math.round(fontSize * 1.25) : lineHeight,
        },
        font === 'heading' && { letterSpacing: -0.01 * fontSize },
        figures && { fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  )
}

// A bold word inside a <T>: only the weight changes, the rest is inherited.
export function B({ children, weight = 'bold', color }: { children: ReactNode; weight?: Weight; color?: ColorName }) {
  const colors = useColors()
  return <Text style={[{ fontFamily: fontFamily('sans', weight) }, color && { color: colors[color] }]}>{children}</Text>
}

// The title of a page and the line under it.
export function PageTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View>
      <T accessibilityRole="header" size="2xl" weight="semibold" font="heading">{title}</T>
      <T color="mutedForeground">{subtitle}</T>
    </View>
  )
}
