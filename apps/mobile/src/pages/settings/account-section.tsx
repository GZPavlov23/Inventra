import { useMutation } from '@tanstack/react-query'
import { Check } from 'lucide-react-native'
import { useState } from 'react'

import { useCurrentUser } from '@/auth/use-auth'
import { PasswordInput } from '@/components/auth/password-input'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/field'
import { Card, Col, Row } from '@/components/ui/layout'
import { Alert, Badge } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { authApi, type Permission } from '@/lib/auth-api'
import { useColors } from '@/theme/theme-provider'

// In the order a working day meets them.
const PERMISSIONS: Permission[] = ['sell', 'handle_stock', 'manage_catalog', 'plan', 'see_finances', 'manage_team']

export function AccountSection() {
  const user = useCurrentUser()
  const t = useT()
  const colors = useColors()
  return (
    <Card title={t.settings.yourAccount} badge={<Badge>{t.roles[user.role]}</Badge>} description={`${user.full_name} · ${user.email}`}>
      <Col gap={28}>
        <Col gap={8}>
          <T weight="medium">{t.settings.roleCan}</T>
          {PERMISSIONS.filter((permission) => user.permissions.includes(permission)).map((permission) => (
            <Row key={permission} gap={8} align="flex-start">
              <Check size={16} color={colors.good} style={{ marginTop: 2 }} />
              <T style={{ flex: 1 }}>{t.settings.permissions[permission]}</T>
            </Row>
          ))}
        </Col>
        <ChangePasswordForm />
      </Col>
    </Card>
  )
}

function ChangePasswordForm() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [mismatch, setMismatch] = useState(false)
  const t = useT()

  const change = useMutation({
    mutationFn: () => authApi.changePassword(current, next),
    onSuccess: () => {
      toast.success(t.settings.passwordChanged)
      setCurrent('')
      setNext('')
      setRepeat('')
    },
  })
  const submit = () => {
    if (next !== repeat) setMismatch(true)
    else change.mutate()
  }

  const error = change.error ? toApiError(change.error) : null
  const wrong = error?.code === 'wrong_password'
  const typing = (set: (text: string) => void) => (text: string) => {
    set(text)
    setMismatch(false)
    if (change.isError) change.reset()
  }

  return (
    <Col gap={14}>
      <T weight="medium">{t.settings.changePassword}</T>
      {error && !wrong && <Alert destructive>{error.fieldErrors.new_password ?? error.message}</Alert>}
      <FormField label={t.settings.currentPassword} error={wrong ? error?.message : undefined}>
        <PasswordInput autoComplete="current-password" invalid={wrong} accessibilityLabel={t.settings.currentPassword} value={current} onChangeText={typing(setCurrent)} />
      </FormField>
      <FormField label={t.settings.newPassword} hint={t.settings.atLeast8}>
        <PasswordInput autoComplete="new-password" accessibilityLabel={t.settings.newPassword} value={next} onChangeText={typing(setNext)} />
      </FormField>
      <FormField label={t.settings.repeatNew} error={mismatch ? t.settings.notSame : undefined}>
        <PasswordInput autoComplete="new-password" invalid={mismatch} accessibilityLabel={t.settings.repeatNew} value={repeat} onChangeText={typing(setRepeat)} />
      </FormField>
      <Row>
        <Button variant="outline" loading={change.isPending} onPress={submit}>
          {t.settings.changePassword}
        </Button>
      </Row>
    </Col>
  )
}
