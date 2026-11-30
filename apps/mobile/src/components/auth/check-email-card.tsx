import { router } from 'expo-router'
import { MailCheck } from 'lucide-react-native'
import { View } from 'react-native'

import { AuthCard } from '@/components/auth/auth-card'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n/language-context'
import { alpha, RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

// Shown after any action that sends an email (registration, forgotten password).
export function CheckEmailCard({ text }: { text: string }) {
  const t = useT()
  const colors = useColors()
  return (
    <AuthCard title={t.auth.checkEmail} subtitle={text} icon={
      <View style={{
        width: 40, height: 40, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center',
        backgroundColor: alpha(colors.primary, 0.1),
      }}>
        <MailCheck size={20} color={colors.primary} />
      </View>
    }>
      <Button variant="outline" onPress={() => router.replace('/login')}>{t.auth.backToLogIn}</Button>
    </AuthCard>
  )
}
