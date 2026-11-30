import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, UserMinus, UserPlus, UserRoundCheck } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { useAuth, useCurrentUser } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { Card, Col, Divided, Row } from '@/components/ui/layout'
import { RowMenu, Select } from '@/components/ui/menu'
import { ErrorAlert, Skeleton } from '@/components/ui/small'
import { B, T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import type { UserRole } from '@/lib/auth-api'
import { type MemberStatus, teamApi, type TeamMember } from '@/lib/team-api'
import { InviteDialog } from '@/pages/settings/invite-dialog'
import { alpha } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

const ROLES: UserRole[] = ['owner', 'manager', 'staff']

export function TeamSection() {
  const me = useCurrentUser()
  const { refresh } = useAuth()
  const t = useT()
  const queryClient = useQueryClient()
  const [inviteOpen, setInviteOpen] = useState(false)
  const members = useQuery({ queryKey: ['team'], queryFn: teamApi.members })

  const update = useMutation({
    mutationFn: ({ member, change }: { member: TeamMember; change: { role?: UserRole; active?: boolean } }) =>
      teamApi.update(member.id, change),
    onSuccess: (saved, { change }) => {
      void queryClient.invalidateQueries({ queryKey: ['team'] })
      if (change.role) toast.success(t.settings.nowRole(saved.full_name, t.settings.rolesLower[saved.role]))
      else if (change.active === false) toast.success(t.settings.cantLogIn(saved.full_name))
      else toast.success(t.settings.canLogIn(saved.full_name))
      // My own role may have changed what I'm allowed to see.
      if (saved.id === me.id) void refresh()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const resend = useMutation({
    mutationFn: (member: TeamMember) => teamApi.resend(member.id),
    onSuccess: (saved) => toast.success(t.settings.resent(saved.email)),
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <Card title={t.settings.people} description={t.settings.peopleText}
      action={<Button icon={UserPlus} onPress={() => setInviteOpen(true)}>{t.settings.invite}</Button>}>
      {members.isError ? <ErrorAlert error={members.error} onRetry={() => void members.refetch()} /> : !members.data ? (
        <Col gap={8}>
          <Skeleton height={36} />
          <Skeleton height={36} />
        </Col>
      ) : (
        <Divided label={t.settings.peopleCaption}>
          {members.data.map((member) => (
            <MemberRow key={member.id} member={member} isMe={member.id === me.id}
              onChange={(change) => update.mutate({ member, change })} onResend={() => resend.mutate(member)} />
          ))}
        </Divided>
      )}
      <T size="xs" color="mutedForeground" style={{ marginTop: 12 }}>{t.settings.deactivatedNote}</T>
      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} />
    </Card>
  )
}

function MemberRow({ member, isMe, onChange, onResend }: {
  member: TeamMember
  isMe: boolean
  onChange: (change: { role?: UserRole; active?: boolean }) => void
  onResend: () => void
}) {
  const t = useT()
  return (
    <Col gap={10} style={{ paddingVertical: 12 }}>
      <Row gap={8} align="flex-start">
        <Col style={{ flex: 1, minWidth: 0 }}>
          <T weight="medium">{member.full_name}{isMe && <B weight="normal" color="mutedForeground"> {t.settings.you}</B>}</T>
          <T size="xs" color="mutedForeground">{member.email}</T>
        </Col>
        <StatusTag status={member.status} />
      </Row>
      {/* Your own role is changed by another owner: it saves you from locking yourself out of
          this page by mistake. */}
      {isMe ? <T>{t.roles[member.role]}</T> : (
        <Row gap={6}>
          <View style={{ flex: 1 }}>
            <Select value={member.role} label={t.settings.roleOf(member.full_name)} onChange={(role) => onChange({ role })}
              options={ROLES.map((value) => ({ value, label: t.roles[value] }))} />
          </View>
          <RowMenu label={t.inventory.actionsFor(member.full_name)} actions={[
            ...(member.status === 'invited' ? [{ icon: Mail, label: t.settings.sendAgain, onPress: onResend }] : []),
            member.status === 'deactivated'
              ? { icon: UserRoundCheck, label: t.settings.giveBack, onPress: () => onChange({ active: true }) }
              : { icon: UserMinus, label: t.settings.deactivate, onPress: () => onChange({ active: false }) },
          ]} />
        </Row>
      )}
    </Col>
  )
}

function StatusTag({ status }: { status: MemberStatus }) {
  const t = useT()
  const colors = useColors()
  const [background, color] = ({
    active: [alpha(colors.good, 0.1), 'good'],
    invited: [colors.warning, 'warningForeground'],
    deactivated: [colors.muted, 'mutedForeground'],
  } as const)[status]
  return (
    <View style={{ backgroundColor: background, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 2 }}>
      <T size="tiny" weight="semibold" color={color} style={{ textTransform: 'uppercase', letterSpacing: 0.3 }}>{t.settings.statuses[status]}</T>
    </View>
  )
}
