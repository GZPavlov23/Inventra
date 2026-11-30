import { useEffect, useState } from 'react'
import { Linking } from 'react-native'

import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/field'
import { Card, Col, Row } from '@/components/ui/layout'
import { Tabs } from '@/components/ui/menu'
import { Alert } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { Toggle } from '@/components/ui/toggle'
import { toast } from '@/components/ui/toast'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { toApiError } from '@/lib/api'
import { formatDay } from '@/lib/format'
import {
  askPermission, type NextReminder, REMINDERS_AVAILABLE, type ReminderSettings as Settings, reminderSettings, saveReminderSettings,
  scheduleReminders, testReminder,
} from '@/lib/reminders'

const HOURS = ['7', '8', '9', '12']
const BEFORE = ['0', '1', '2', '3']

// On or off, at what hour, how long before, and the next one that will come.
export function ReminderSettings() {
  const texts = useMobileTexts()
  const [settings, setSettings] = useState(reminderSettings)
  const [next, setNext] = useState<NextReminder>(null)
  const [blocked, setBlocked] = useState(false)
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    void scheduleReminders(texts).then(setNext).catch(() => undefined)
  }, [texts, settings])

  const change = async (wanted: Settings) => {
    if (wanted.enabled && !settings.enabled) {
      const allowed = await askPermission()
      setBlocked(!allowed)
      if (!allowed) return
    }
    saveReminderSettings(wanted)
    setSettings(wanted)
  }
  const test = async () => {
    setTesting(true)
    try {
      setBlocked(!(await testReminder(texts)))
    } catch (error) {
      toast.error(toApiError(error).message)
    }
    setTesting(false)
  }

  if (!REMINDERS_AVAILABLE) return null
  return (
    <Card title={texts.reminders.title} description={texts.reminders.text}>
      <Col gap={14}>
        <Row between>
          <T size="base" weight="medium">{texts.reminders.on}</T>
          <Toggle value={settings.enabled} onChange={(enabled) => void change({ ...settings, enabled })} label={texts.reminders.title} />
        </Row>
        {blocked && (
          <Alert destructive action={<Button size="sm" variant="secondary" onPress={() => void Linking.openSettings()}>{texts.scan.openSettings}</Button>}>
            {texts.reminders.blocked}
          </Alert>
        )}
        {settings.enabled && (
          <>
            <FormField label={texts.reminders.time}>
              <Tabs value={String(settings.hour)} onChange={(hour) => void change({ ...settings, hour: Number(hour) })}
                options={HOURS.map((value) => ({ value, label: `${value}:00` }))} />
            </FormField>
            <FormField label={texts.reminders.before} hint={texts.reminders.alsoOnTheDay}>
              <Tabs value={String(settings.daysBefore)} onChange={(daysBefore) => void change({ ...settings, daysBefore: Number(daysBefore) })}
                options={BEFORE.map((value) => ({ value, label: texts.reminders.daysBefore(Number(value)) }))} />
            </FormField>
            <T color="mutedForeground">{next ? texts.reminders.next(formatDay(next.day), settings.hour, next.title) : texts.reminders.noneYet}</T>
            <Button variant="secondary" loading={testing} onPress={() => void test()}>{texts.reminders.test}</Button>
          </>
        )}
      </Col>
    </Card>
  )
}
