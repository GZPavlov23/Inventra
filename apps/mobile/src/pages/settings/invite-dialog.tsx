import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { FormField, Input } from '@/components/ui/field'
import { Select } from '@/components/ui/menu'
import { Alert } from '@/components/ui/small'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { type InvitationInput, teamApi } from '@/lib/team-api'

const ROLES: InvitationInput['role'][] = ['staff', 'manager']

export function InviteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.settings.invite} description={t.settings.inviteText}>
      <InviteForm onClose={() => onOpenChange(false)} />
    </Dialog>
  )
}

function InviteForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const t = useT()
  const [form, setForm] = useState<InvitationInput>({ email: '', full_name: '', role: 'staff' })

  const invite = useMutation({
    mutationFn: () => teamApi.invite({ ...form, email: form.email.trim() }),
    onSuccess: (member) => {
      void queryClient.invalidateQueries({ queryKey: ['team'] })
      toast.success(t.settings.invitationSent(member.email))
      onClose()
    },
  })
  const update = <Field extends keyof InvitationInput>(field: Field, value: InvitationInput[Field]) => {
    setForm((current) => ({ ...current, [field]: value }))
    if (invite.isError) invite.reset()
  }

  const error = invite.error ? toApiError(invite.error) : null
  // A taken address belongs to the email field; anything else is shown above the form.
  const fieldErrors: Record<string, string> = error?.code === 'conflict' ? { email: error.message } : (error?.fieldErrors ?? {})

  return (
    <>
      {error && Object.keys(fieldErrors).length === 0 && <Alert destructive>{error.message}</Alert>}
      <FormField label={t.settings.name} required error={fieldErrors.full_name}>
        <Input maxLength={120} invalid={Boolean(fieldErrors.full_name)} accessibilityLabel={t.settings.name}
          value={form.full_name} onChangeText={(text) => update('full_name', text)} />
      </FormField>
      <FormField label={t.settings.email} required error={fieldErrors.email}>
        <Input keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={254} invalid={Boolean(fieldErrors.email)}
          accessibilityLabel={t.settings.email} value={form.email} onChangeText={(text) => update('email', text)} />
      </FormField>
      <FormField label={t.settings.role} required hint={t.settings.roleMeanings[form.role]}>
        <Select value={form.role} label={t.settings.role} onChange={(role) => update('role', role)}
          options={ROLES.map((value) => ({ value, label: t.roles[value] }))} />
      </FormField>
      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button loading={invite.isPending} disabled={!form.full_name.trim() || !form.email.trim()} onPress={() => invite.mutate()}>
          {t.settings.sendInvitation}
        </Button>
      </DialogFooter>
    </>
  )
}
