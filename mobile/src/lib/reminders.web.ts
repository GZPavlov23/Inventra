// A browser can't schedule notifications, so the app's browser preview has no reminders.

import type { MobileTexts } from '@/i18n/mobile-texts'

export type ReminderSettings = { enabled: boolean; hour: number; daysBefore: number }
export type NextReminder = { day: string; title: string } | null

export const REMINDERS_AVAILABLE = false
export const reminderSettings = (): ReminderSettings => ({ enabled: false, hour: 8, daysBefore: 1 })
export const saveReminderSettings = (_: ReminderSettings) => undefined
export const askPermission = async () => false
export const stopReminders = async () => undefined
export const scheduleReminders = async (_: MobileTexts): Promise<NextReminder> => null
export const testReminder = async (_: MobileTexts) => false
export const onReminderTap = (_: () => void) => () => undefined
