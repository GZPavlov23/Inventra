import { Eye, EyeOff } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { Input, type InputProps } from '@/components/ui/field'
import { useT } from '@/i18n/language-context'
import { useColors } from '@/theme/theme-provider'

// A password field with a button to show or hide what was typed.
export function PasswordInput(props: InputProps) {
  const t = useT()
  const colors = useColors()
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <View>
      <Input maxLength={128} {...props} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} paddingRight={44} />
      <Pressable onPress={() => setVisible(!visible)} accessibilityRole="button"
        accessibilityLabel={visible ? t.auth.hidePassword : t.auth.showPassword}
        style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={17} color={colors.mutedForeground} />
      </Pressable>
    </View>
  )
}
