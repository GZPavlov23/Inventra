import { View } from 'react-native'

import { Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { estimatePasswordStrength } from '@/lib/password-strength'
import type { ColorName } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

const SEGMENTS: ColorName[] = ['muted', 'destructive', 'signal', 'good', 'good']
const LABELS: ColorName[] = ['mutedForeground', 'destructive', 'warningForeground', 'good', 'good']

// Four bars that fill up as the password gets stronger, plus a one-word label.
export function PasswordStrengthMeter({ password, email }: { password: string; email?: string }) {
  const t = useT()
  const colors = useColors()
  if (!password) return null
  const { score } = estimatePasswordStrength(password, email)

  return (
    <Row gap={12}>
      <Row gap={4} style={{ flex: 1 }}>
        {[1, 2, 3, 4].map((segment) => (
          <View key={segment} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: colors[segment <= score ? SEGMENTS[score] : 'muted'] }} />
        ))}
      </Row>
      <T size="xs" weight="medium" align="right" color={LABELS[score]} style={{ minWidth: 64 }}
        accessibilityLabel={`${t.auth.strengthLabel}${t.auth.strength[score]}`} accessibilityLiveRegion="polite">
        {t.auth.strength[score]}
      </T>
    </Row>
  )
}
