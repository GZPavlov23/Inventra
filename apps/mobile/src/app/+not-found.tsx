import { router } from 'expo-router'
import { ArrowLeft } from 'lucide-react-native'
import { View } from 'react-native'

import { Button } from '@/components/ui/button'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'

export default function NotFoundPage() {
  const t = useT()
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
      <T weight="medium">404</T>
      <T size="2xl" weight="semibold" font="heading" align="center">{t.pages.notFoundTitle}</T>
      <T size="base" color="mutedForeground" align="center">{t.pages.notFoundText}</T>
      <Button variant="outline" icon={ArrowLeft} onPress={() => router.replace('/')}>{t.pages.backToDashboard}</Button>
    </View>
  )
}
