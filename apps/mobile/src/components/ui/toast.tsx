import { CircleCheck, OctagonX } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Platform, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Button } from '@/components/ui/button'
import { T } from '@/components/ui/text'
import { RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

// The same calls as the website's toasts: toast.success('Saved', { action: … }).
type Action = { label: string; onClick: () => void }
type Toast = { id: number; kind: 'success' | 'error'; text: string; action?: Action }

const SHOWN_MS = 4_000
let nextId = 1
let show: (toast: Toast) => void = () => undefined

const send = (kind: Toast['kind']) => (text: string, options: { action?: Action } = {}) =>
  show({ id: nextId++, kind, text, ...options })
export const toast = { success: send('success'), error: send('error') }

export function Toaster() {
  const insets = useSafeAreaInsets()
  const [current, setCurrent] = useState<Toast | null>(null)

  useEffect(() => {
    show = (next) => {
      setCurrent(next)
      AccessibilityInfo.announceForAccessibility(next.text)
    }
    return () => {
      show = () => undefined
    }
  }, [])

  useEffect(() => {
    if (!current) return
    const timer = setTimeout(() => setCurrent(null), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [current])

  if (!current) return null
  // Above the tabs.
  return (
    <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 92, pointerEvents: 'box-none' }}>
      <ToastCard key={current.id} toast={current} onClose={() => setCurrent(null)} />
    </View>
  )
}

function ToastCard({ toast: { kind, text, action }, onClose }: { toast: Toast; onClose: () => void }) {
  const colors = useColors()
  const enter = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start()
  }, [enter])
  const Icon = kind === 'success' ? CircleCheck : OctagonX
  return (
    <Animated.View role="status" style={{
      flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: RADIUS.lg, backgroundColor: colors.popover,
      borderWidth: 1, borderColor: colors.border, boxShadow: '0px 4px 16px rgba(45, 42, 38, 0.14)', opacity: enter,
      transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
    }}>
      <Icon size={17} color={kind === 'success' ? colors.foreground : colors.destructive} />
      <T weight="medium" style={{ flex: 1 }}>{text}</T>
      {action && (
        <Button size="sm" onPress={() => {
          onClose()
          action.onClick()
        }}>
          {action.label}
        </Button>
      )}
    </Animated.View>
  )
}
