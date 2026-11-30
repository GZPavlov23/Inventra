import { router } from 'expo-router'
import { useState } from 'react'

import { AuthCard } from '@/components/auth/auth-card'
import { CheckEmailCard } from '@/components/auth/check-email-card'
import { Button } from '@/components/ui/button'
import { FormField, Input } from '@/components/ui/field'
import { Alert } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { type ApiError, toApiError } from '@/lib/api'
import { authApi } from '@/lib/auth-api'

// The link in the email opens the website, where the new password is chosen.
export default function ForgotPasswordPage() {
  const t = useT()
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function submit() {
    setSubmitting(true)
    setError(null)
    try {
      await authApi.forgotPassword(email.trim())
      setSentTo(email.trim())
    } catch (caught) {
      setError(toApiError(caught))
    } finally {
      setSubmitting(false)
    }
  }

  if (sentTo) return <CheckEmailCard text={t.auth.forgotSent(sentTo)} />

  return (
    <AuthCard title={t.auth.forgotTitle} subtitle={t.auth.forgotSubtitle} shakeKey={error}>
      {error && <Alert destructive>{error.message}</Alert>}
      <FormField label={t.auth.email}>
        <Input keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" accessibilityLabel={t.auth.email}
          placeholder={t.auth.emailPlaceholder} value={email} onChangeText={setEmail} returnKeyType="send" onSubmitEditing={() => void submit()} />
      </FormField>
      <Button loading={submitting} onPress={() => void submit()}>{t.auth.sendResetLink}</Button>
      <T align="center" color="mutedForeground" style={{ marginTop: 8 }}>
        {t.auth.remembered}{' '}
        <T weight="medium" accessibilityRole="link" onPress={() => router.replace('/login')}>{t.auth.backToLogIn}</T>
      </T>
    </AuthCard>
  )
}
