import { Check, ChevronDown, Ellipsis, type LucideIcon } from 'lucide-react-native'
import { type ReactNode, type RefObject, useRef, useState } from 'react'
import { type HostInstance, Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { IconButton } from '@/components/ui/button'
import { Overlay } from '@/components/ui/dialog'
import { Row } from '@/components/ui/layout'
import { Portal } from '@/components/ui/portal'
import { T } from '@/components/ui/text'
import { alpha, pillShadow, RADIUS } from '@/theme/colors'
import { useTheme } from '@/theme/theme-provider'

type Box = { x: number; y: number; width: number; height: number }

// Opens a small window right under (or, low on the screen, above) the thing that was pressed.
export function usePopover() {
  const anchor = useRef<HostInstance>(null)
  const [box, setBox] = useState<Box | null>(null)
  const open = () => anchor.current?.measureInWindow((x, y, width, height) => setBox({ x, y, width, height }))
  return { anchor, box, open, close: () => setBox(null) }
}

export function Popover({ box, onClose, width, align = 'start', children }: {
  box: Box | null
  onClose: () => void
  width?: number
  align?: 'start' | 'end'
  children: ReactNode
}) {
  const { colors } = useTheme()
  const window = useWindowDimensions()
  const insets = useSafeAreaInsets()
  if (!box) return null

  const wide = Math.min(width ?? box.width, window.width - 24)
  const left = align === 'end' ? box.x + box.width - wide : box.x
  const below = window.height - insets.bottom - (box.y + box.height) - 16
  const above = box.y - insets.top - 16
  const upwards = below < 260 && above > below

  return (
    <Portal>
      <Overlay onClose={onClose} backdrop={0}>
        <View style={{
          position: 'absolute', width: wide, left: Math.max(12, Math.min(left, window.width - wide - 12)),
          ...(upwards ? { bottom: window.height - box.y + 4 } : { top: box.y + box.height + 4 }),
          maxHeight: Math.min(420, upwards ? above : below), overflow: 'hidden', borderRadius: RADIUS.lg,
          backgroundColor: colors.popover, borderWidth: 1, borderColor: alpha(colors.foreground, 0.1),
          boxShadow: '0px 8px 24px rgba(45, 42, 38, 0.14)',
        }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 5 }}>{children}</ScrollView>
        </View>
      </Overlay>
    </Portal>
  )
}

export function MenuItem({ icon: Icon, children, onPress, checked, detail }: {
  icon?: LucideIcon
  children: string
  onPress: () => void
  checked?: boolean
  detail?: string
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="menuitem"
      accessibilityState={checked === undefined ? undefined : { checked }}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42, paddingHorizontal: 11, paddingVertical: 8,
        borderRadius: RADIUS.md, backgroundColor: pressed ? colors.secondary : 'transparent',
      })}
    >
      {Icon && <Icon size={16} color={colors.mutedForeground} />}
      <T weight="medium" style={{ flex: 1 }}>{children}</T>
      {detail && <T size="xs" color="mutedForeground" figures>{detail}</T>}
      {checked && <Check size={16} color={colors.foreground} />}
    </Pressable>
  )
}

export function MenuDivider() {
  const { colors } = useTheme()
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 5, marginHorizontal: -5 }} />
}

export type MenuAction = { icon: LucideIcon; label: string; onPress: () => void }

// The three dots at the end of a row.
export function RowMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const { anchor, box, open, close } = usePopover()
  return (
    <>
      <IconButton ref={anchor} icon={Ellipsis} label={label} onPress={open} />
      <Popover box={box} onClose={close} width={250} align="end">
        {actions.map((action) => (
          <MenuItem key={action.label} icon={action.icon}
            onPress={() => {
              close()
              action.onPress()
            }}>
            {action.label}
          </MenuItem>
        ))}
      </Popover>
    </>
  )
}

// What an input and a closed select look like.
export function useFieldStyle(invalid?: boolean, focused?: boolean) {
  const { colors, dark } = useTheme()
  return {
    height: 42, borderRadius: RADIUS.lg, borderWidth: 1, paddingHorizontal: 12,
    borderColor: invalid ? colors.destructive : focused ? colors.ring : colors.input,
    backgroundColor: dark ? alpha(colors.input, 0.3) : colors.card,
    boxShadow: focused ? `0px 0px 0px 3px ${alpha(invalid ? colors.destructive : colors.ring, 0.25)}` : undefined,
  }
}

// A closed field that opens something: a select, a date, the product picker.
export function FieldButton({ text, placeholder = '', onPress, invalid, disabled, icon: Icon = ChevronDown, label, anchor }: {
  text?: string
  placeholder?: string
  onPress: () => void
  invalid?: boolean
  disabled?: boolean
  icon?: LucideIcon
  label?: string
  anchor?: RefObject<HostInstance | null>
}) {
  const { colors } = useTheme()
  const field = useFieldStyle(invalid)
  return (
    <Pressable ref={anchor} onPress={onPress} disabled={disabled} accessibilityRole="button"
      accessibilityLabel={[label, text ?? placeholder].filter(Boolean).join(': ')}
      style={{ ...field, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: disabled ? 0.5 : 1 }}>
      <T size="base" numberOfLines={1} color={text ? 'foreground' : 'mutedForeground'} style={{ flex: 1 }}>{text ?? placeholder}</T>
      <Icon size={16} color={colors.mutedForeground} />
    </Pressable>
  )
}

export function Select<Value extends string>({ value, options, onChange, placeholder, label, invalid }: {
  value: Value | ''
  options: { value: Value; label: string }[]
  onChange: (value: Value) => void
  placeholder?: string
  label?: string
  invalid?: boolean
}) {
  const { anchor, box, open, close } = usePopover()
  return (
    <>
      <FieldButton anchor={anchor} onPress={open} label={label} placeholder={placeholder} invalid={invalid}
        text={options.find((option) => option.value === value)?.label} />
      <Popover box={box} onClose={close} width={box ? Math.max(box.width, 180) : undefined}>
        {options.map((option) => (
          <MenuItem key={option.value} checked={option.value === value}
            onPress={() => {
              close()
              if (option.value !== value) onChange(option.value)
            }}>
            {option.label}
          </MenuItem>
        ))}
      </Popover>
    </>
  )
}

// A row of pills, one of them lit. Scrolls sideways when the words are too long for the phone.
export function Tabs<Value extends string>({ value, options, onChange, label, inset = 16 }: {
  value: Value
  options: { value: Value; label: string }[]
  onChange: (value: Value) => void
  label?: string
  // How far the row may reach past its container, so it scrolls to the screen's very edge.
  inset?: number
}) {
  const { colors } = useTheme()
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -inset, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: inset }}>
      <Row gap={0} role="tablist" aria-label={label} style={{ backgroundColor: colors.secondary, borderRadius: 999, padding: 4, height: 42 }}>
        {options.map((option) => (
          <Pill key={option.value} active={option.value === value} onPress={() => onChange(option.value)}>{option.label}</Pill>
        ))}
      </Row>
    </ScrollView>
  )
}

export function Pill({ active, onPress, children, role = 'tab' }: {
  active: boolean
  onPress: () => void
  children: string
  role?: 'tab' | 'link'
}) {
  const { colors, dark } = useTheme()
  return (
    <Pressable onPress={onPress} role={role} aria-selected={active} style={{
      height: '100%', justifyContent: 'center', paddingHorizontal: 13, borderRadius: 999,
      borderWidth: 1, borderColor: active && dark ? colors.input : 'transparent',
      backgroundColor: active ? colors.card : 'transparent', boxShadow: active ? pillShadow : undefined,
    }}>
      <T weight="bold" numberOfLines={1} color={active ? 'foreground' : 'mutedForeground'}>{children}</T>
    </Pressable>
  )
}
