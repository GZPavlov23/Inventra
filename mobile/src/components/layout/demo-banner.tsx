import { Pressable } from 'react-native'

import { useAuth } from '@/auth/use-auth'
import { T } from '@/components/ui/text'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { isDemo } from '@/lib/api'
import { useColors } from '@/theme/theme-provider'

// On every page of the demo, so nobody takes invented numbers for real ones. A tap leaves it.
export function DemoBanner() {
  const texts = useMobileTexts()
  const colors = useColors()
  const { logout } = useAuth()
  if (!isDemo()) return null
  return (
    <Pressable onPress={() => void logout()} accessibilityRole="button" accessibilityHint={texts.demo.leave}
      style={{ backgroundColor: colors.warning, paddingHorizontal: 16, paddingVertical: 7 }}>
      <T size="xs" weight="bold" align="center" color="warningForeground">{texts.demo.banner}</T>
    </Pressable>
  )
}
