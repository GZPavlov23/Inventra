import { type ReactNode, useCallback, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, type HostInstance, Image, StyleSheet, View } from 'react-native'
import { captureRef } from 'react-native-view-shot'

// The website's effect on a phone (ink-wipe.web.ts is the browser's): the old page stays, and the
// new one is revealed inside a circle growing from the button, with a ring of mustard around it.
// A phone can't cut a hole in a live page, so both pages are pictures for that second: the old one
// lies on top, and the new one is seen through a round window that grows over it.

export type Point = { x: number; y: number }

const RING = 14
const DURATION_MS = 850
// If taking a picture takes longer than this, the language simply changes.
const GIVE_UP_MS = 1_200
// So the window's counter-scale below stays a sensible number.
const SMALLEST = 0.02

type Size = { width: number; height: number }
type Wipe = { from: Point; radius: number; size: Size; oldPage: string; newPage: string | null }

// Where the page really is. Not the window: on some phones that leaves out the system bars.
const measure = (view: HostInstance) => new Promise<Point & Size>((resolve) =>
  view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })))

// A picture of a view, in a temporary file. iOS answers with a bare path, Android with an address.
async function take(view: HostInstance): Promise<string> {
  const file = await captureRef(view as never, { format: 'jpg', quality: 0.92, result: 'tmpfile' })
  return file.startsWith('file:') ? file : `file://${file}`
}

const settle = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds))

export function useInkWipe(color: string) {
  const page = useRef<HostInstance>(null)
  const [wipe, setWipe] = useState<Wipe | null>(null)
  const grow = useRef(new Animated.Value(SMALLEST)).current
  const running = useRef(false)
  // Resolved by the picture that was just put on screen, once it is really there.
  const shown = useRef<() => void>(() => undefined)
  const nextShown = () => new Promise<void>((resolve) => {
    shown.current = resolve
  })

  const start = useCallback(async (button: Point, apply: () => void) => {
    if (running.current) return
    running.current = true
    let applied = false
    const applyOnce = () => {
      if (!applied) apply()
      applied = true
    }
    const giveUp = setTimeout(() => {
      applyOnce()
      setWipe(null)
      running.current = false
    }, GIVE_UP_MS)

    try {
      const calm = await AccessibilityInfo.isReduceMotionEnabled()
      if (calm || !page.current) throw new Error('no animation')
      const { x, y, width, height } = await measure(page.current)
      const size = { width, height }
      const from = { x: button.x - x, y: button.y - y }
      const radius = Math.hypot(Math.max(from.x, width - from.x), Math.max(from.y, height - from.y)) + RING
      const oldPage = await take(page.current)
      if (!running.current) return
      grow.setValue(SMALLEST)
      const covered = nextShown()
      setWipe({ from, radius, size, oldPage, newPage: null })
      // The old picture covers the page before the page underneath changes.
      await covered
      await settle(16)
      applyOnce()
      await settle(90)
      if (!running.current || !page.current) return
      const newPage = await take(page.current)
      if (!running.current) return
      const ready = nextShown()
      setWipe({ from, radius, size, oldPage, newPage })
      await ready
      if (!running.current) return
      clearTimeout(giveUp)
      Animated.timing(grow, {
        toValue: 1, duration: DURATION_MS, easing: Easing.bezier(0.65, 0, 0.35, 1), useNativeDriver: true,
      }).start(() => {
        setWipe(null)
        running.current = false
      })
    } catch {
      clearTimeout(giveUp)
      applyOnce()
      setWipe(null)
      running.current = false
    }
  }, [grow])

  const draw = (children: ReactNode) => (
    <View style={{ flex: 1 }}>
      <View ref={page} collapsable={false} style={{ flex: 1 }}>{children}</View>
      {wipe && <WipePictures wipe={wipe} grow={grow} color={color} onShown={() => shown.current()} />}
    </View>
  )

  return { wipe: (from: Point, apply: () => void) => void start(from, apply), draw }
}

function WipePictures({ wipe: { from, radius, size, oldPage, newPage }, grow, color, onShown }: {
  wipe: Wipe
  grow: Animated.Value
  color: string
  onShown: () => void
}) {
  const circle = {
    position: 'absolute', left: from.x - radius, top: from.y - radius, width: radius * 2, height: radius * 2, borderRadius: radius,
  } as const
  // The window grows and the picture inside shrinks by as much, so the picture itself stands still.
  const still = Animated.divide(1, grow)
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image source={{ uri: oldPage }} style={[StyleSheet.absoluteFill, size]} fadeDuration={0} onLoad={onShown} onError={onShown} />
      {newPage && (
        <>
          <Animated.View style={[circle, {
            backgroundColor: color, transform: [{ scale: Animated.add(grow, RING / radius) }],
          }]} />
          <Animated.View style={[circle, { overflow: 'hidden', transform: [{ scale: grow }] }]}>
            <Animated.View style={{ width: radius * 2, height: radius * 2, transform: [{ scale: still }] }}>
              <Image source={{ uri: newPage }} fadeDuration={0} onLoad={onShown} onError={onShown}
                style={{ position: 'absolute', left: radius - from.x, top: radius - from.y, ...size }} />
            </Animated.View>
          </Animated.View>
        </>
      )}
    </View>
  )
}
