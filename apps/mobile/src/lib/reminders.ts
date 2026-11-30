import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

import type { MobileTexts } from '@/i18n/mobile-texts'
import { addDays, daysUntil, formatQuantity, today } from '@/lib/format'
import { type Batch, inventoryApi } from '@/lib/inventory-api'
import { getItem, setItem } from '@/lib/storage'

// Expiry reminders: one notification a day, at the chosen hour, about what expires that day or
// soon after. They are scheduled on the phone itself and worked out again each time the app opens,
// so they follow sales, deliveries and write-offs. Nothing goes through a server of anyone's.

export type ReminderSettings = { enabled: boolean; hour: number; daysBefore: number }
export type NextReminder = { day: string; title: string } | null

export const REMINDERS_AVAILABLE = true

const SETTINGS = 'inventra-reminders'
// The day a reminder was shown late, so opening the app twice doesn't repeat it.
const SHOWN = 'inventra-reminder-shown'
const PREFIX = 'expiry-'
const CHANNEL = 'expiry'
const HORIZON_DAYS = 8

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

export function reminderSettings(): ReminderSettings {
  const standard = { enabled: false, hour: 8, daysBefore: 1 }
  try {
    return { ...standard, ...(JSON.parse(getItem(SETTINGS) ?? '{}') as Partial<ReminderSettings>) }
  } catch {
    return standard
  }
}
export const saveReminderSettings = (settings: ReminderSettings) => setItem(SETTINGS, JSON.stringify(settings))

export async function askPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync()
  if (current.granted) return true
  return current.canAskAgain && (await Notifications.requestPermissionsAsync()).granted
}

async function makeChannel(name: string) {
  if (Platform.OS !== 'android') return
  await Notifications.setNotificationChannelAsync(CHANNEL, { name, importance: Notifications.AndroidImportance.HIGH })
}

// A newer call makes an older one, still waiting for the server, stop before it schedules anything.
let latest = 0

async function cancelAll() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync()
  await Promise.all(scheduled
    .filter(({ identifier }) => identifier.startsWith(PREFIX))
    .map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier)))
}

export async function stopReminders() {
  latest++
  await cancelAll()
}

type Due = { batch: Batch; inDays: number }

function words(due: Due[], texts: MobileTexts): { title: string; body: string } {
  const sorted = [...due].sort((a, b) => a.inDays - b.inDays)
  const first = sorted[0].inDays
  const together = sorted.every(({ inDays }) => inDays === first)
  const list = sorted.slice(0, 4).map(({ batch, inDays }) =>
    `${batch.product.name} (${formatQuantity(batch.remaining_quantity, batch.product.unit)}${together ? '' : `, ${texts.reminders.when(inDays)}`})`)
  return {
    title: texts.reminders.expires(sorted.length === 1 ? sorted[0].batch.product.name : null, sorted.length, together ? texts.reminders.when(first) : texts.reminders.soon),
    body: texts.reminders.body(list.join(', '), sorted.length - list.length),
  }
}

async function expiring(): Promise<Batch[]> {
  const page = await inventoryApi.list({ search: '', status: 'expiring', limit: 200, offset: 0 })
  return page.items.filter((batch) => batch.expiry_date && Number(batch.remaining_quantity) > 0)
}

// Replaces the scheduled reminders with fresh ones. Quietly does nothing while they are off.
export async function scheduleReminders(texts: MobileTexts): Promise<NextReminder> {
  const run = ++latest
  const { enabled, hour, daysBefore } = reminderSettings()
  if (!enabled || !(await Notifications.getPermissionsAsync()).granted) {
    if (run === latest) await cancelAll()
    return null
  }
  const batches = await expiring()
  if (run !== latest) return null
  await makeChannel(texts.reminders.title)
  await cancelAll()

  const byDay = new Map<string, Due[]>()
  for (const batch of batches) {
    const left = daysUntil(batch.expiry_date ?? today())
    for (const before of new Set([daysBefore, 0])) {
      const offset = left - before
      if (offset < 0 || offset > HORIZON_DAYS) continue
      const day = addDays(today(), offset)
      byDay.set(day, [...(byDay.get(day) ?? []), { batch, inDays: before }])
    }
  }

  let next: NextReminder = null
  for (const day of [...byDay.keys()].sort()) {
    if (run !== latest) return null
    const content = words(byDay.get(day) ?? [], texts)
    const [year, month, date] = day.split('-').map(Number)
    let at = new Date(year, month - 1, date, hour)
    if (at.getTime() <= Date.now()) {
      // Today's hour has passed: say it now, but only once.
      if (getItem(SHOWN) === day) continue
      setItem(SHOWN, day)
      at = new Date(Date.now() + 3_000)
    }
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}${day}`,
      content: { ...content, data: { expiring: true } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    })
    next ??= { day, title: content.title }
  }
  return next
}

// What today's reminder would say, right away.
export async function testReminder(texts: MobileTexts): Promise<boolean> {
  if (!(await askPermission())) return false
  await makeChannel(texts.reminders.title)
  const due = (await expiring()).map((batch) => ({ batch, inDays: Math.max(0, daysUntil(batch.expiry_date ?? today())) }))
  await Notifications.scheduleNotificationAsync({
    content: { ...(due.length > 0 ? words(due, texts) : { title: texts.reminders.nothing, body: texts.reminders.nothingBody }), data: { expiring: true } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: CHANNEL },
  })
  return true
}

// Calls back when one of the reminders is tapped, also if that is what opened the app.
export function onReminderTap(open: () => void): () => void {
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (response?.notification.request.content.data?.expiring !== true) return
    Notifications.clearLastNotificationResponse()
    open()
  }
  handle(Notifications.getLastNotificationResponse())
  const subscription = Notifications.addNotificationResponseReceivedListener(handle)
  return () => subscription.remove()
}
