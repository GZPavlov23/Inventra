import { router } from 'expo-router'
import { useEffect } from 'react'
import { AppState } from 'react-native'

import { useMobileTexts } from '@/i18n/mobile-texts'
import { isDemo } from '@/lib/api'
import { onReminderTap, scheduleReminders, stopReminders } from '@/lib/reminders'

// Keeps the expiry reminders in step with the stock while someone is logged in. Logging out stops
// them: they are about a store this phone no longer belongs to.
export function Reminders() {
  const texts = useMobileTexts()
  useEffect(() => {
    if (isDemo()) return
    const sync = () => void scheduleReminders(texts).catch(() => undefined)
    sync()
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && sync())
    return () => subscription.remove()
  }, [texts])

  useEffect(() => () => void stopReminders().catch(() => undefined), [])
  useEffect(() => onReminderTap(() => router.push('/inventory?status=expiring')), [])
  return null
}
