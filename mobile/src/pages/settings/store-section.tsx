import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'

import { useAuth, useCurrentUser } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { FormField, Input } from '@/components/ui/field'
import { Card, Col, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { teamApi } from '@/lib/team-api'

export function StoreSection({ editable }: { editable: boolean }) {
  const { store } = useCurrentUser()
  const { refresh } = useAuth()
  const t = useT()
  const [name, setName] = useState(store.name)

  const rename = useMutation({
    mutationFn: () => teamApi.renameStore(name),
    onSuccess: async (saved) => {
      // The person's menu shows the name too, and it comes from who is logged in.
      await refresh()
      setName(saved.name)
      toast.success(t.settings.renamed)
    },
  })
  const error = rename.error ? toApiError(rename.error) : null

  return (
    <Card title={t.settings.store} description={t.settings.currency(store.currency)}>
      {editable ? (
        <Col gap={14}>
          <FormField label={t.settings.name} required error={error?.fieldErrors.name ?? error?.message}>
            <Input maxLength={120} invalid={Boolean(error)} accessibilityLabel={t.settings.name} value={name} onChangeText={(text) => {
              setName(text)
              if (rename.isError) rename.reset()
            }} />
          </FormField>
          <Row>
            <Button variant="outline" loading={rename.isPending} disabled={name.trim() === '' || name.trim() === store.name} onPress={() => rename.mutate()}>
              {t.settings.saveName}
            </Button>
          </Row>
        </Col>
      ) : <T>{store.name}</T>}
    </Card>
  )
}
