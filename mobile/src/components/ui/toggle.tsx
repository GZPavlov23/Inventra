import { Platform, Switch } from 'react-native'

import { useColors } from '@/theme/theme-provider'

// On or off. Green, unless being on is bad news.
export function Toggle({ value, onChange, label, tone = 'good' }: {
  value: boolean
  onChange: (value: boolean) => void
  label: string
  tone?: 'good' | 'destructive'
}) {
  const colors = useColors()
  return (
    <Switch value={value} onValueChange={onChange} accessibilityLabel={label}
      trackColor={{ true: colors[tone], false: colors.input }} thumbColor={colors.card}
      // The browser preview has a colour of its own for this.
      {...(Platform.OS === 'web' && { activeThumbColor: colors.card })} />
  )
}
