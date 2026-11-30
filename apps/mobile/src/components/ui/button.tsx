import type { LucideIcon } from 'lucide-react-native'
import type { Ref } from 'react'
import { ActivityIndicator, type HostInstance, Pressable, type StyleProp, type ViewStyle } from 'react-native'

import { T } from '@/components/ui/text'
import { alpha, type ColorName, type Colors } from '@/theme/colors'
import { useTheme } from '@/theme/theme-provider'

type Variant = 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive' | 'solidDestructive' | 'solidSignal' | 'link'

type ButtonProps = {
  children: string
  onPress?: () => void
  variant?: Variant
  size?: 'default' | 'sm'
  icon?: LucideIcon
  iconRight?: LucideIcon
  disabled?: boolean
  loading?: boolean
  // What a screen reader says, when the words on the button aren't enough.
  label?: string
  color?: ColorName
  style?: StyleProp<ViewStyle>
}

function look(variant: Variant, colors: Colors, dark: boolean): { background: string; text: string; border?: string } {
  switch (variant) {
    case 'default':
      return { background: colors.primary, text: colors.primaryForeground }
    case 'outline':
      return {
        background: dark ? alpha(colors.input, 0.3) : colors.background,
        text: colors.foreground,
        border: dark ? colors.input : colors.border,
      }
    case 'secondary':
      return { background: colors.secondary, text: colors.foreground }
    case 'destructive':
      return { background: alpha(colors.destructive, dark ? 0.2 : 0.1), text: colors.destructive }
    case 'solidDestructive':
      return { background: colors.destructive, text: colors.primaryForeground }
    case 'solidSignal':
      return { background: colors.signal, text: '#1f1b17' }
    case 'ghost':
    case 'link':
      return { background: 'transparent', text: colors.foreground }
  }
}

// A full pill. Pressing nudges it down a pixel, as on the website.
export function Button({
  children, onPress, variant = 'default', size = 'default', icon: Icon, iconRight: IconRight, disabled, loading, label,
  color, style,
}: ButtonProps) {
  const { colors, dark } = useTheme()
  const { background, text, border } = look(variant, colors, dark)
  const small = size === 'sm'
  const link = variant === 'link'
  const iconSize = small ? 14 : 16
  const ink = color ? colors[color] : text
  const off = Boolean(disabled || loading)

  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label ?? children}
      accessibilityState={{ disabled: off, busy: Boolean(loading) }}
      // Small buttons still take a whole fingertip.
      hitSlop={link ? 10 : small ? 6 : 3}
      style={({ pressed }) => [
        {
          height: link ? undefined : small ? 34 : 40,
          paddingHorizontal: link ? 0 : small ? 13 : 18,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 999,
          backgroundColor: background, borderWidth: border ? 1 : 0, borderColor: border,
          opacity: off ? 0.5 : pressed ? 0.8 : 1, transform: [{ translateY: pressed ? 1 : 0 }],
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={ink} /> : Icon && <Icon size={iconSize} color={ink} strokeWidth={2.2} />}
      <T weight="bold" numberOfLines={1} style={{ color: ink, fontSize: small ? 13 : 14, flexShrink: 1 }}>{children}</T>
      {IconRight && <IconRight size={iconSize} color={ink} strokeWidth={2.2} />}
    </Pressable>
  )
}

export function IconButton({ icon: Icon, label, onPress, variant = 'ghost', size = 36, disabled, ref }: {
  icon: LucideIcon
  label: string
  onPress?: () => void
  variant?: 'ghost' | 'secondary' | 'primary'
  size?: number
  disabled?: boolean
  ref?: Ref<HostInstance>
}) {
  const { colors } = useTheme()
  const [background, ink] = {
    ghost: ['transparent', colors.foreground],
    secondary: [colors.secondary, colors.mutedForeground],
    primary: [colors.primary, colors.primaryForeground],
  }[variant]
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({
        width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed && variant === 'ghost' ? colors.muted : background, opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      <Icon size={size > 40 ? 20 : 17} color={ink} />
    </Pressable>
  )
}
