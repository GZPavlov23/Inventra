import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { FormField, Input } from '@/components/ui/field'
import { Col, Row } from '@/components/ui/layout'
import { Alert } from '@/components/ui/small'
import { toast } from '@/components/ui/toast'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { checkServer } from '@/lib/api'
import { clean, saveServerAddress, serverAddress, suggestedServer } from '@/lib/api-origin'

// Where the API is, with a check. A different server has its own accounts, so `beforeSave` logs
// out of the old one first.
export function ServerSettings({ beforeSave, onSaved }: { beforeSave?: () => Promise<void>; onSaved?: () => void }) {
  const texts = useMobileTexts()
  const [address, setAddress] = useState(serverAddress)
  const [answer, setAnswer] = useState<'checking' | 'ok' | 'degraded' | 'unreachable' | undefined>()
  const changed = clean(address) !== serverAddress()

  const check = async () => {
    setAnswer('checking')
    setAnswer(await checkServer(clean(address)))
  }
  const save = async () => {
    await beforeSave?.()
    saveServerAddress(address)
    setAddress(serverAddress())
    toast.success(texts.server.saved)
    onSaved?.()
  }

  return (
    <Col gap={12}>
      <FormField label={texts.server.title} hint={texts.server.hint(suggestedServer())}>
        <Input autoCapitalize="none" autoCorrect={false} keyboardType="url" accessibilityLabel={texts.server.title} value={address}
          onChangeText={(text) => {
            setAddress(text)
            setAnswer(undefined)
          }} />
      </FormField>
      {answer && answer !== 'checking' && <Alert destructive={answer !== 'ok'}>{texts.server[answer]}</Alert>}
      <Row gap={8} wrap>
        <Button variant="outline" loading={answer === 'checking'} disabled={clean(address) === ''} onPress={() => void check()}>{texts.server.check}</Button>
        {changed && <Button disabled={clean(address) === ''} onPress={() => void save()}>{texts.server.save}</Button>}
      </Row>
    </Col>
  )
}
