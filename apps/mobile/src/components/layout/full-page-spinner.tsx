import { ActivityIndicator, View } from 'react-native'

import { useT } from '@/i18n/language-context'
import { useColors } from '@/theme/theme-provider'

export function FullPageSpinner() {
  const colors = useColors()
  const t = useT()
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={t.common.loading}>
      <ActivityIndicator size="large" color={colors.mutedForeground} />
    </View>
  )
}
