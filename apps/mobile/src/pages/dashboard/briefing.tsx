import { useQuery } from '@tanstack/react-query'
import { type Href, router } from 'expo-router'
import { ArrowRight, Phone } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { roundUp, type ToBuy } from '@/components/buy/buy-sheet'
import { CaughtUpDrawing } from '@/components/drawings'
import { Button } from '@/components/ui/button'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { ErrorAlert, Skeleton } from '@/components/ui/small'
import { B, T } from '@/components/ui/text'
import type { Messages } from '@/i18n/en'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { sentence } from '@/i18n/sentence'
import { daysUntil, formatDay, formatDayOfWeek, formatExpected, formatMoney, today } from '@/lib/format'
import { call, openBatchesOf } from '@/lib/links'
import { type BriefingNote, reportsApi } from '@/lib/reports-api'
import { alpha, type Colors } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

// Read in passing, so a few at first; the rest are one tap away.
const SHOWN_AT_FIRST = 3
// Someone else may sell or receive goods while the dashboard stays open on the counter.
const REFRESH_EVERY_MS = 60_000

// "today", "tomorrow", "on Friday" within a week, a date further away, in the chosen language.
function when(day: string, t: Messages): string {
  const days = daysUntil(day)
  if (days === 0) return t.briefing.today
  if (days === 1) return t.briefing.tomorrow
  if (days > 1 && days < 7) return t.briefing.onWeekday(formatDayOfWeek(day))
  return t.briefing.onDate(formatDay(day))
}

// Colour says what kind of thing it is: tomato is a loss that already happened or a promise
// broken, mustard is a loss coming, green is good news.
const tones = (colors: Colors) => ({
  loss: { background: alpha(colors.destructive, 0.12), text: 'destructive' },
  soon: { background: colors.warning, text: 'warningForeground' },
  good: { background: alpha(colors.good, 0.12), text: 'good' },
}) as const

// The round badge in front of a note: the first letters of what it is about, like a contact.
function badgeLetters(note: BriefingNote): string {
  const name = note.product?.name ?? note.supplier?.name
  if (!name) return '!'
  const words = name.split(/\s+/).filter((word) => /^\p{L}/u.test(word))
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase() || '!'
}

type Written = {
  tag: string
  tone: 'loss' | 'soon' | 'good'
  text: ReactNode
  amount: string
  // What the amount is, in two or three words.
  meaning: string
  action: ReactNode
}

// Each kind of fact, said in words. The server only sends facts.
function write(note: BriefingNote, money: (amount: string) => string, t: Messages, buy: ReactNode): Written {
  const product = note.product && <B weight="medium">{note.product.name}</B>
  const quantity = (value: string) => (note.product ? formatExpected(value, note.product.unit) : value)
  const action = (label: string, onPress: () => void) => (
    <Button size="sm" variant="secondary" iconRight={ArrowRight} onPress={onPress}>{label}</Button>
  )
  const go = (to: Href, label: string) => action(label, () => router.push(to))

  switch (note.kind) {
    case 'expired':
      return {
        tag: t.briefing.tags.expired,
        tone: 'loss',
        text: t.briefing.expired(note.batches ?? 0),
        amount: money(note.at_stake),
        meaning: t.briefing.meanings.toWriteOff,
        action: go('/inventory?status=expired', t.briefing.actions.writeOff),
      }
    case 'late_delivery': {
      const late = -daysUntil(note.day ?? today())
      const phone = note.supplier?.phone
      return {
        tag: t.briefing.tags.late,
        tone: 'loss',
        text: sentence(t.briefing.late(<B weight="medium">{note.supplier?.name}</B>, late, note.deliveries, note.delivery_id)),
        amount: money(note.at_stake),
        meaning: t.briefing.meanings.ordered,
        action: phone
          ? <Button size="sm" variant="solidDestructive" icon={Phone} onPress={() => call(phone)}>{t.briefing.actions.call(phone)}</Button>
          : go('/deliveries', t.briefing.actions.open),
      }
    }
    case 'runs_out':
      return {
        tag: t.briefing.tags.runsOut,
        tone: 'soon',
        text: sentence(t.briefing.runsOut(
          product, when(note.day ?? today(), t), note.delivery_day ? when(note.delivery_day, t) : null,
        )),
        amount: `~${money(note.at_stake)}`,
        meaning: t.briefing.meanings.missedSales,
        action: buy ?? go('/orders', t.briefing.actions.order),
      }
    case 'expires_unsold':
      return {
        tag: t.briefing.tags.willExpire,
        tone: 'soon',
        text: sentence(t.briefing.expiresUnsold(quantity(note.quantity ?? '0'), product, when(note.day ?? today(), t))),
        amount: money(note.at_stake),
        meaning: t.briefing.meanings.atPurchasePrice,
        action: action(t.briefing.actions.seeBatches, () => openBatchesOf(note.product?.name ?? '')),
      }
    case 'above_forecast': {
      const sold = Number(note.quantity)
      const expected = Number(note.expected)
      const more = expected > 0 ? Math.round(((sold - expected) / expected) * 100) : 0
      return {
        tag: t.briefing.tags.sellingFast,
        tone: 'good',
        text: sentence(t.briefing.aboveForecast(product, quantity(note.quantity ?? '0'), more, quantity(note.expected ?? '0'))),
        amount: money(note.at_stake),
        meaning: t.briefing.meanings.moreSales,
        action: go('/forecast', t.briefing.actions.forecast),
      }
    }
  }
}

export function TodaysBriefing({ onBuy }: { onBuy: (item: ToBuy) => void }) {
  const { store } = useCurrentUser()
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const money = (amount: string) => formatMoney(amount, store.currency)
  const [showAll, setShowAll] = useState(false)
  const briefing = useQuery({
    // Stock, sales and deliveries all change it, so it is asked for again on every visit.
    queryKey: ['sales', 'briefing'],
    queryFn: reportsApi.briefing,
    refetchOnMount: 'always',
    refetchInterval: REFRESH_EVERY_MS,
  })

  const notes = briefing.data?.notes ?? []
  const shown = showAll ? notes : notes.slice(0, SHOWN_AT_FIRST)
  const hidden = notes.length - shown.length
  const canShowFewer = showAll && notes.length > SHOWN_AT_FIRST
  // Good news isn't money at risk, so selling fast stays out of this sum.
  const atRisk = notes
    .filter((note) => note.kind !== 'above_forecast')
    .reduce((sum, note) => sum + Number(note.at_stake), 0)

  return (
    <Col gap={12} role="region" aria-label={t.briefing.regionLabel}>
      <View>
        <T accessibilityRole="header" size="2xl" weight="bold" font="heading">{t.briefing.title}</T>
        {notes.length > 0 && <T color="mutedForeground" figures>{t.briefing.atRisk(money(String(atRisk)), notes.length)}</T>}
      </View>

      <Panel>
        {briefing.isError ? (
          <ErrorAlert error={briefing.error} onRetry={() => void briefing.refetch()} style={{ margin: 16 }} />
        ) : !briefing.data ? (
          <Col gap={12} style={{ padding: 20 }}>
            <Skeleton height={40} />
            <Skeleton height={40} />
          </Col>
        ) : notes.length === 0 ? (
          // No notes means every check came back clean, so each of these sentences is true.
          <Col gap={8} style={{ alignItems: 'center', paddingHorizontal: 24, paddingVertical: 36 }}>
            <CaughtUpDrawing />
            <T size="4xl" font="hand" color="good" align="center" style={{ marginTop: 8 }}>{t.briefing.caughtUp}</T>
            <T size="md" align="center">{t.briefing.caughtUpText}</T>
            <T color="mutedForeground" align="center">{t.briefing.checkedAgain}</T>
            <Button variant="link" color="good" style={{ marginTop: 8 }} onPress={() => router.push('/inventory?status=expiring')}>
              {t.briefing.seeExpiring}
            </Button>
          </Col>
        ) : (
          <Divided>
            {shown.map((note, index) => {
              const { tag, tone, text, amount, meaning, action } = write(note, money, t, note.kind === 'runs_out' && note.product
                ? <Button size="sm" onPress={() => note.product && onBuy({ product: note.product, quantity: roundUp(Number(note.quantity), note.product.unit) })}>{texts.buy.button}</Button>
                : null)
              const color = tones(colors)[tone]
              return (
                <Col key={`${note.kind}-${note.product?.id ?? note.delivery_id ?? index}`} gap={10}
                  style={{ paddingHorizontal: 18, paddingVertical: 16 }}>
                  <Row gap={14} align="flex-start">
                    <View style={{
                      width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: color.background,
                    }}>
                      <T weight="extrabold" color={color.text}>{badgeLetters(note)}</T>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T size="md">{text}</T>
                      <T color="mutedForeground" figures style={{ marginTop: 2 }}><B>{tag}</B> · {amount} {meaning}</T>
                    </View>
                  </Row>
                  <Row style={{ justifyContent: 'flex-end' }}>{action}</Row>
                </Col>
              )
            })}
          </Divided>
        )}
      </Panel>

      {(hidden > 0 || canShowFewer) && (
        <Row>
          <Button variant="ghost" size="sm" onPress={() => setShowAll(!showAll)}>
            {showAll ? t.briefing.showFewer : t.briefing.showMore(hidden)}
          </Button>
        </Row>
      )}
    </Col>
  )
}
