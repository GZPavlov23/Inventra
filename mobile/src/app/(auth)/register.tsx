import { router } from 'expo-router'
import { useState } from 'react'

import { AuthCard } from '@/components/auth/auth-card'
import { CheckEmailCard } from '@/components/auth/check-email-card'
import { PasswordInput } from '@/components/auth/password-input'
import { PasswordStrengthMeter } from '@/components/auth/password-strength-meter'
import { Button } from '@/components/ui/button'
import { FormField, Input } from '@/components/ui/field'
import { Alert } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { type ApiError, toApiError } from '@/lib/api'
import { authApi, type RegisterData } from '@/lib/auth-api'

const EMPTY_FORM: RegisterData = { full_name: '', store_name: '', email: '', password: '' }

export default function RegisterPage() {
  const t = useT()
  const [form, setForm] = useState<RegisterData>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const update = (field: keyof RegisterData) => (value: string) => setForm((current) => ({ ...current, [field]: value }))

  async function submit() {
    setSubmitting(true)
    setError(null)
    try {
      await authApi.register({ ...form, email: form.email.trim() })
      setSentTo(form.email.trim())
    } catch (caught) {
      setError(toApiError(caught))
    } finally {
      setSubmitting(false)
    }
  }

  if (sentTo) return <CheckEmailCard text={t.auth.registerSent(sentTo)} />

  const fields = error?.fieldErrors ?? {}
  return (
    <AuthCard title={t.auth.registerTitle} subtitle={t.auth.registerSubtitle} shakeKey={error}>
      {error && Object.keys(fields).length === 0 && <Alert destructive>{error.message}</Alert>}
      <FormField label={t.auth.yourName} error={fields.full_name}>
        <Input autoComplete="name" maxLength={120} accessibilityLabel={t.auth.yourName} value={form.full_name} onChangeText={update('full_name')} />
      </FormField>
      <FormField label={t.auth.storeName} error={fields.store_name}>
        <Input autoComplete="organization" maxLength={120} accessibilityLabel={t.auth.storeName} value={form.store_name} onChangeText={update('store_name')} />
      </FormField>
      <FormField label={t.auth.email} error={fields.email}>
        <Input keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email"
          accessibilityLabel={t.auth.email} placeholder={t.auth.emailPlaceholder} value={form.email} onChangeText={update('email')} />
      </FormField>
      <FormField label={t.auth.password} error={fields.password} hint={t.auth.passwordHint}>
        <PasswordInput autoComplete="new-password" accessibilityLabel={t.auth.password} value={form.password} onChangeText={update('password')} />
        <PasswordStrengthMeter password={form.password} email={form.email} />
      </FormField>
      <Button style={{ marginTop: 4 }} loading={submitting} onPress={() => void submit()}>{t.auth.createAccount}</Button>
      <T align="center" color="mutedForeground" style={{ marginTop: 8 }}>
        {t.auth.haveAccount}{' '}
        <T weight="medium" accessibilityRole="link" onPress={() => router.replace('/login')}>{t.auth.logIn}</T>
      </T>
    </AuthCard>
  )
}
