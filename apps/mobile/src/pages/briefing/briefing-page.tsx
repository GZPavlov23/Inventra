import { ShoppingBag, Tag } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Animated, PanResponder, Platform, useWindowDimensions, View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { BuySheet, roundUp } from '@/components/buy/buy-sheet'
import { CaughtUpDrawing } from '@/components/drawings'
import { MarkdownSheet } from '@/components/markdown-sheet'
import { Button } from '@/components/ui/button'
import { Col, Pair, Panel, Row } from '@/components/ui/layout'
import { Badge, ErrorAlert, Skeleton } from '@/components/ui/small'
import { PageTitle, T } from '@/components/ui/text'
import { currentLocale } from '@/i18n/language'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { halfDays } from '@/lib/cover'
import { formatExpected, formatLongDay, formatMoney, today } from '@/lib/format'
import { type Card, useDeck } from '@/pages/briefing/use-deck'
import { useColors } from '@/theme/theme-provider'

// How far a card must travel to count as a swipe.
const FAR = 110
const CARD_HEIGHT = 270
const native = Platform.OS !== 'web'

// The day's urgent things as a deck: right (or the button) to deal with one, left to put it off
// until tomorrow. A card only leaves for good once the order or the sale really went through.
export function BriefingPage() {
  const texts = useMobileTexts()
  const colors = useColors()
  const deck = useDeck()
  const { width } = useWindowDimensions()
  const [acting, setActing] = useState<Card | undefined>()
  const position = useRef(new Animated.Value(0)).current
  const top = deck.cards[0] as Card | undefined
  const done = deck.total - deck.cards.length

  useEffect(() => {
    position.setValue(0)
  }, [top?.key, position])

  const back = () => Animated.spring(position, { toValue: 0, friction: 6, useNativeDriver: native }).start()
  const snooze = () => {
    if (!top) return
    Animated.timing(position, { toValue: -width * 1.3, duration: 220, useNativeDriver: native }).start(() => deck.dismiss(top.key))
  }
  const act = () => {
    back()
    setActing(top)
  }

  // The gesture is set up once and reads today's functions through this.
  const moves = useRef({ snooze, act, back })
  useEffect(() => {
    moves.current = { snooze, act, back }
  })
  const [responder] = useState(() => PanResponder.create({
    // Only sideways: up and down still scrolls the page.
    onMoveShouldSetPanResponder: (_, { dx, dy }) => Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy),
    onPanResponderMove: (_, { dx }) => position.setValue(dx),
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_, { dx }) => {
      if (dx > FAR) moves.current.act()
      else if (dx < -FAR) moves.current.snooze()
      else moves.current.back()
    },
    onPanResponderTerminate: () => moves.current.back(),
  }))
  const rotate = position.interpolate({ inputRange: [-width, 0, width], outputRange: ['-12deg', '0deg', '12deg'] })
  const right = position.interpolate({ inputRange: [0, FAR], outputRange: [0, 1], extrapolate: 'clamp' })
  const left = position.interpolate({ inputRange: [-FAR, 0], outputRange: [1, 0], extrapolate: 'clamp' })

  return (
    <>
      <PageTitle title={top ? texts.deck.toDo(deck.cards.length) : texts.deck.title} subtitle={formatLongDay(today())} />
      {deck.total > 0 && (
        <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.secondary }}>
          <View style={{ height: 6, borderRadius: 3, width: `${(done / deck.total) * 100}%`, backgroundColor: colors.good }} />
        </View>
      )}

      {deck.error ? <ErrorAlert error={deck.error} onRetry={deck.retry} /> : deck.isPending ? <Skeleton height={CARD_HEIGHT} radius={24} /> : top ? (
        <>
          <View style={{ height: CARD_HEIGHT + 22 }}>
            {deck.cards.slice(1, 3).reverse().map((card, index, rest) => {
              const depth = rest.length - index
              return (
                <View key={card.key} aria-hidden style={{
                  position: 'absolute', left: 0, right: 0, top: depth * 11, transform: [{ scale: 1 - depth * 0.04 }], opacity: 1 - depth * 0.3,
                }}>
                  <Face card={card} />
                </View>
              )
            })}
            <Animated.View {...responder.panHandlers} style={{ transform: [{ translateX: position }, { rotate }], cursor: 'auto', userSelect: 'none' }}>
              <Face card={top} />
              <Animated.View style={{ position: 'absolute', top: 18, left: 18, opacity: right }}><Badge tone="good">{texts.deck.act}</Badge></Animated.View>
              <Animated.View style={{ position: 'absolute', top: 18, right: 18, opacity: left }}><Badge>{texts.deck.later}</Badge></Animated.View>
            </Animated.View>
          </View>
          <Col gap={10}>
            <Pair>
              <Button variant="outline" onPress={snooze}>{texts.deck.later}</Button>
              <Button icon={top.kind === 'reorder' ? ShoppingBag : Tag} onPress={act}>
                {top.kind === 'reorder' ? texts.buy.button : texts.markdown.button}
              </Button>
            </Pair>
            <T size="xs" color="mutedForeground" align="center">{texts.deck.hint}</T>
          </Col>
        </>
      ) : (
        <Panel radius="3xl" style={{ padding: 32, gap: 10, alignItems: 'center' }}>
          <CaughtUpDrawing />
          <T size="4xl" font="hand" color="good" align="center">{texts.deck.allDone}</T>
          <T size="base" align="center">{deck.total > 0 ? texts.deck.nothingLeft : texts.deck.nothing}</T>
          {done > 0 && <Button variant="link" onPress={deck.reset}>{texts.deck.showAgain}</Button>}
        </Panel>
      )}

      <BuySheet item={acting?.kind === 'reorder' ? {
        product: acting.product, quantity: roundUp(acting.outlook.shortage, acting.product.unit), supplierId: acting.product.supplier?.id ?? null,
      } : undefined} onClose={() => setActing(undefined)} onOrdered={() => acting && deck.dismiss(acting.key)} />
      <MarkdownSheet open={acting?.kind === 'markdown'} product={acting?.kind === 'markdown' ? acting.product : undefined}
        overstock={acting?.kind === 'markdown' ? acting.overstock : null} onClose={() => setActing(undefined)}
        onStarted={() => acting && deck.dismiss(acting.key)} />
    </>
  )
}

function Face({ card }: { card: Card }) {
  const { store } = useCurrentUser()
  const texts = useMobileTexts()
  const { product, outlook } = card
  const amount = (value: number) => formatExpected(value, product.unit)
  const cover = outlook.cover ?? 0
  return (
    <Panel radius="3xl" style={{ height: CARD_HEIGHT, padding: 24, gap: 12 }}>
      <Row>
        <Badge tone={card.kind === 'reorder' ? 'destructive' : 'warning'}>{card.kind === 'reorder' ? texts.deck.runningOut : texts.markdown.tooMuch}</Badge>
      </Row>
      <T size="2xl" weight="bold" font="heading" numberOfLines={2}>{product.name}</T>
      {card.kind === 'reorder' ? (
        <>
          <T size="xl" weight="bold" color="destructive">
            {cover < 0.5 ? texts.product.runsOutToday : texts.product.runsOutIn(halfDays(cover).toLocaleString(currentLocale()))}
          </T>
          <T size="base" figures>{texts.deck.reorder(amount(outlook.stock), amount(roundUp(outlook.shortage, product.unit)))}</T>
        </>
      ) : (
        <T size="base" figures>{texts.markdown.why(amount(card.overstock.excess), formatMoney(card.overstock.atRisk, store.currency))}</T>
      )}
      <View style={{ flex: 1 }} />
      <T color="mutedForeground">{product.supplier?.name ?? product.category ?? ''}</T>
    </Panel>
  )
}
