import { type ReactNode, useEffect, useRef } from 'react'
import { Animated, StyleSheet, View } from 'react-native'

import { useColors } from '@/theme/theme-provider'

// A row that was just added glows once, so it's easy to find in the list.
export function NewRow({ isNew, children }: { isNew: boolean; children: ReactNode }) {
  const colors = useColors()
  const glow = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!isNew) return
    glow.setValue(0.16)
    Animated.timing(glow, { toValue: 0, duration: 2000, useNativeDriver: false }).start()
  }, [isNew, glow])
  return (
    <View>
      {isNew && <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.primary, opacity: glow, pointerEvents: 'none' }]} />}
      {children}
    </View>
  )
}
