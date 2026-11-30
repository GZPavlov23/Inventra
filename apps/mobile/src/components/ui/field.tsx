import { CalendarDays, ChevronLeft, ChevronRight, Search } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { Pressable, type StyleProp, TextInput, type TextInputProps, View, type ViewStyle } from 'react-native'

import { Button, IconButton } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Col, Row } from '@/components/ui/layout'
import { FieldButton, useFieldStyle } from '@/components/ui/menu'
import { B, T } from '@/components/ui/text'
import { currentLocale } from '@/i18n/language'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { addDays, formatDay, formatLongDay, formatShortWeekday, startOfWeek, today } from '@/lib/format'
import { useColors } from '@/theme/theme-provider'

export function FormField({ label, required, error, hint, small, children, style }: {
  label: string
  required?: boolean
  error?: string
  hint?: string
  // A quieter label, for the many fields of a delivery's lines.
  small?: boolean
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  return (
    <Col gap={small ? 4 : 8} style={style}>
      <T size={small ? 'xs' : 'sm'} weight={small ? 'normal' : 'medium'} color={small ? 'mutedForeground' : 'foreground'}>
        {label}
        {required && <B weight="medium" color="destructive"> *</B>}
      </T>
      {children}
      {error ? <T size="xs" color="destructive" role="alert">{error}</T> : hint && <T size="xs" color="mutedForeground">{hint}</T>}
    </Col>
  )
}

export type InputProps = TextInputProps & { invalid?: boolean; paddingLeft?: number; paddingRight?: number }

export function Input({ invalid, paddingLeft, paddingRight, style, editable = true, multiline, ...props }: InputProps) {
  const colors = useColors()
  const [focused, setFocused] = useState(false)
  const field = useFieldStyle(invalid, focused)
  return (
    <TextInput
      {...props}
      editable={editable}
      multiline={multiline}
      placeholderTextColor={colors.mutedForeground}
      selectionColor={colors.ring}
      onFocus={(event) => {
        setFocused(true)
        props.onFocus?.(event)
      }}
      onBlur={(event) => {
        setFocused(false)
        props.onBlur?.(event)
      }}
      style={[
        field,
        { fontFamily: 'Nunito-400', fontSize: 16, color: colors.foreground, paddingVertical: 0, minWidth: 0, outlineColor: 'transparent' },
        paddingLeft !== undefined && { paddingLeft },
        paddingRight !== undefined && { paddingRight },
        multiline && { height: 'auto', minHeight: 84, paddingVertical: 10, textAlignVertical: 'top' },
        !editable && { opacity: 0.5 },
        style,
      ]}
    />
  )
}

// A Bulgarian keyboard types "1,59"; the API reads "1.59". "whole" only chooses the keyboard: a
// half typed or pasted anyway stays as it is, and the API explains what is wrong with it.
export function NumberInput({ onChangeText, whole, negative, ...props }: InputProps & { whole?: boolean; negative?: boolean }) {
  return (
    <Input
      {...props}
      keyboardType={negative ? 'numbers-and-punctuation' : whole ? 'number-pad' : 'decimal-pad'}
      onChangeText={(text) => {
        const typed = text.replace(/,/g, '.').replace(negative ? /[^0-9.-]/g : /[^0-9.]/g, '')
        const [first, ...rest] = typed.split('.')
        onChangeText?.(rest.length === 0 ? first : `${first}.${rest.join('')}`)
      }}
    />
  )
}

export function SearchInput(props: InputProps) {
  const colors = useColors()
  return (
    <View>
      <Input {...props} paddingLeft={38} autoCapitalize="none" autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" />
      <View style={{ position: 'absolute', left: 13, top: 13, pointerEvents: 'none' }}>
        <Search size={16} color={colors.mutedForeground} />
      </View>
    </View>
  )
}

// A day as "2026-11-30", or empty.
export function DateInput({ value, onChange, min = today(), label, invalid, disabled }: {
  value: string
  onChange: (day: string) => void
  min?: string
  label: string
  invalid?: boolean
  disabled?: boolean
}) {
  const texts = useMobileTexts()
  const [open, setOpen] = useState(false)
  return (
    <>
      <FieldButton text={value ? formatDay(value) : undefined} placeholder={texts.chooseDate} icon={CalendarDays} label={label}
        invalid={invalid} disabled={disabled} onPress={() => setOpen(true)} />
      <Dialog open={open} onOpenChange={setOpen} title={label} dismissable>
        <MonthGrid value={value} min={min} onChoose={(day) => {
          onChange(day)
          setOpen(false)
        }} />
      </Dialog>
    </>
  )
}

// A month as a grid in the website's own style, the same on both kinds of phone.
function MonthGrid({ value, min, onChoose }: { value: string; min: string; onChoose: (day: string) => void }) {
  const colors = useColors()
  const texts = useMobileTexts()
  const [month, setMonth] = useState((value || today()).slice(0, 7))
  const [year, number] = month.split('-').map(Number)
  const shift = (by: number) => {
    const moved = new Date(year, number - 1 + by, 1)
    setMonth(`${moved.getFullYear()}-${String(moved.getMonth() + 1).padStart(2, '0')}`)
  }
  const first = startOfWeek(`${month}-01`)
  const title = new Intl.DateTimeFormat(currentLocale(), { month: 'long', year: 'numeric' }).format(new Date(year, number - 1, 1))

  return (
    <Col gap={12}>
      <Row between>
        <IconButton icon={ChevronLeft} variant="secondary" label={texts.earlierMonth} disabled={month <= min.slice(0, 7)} onPress={() => shift(-1)} />
        <T size="base" weight="bold">{title}</T>
        <IconButton icon={ChevronRight} variant="secondary" label={texts.laterMonth} onPress={() => shift(1)} />
      </Row>
      <Row gap={0}>
        {Array.from({ length: 7 }, (_, index) => (
          <T key={index} size="xs" weight="bold" color="mutedForeground" align="center" style={{ flex: 1 }}>
            {formatShortWeekday(addDays(first, index))}
          </T>
        ))}
      </Row>
      <Col gap={2}>
        {Array.from({ length: 6 }, (_, week) => (
          <Row key={week} gap={0}>
            {Array.from({ length: 7 }, (_, index) => {
              const day = addDays(first, week * 7 + index)
              const chosen = day === value
              const disabled = day < min
              return (
                <View key={day} style={{ flex: 1, alignItems: 'center' }}>
                  <Pressable disabled={disabled} onPress={() => onChoose(day)} accessibilityRole="button"
                    accessibilityLabel={formatLongDay(day)} accessibilityState={{ selected: chosen, disabled }}
                    style={({ pressed }) => ({
                      width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: chosen ? colors.primary : pressed ? colors.secondary : 'transparent',
                      borderWidth: day === today() && !chosen ? 2 : 0, borderColor: colors.foreground,
                    })}>
                    <T figures weight={chosen ? 'bold' : 'medium'} color={chosen ? 'primaryForeground' : 'foreground'}
                      style={{ opacity: disabled ? 0.3 : day.slice(0, 7) === month ? 1 : 0.5 }}>
                      {Number(day.slice(8))}
                    </T>
                  </Pressable>
                </View>
              )
            })}
          </Row>
        ))}
      </Col>
      {value !== '' && <Button variant="outline" onPress={() => onChoose('')}>{texts.clear}</Button>}
    </Col>
  )
}
