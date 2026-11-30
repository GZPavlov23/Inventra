import { useRef } from 'react'
import { type HostInstance, Pressable, View } from 'react-native'

import { T } from '@/components/ui/text'
import { useLanguage } from '@/i18n/language-context'
import { pillShadow } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

// "БГ | EN": the language in use is lit. A tap switches to the other one, and the new language
// spreads over the screen from here.
export function LanguageToggle() {
  const { language, t, switchLanguage } = useLanguage()
  const colors = useColors()
  const button = useRef<HostInstance>(null)

  const onPress = () =>
    button.current?.measureInWindow((x, y, width, height) => switchLanguage({ x: x + width / 2, y: y + height / 2 }))

  return (
    <Pressable ref={button} onPress={onPress} accessibilityRole="button" accessibilityLabel={t.language.switchTo} hitSlop={4}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 2, height: 36, padding: 4, borderRadius: 999, backgroundColor: colors.secondary }}>
      {(['bg', 'en'] as const).map((code) => (
        <View key={code} style={{
          borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5,
          backgroundColor: code === language ? colors.card : 'transparent', boxShadow: code === language ? pillShadow : undefined,
        }}>
          <T size="xs" weight="extrabold" color={code === language ? 'foreground' : 'mutedForeground'}>{code === 'bg' ? 'БГ' : 'EN'}</T>
        </View>
      ))}
    </Pressable>
  )
}
