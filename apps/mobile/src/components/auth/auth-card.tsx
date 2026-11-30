import { type ReactNode, useEffect, useRef } from 'react'
import { AccessibilityInfo, Animated, Easing, Platform, View } from 'react-native'

import { T } from '@/components/ui/text'

const native = Platform.OS !== 'web'

// The container of each login/register form: it rises in, and shakes when an error appears.
// Nothing moves for people who asked their phone for less motion.
export function AuthCard({ title, subtitle, icon, shakeKey, children }: {
  title: string
  subtitle: string
  icon?: ReactNode
  // Changing it (e.g. a new error) gives the card a short shake.
  shakeKey?: unknown
  children: ReactNode
}) {
  const enter = useRef(new Animated.Value(0)).current
  const shake = useRef(new Animated.Value(0)).current

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((calm) => {
      if (calm) enter.setValue(1)
      else Animated.timing(enter, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start()
    })
  }, [enter])

  useEffect(() => {
    if (!shakeKey) return
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((calm) => {
      if (calm) return
      Animated.sequence([-6, 6, -4, 4, -2, 0].map((toValue) =>
        Animated.timing(shake, { toValue, duration: 66, useNativeDriver: native }))).start()
    })
  }, [shakeKey, shake])

  return (
    <Animated.View style={{
      gap: 32, opacity: enter,
      transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }, { translateX: shake }],
    }}>
      <View style={{ gap: 6 }}>
        {icon && <View style={{ marginBottom: 8 }}>{icon}</View>}
        <T accessibilityRole="header" size="3xl" weight="semibold" font="heading">{title}</T>
        <T size="base" color="mutedForeground">{subtitle}</T>
      </View>
      <View style={{ gap: 16 }}>{children}</View>
    </Animated.View>
  )
}
