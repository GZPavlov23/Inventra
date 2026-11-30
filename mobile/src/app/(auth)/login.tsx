import { Link, router } from 'expo-router'
import { ChevronDown, ChevronUp } from 'lucide-react-native'
import { useState } from 'react'

import { useAuth } from '@/auth/use-auth'
import { AuthCard } from '@/components/auth/auth-card'
import { PasswordInput } from '@/components/auth/password-input'
import { ServerSettings } from '@/components/server-settings'
import { Button } from '@/components/ui/button'
import { FormField, Input } from '@/components/ui/field'
import { Col, Divider, Row } from '@/components/ui/layout'
import { Alert } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { DEMO_ACCOUNT } from '@/config/demo'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { type ApiError, setDemo, toApiError } from '@/lib/api'
import { serverAddress } from '@/lib/api-origin'
import { authApi } from '@/lib/auth-api'

export default function LoginPage() {
  const t = useT()
  const texts = useMobileTexts()
  const { login, refresh } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [serverOpen, setServerOpen] = useState(false)

  async function submit() {
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      // On success the auth state changes and the layout redirects into the platform.
      await login(email.trim(), password)
    } catch (caught) {
      const problem = toApiError(caught)
      setError(problem)
      setSubmitting(false)
      // The address is the usual culprit, so show where the app is looking.
      if (problem.code === 'network_error') setServerOpen(true)
    }
  }

  // Invented data kept in the app: there is always someone "logged in" there.
  const enterDemo = () => {
    setDemo(true)
    void refresh()
  }

  async function resendLink() {
    try {
      await authApi.resendVerification(email.trim())
      setNotice(t.auth.newLinkSent)
      setError(null)
    } catch (caught) {
      setError(toApiError(caught))
    }
  }

  const unreachable = error?.code === 'network_error'
  return (
    <AuthCard title={t.auth.loginTitle} subtitle={t.auth.loginSubtitle} shakeKey={error}>
      {error && (
        <Alert destructive action={unreachable ? (
          <Button size="sm" variant="secondary" onPress={enterDemo}>{texts.demo.continue}</Button>
        ) : error.code === 'email_not_verified' && (
          <Button variant="link" onPress={() => void resendLink()}>{t.auth.resendConfirmation}</Button>
        )}>
          {unreachable ? `${texts.server.downTitle}. ${texts.server.downText}` : error.message}
        </Alert>
      )}
      {notice && <Alert>{notice}</Alert>}

      <FormField label={t.auth.email}>
        <Input keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username"
          accessibilityLabel={t.auth.email} placeholder={t.auth.emailPlaceholder} value={email} onChangeText={setEmail} />
      </FormField>
      <Col gap={8}>
        <Row between>
          <T weight="medium">{t.auth.password}</T>
          <Link href="/forgot-password"><T>{t.auth.forgotLink}</T></Link>
        </Row>
        <PasswordInput autoComplete="current-password" textContentType="password" accessibilityLabel={t.auth.password}
          value={password} onChangeText={setPassword} returnKeyType="go" onSubmitEditing={() => void submit()} />
      </Col>

      <Button style={{ marginTop: 4 }} loading={submitting} onPress={() => void submit()}>{t.auth.logIn}</Button>

      {__DEV__ && (
        <Button variant="outline" size="sm" onPress={() => {
          setEmail(DEMO_ACCOUNT.email)
          setPassword(DEMO_ACCOUNT.password)
        }}>
          {t.auth.fillDemo}
        </Button>
      )}

      <T align="center" color="mutedForeground" style={{ marginTop: 8 }}>
        {t.auth.newHere}{' '}
        <T weight="medium" accessibilityRole="link" onPress={() => router.push('/register')}>{t.auth.createAccountLink}</T>
      </T>

      <Divider />
      <Button variant="ghost" size="sm" iconRight={serverOpen ? ChevronUp : ChevronDown} color="mutedForeground" onPress={() => setServerOpen(!serverOpen)}>
        {`${texts.server.title}: ${serverAddress().replace(/^https?:\/\//, '')}`}
      </Button>
      {serverOpen && <ServerSettings onSaved={() => setError(null)} />}
      {!unreachable && <Button variant="secondary" onPress={enterDemo}>{texts.demo.try}</Button>}
    </AuthCard>
  )
}
