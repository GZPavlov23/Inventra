import { router } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useCurrentUser } from '@/auth/use-auth'
import { Brand } from '@/components/layout/brand'
import { DemoBanner } from '@/components/layout/demo-banner'
import { LanguageToggle } from '@/components/layout/language-toggle'
import { Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { APP_NAME } from '@/config/app'
import { useT } from '@/i18n/language-context'
import { useColors } from '@/theme/theme-provider'

function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/)
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

// The logo and the language on every page; the person opens everything that isn't a tab.
export function AppHeader() {
  const user = useCurrentUser()
  const t = useT()
  const colors = useColors()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: colors.background, borderBottomWidth: 1, borderColor: colors.border }}>
      <Row between style={{ paddingHorizontal: 16, paddingVertical: 10, width: '100%', maxWidth: 752, alignSelf: 'center' }}>
        <Pressable onPress={() => router.navigate('/')} accessibilityRole="link" accessibilityLabel={APP_NAME}><Brand /></Pressable>
        <Row gap={12}>
          <LanguageToggle />
          <Pressable onPress={() => router.navigate('/more')} accessibilityRole="button" accessibilityLabel={t.header.account(user.full_name)} hitSlop={6}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.good, alignItems: 'center', justifyContent: 'center' }}>
              <T size="xs" weight="extrabold" color="primaryForeground">{initials(user.full_name)}</T>
            </View>
          </Pressable>
        </Row>
      </Row>
      <DemoBanner />
    </View>
  )
}
