import { useQueryClient } from '@tanstack/react-query'
import { usePathname } from 'expo-router'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, Platform, RefreshControl, ScrollView } from 'react-native'

import { useColors } from '@/theme/theme-provider'

// A page: a calm scrolling column with a short fade-and-rise when it opens, as on the website.
// Pulling it down asks the server for everything again.
export function Screen({ children }: { children: ReactNode }) {
  const colors = useColors()
  const queryClient = useQueryClient()
  const pathname = usePathname()
  const [refreshing, setRefreshing] = useState(false)
  const enter = useRef(new Animated.Value(0)).current

  useEffect(() => {
    enter.setValue(0)
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((calm) => {
      if (calm) enter.setValue(1)
      else Animated.timing(enter, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }).start()
    })
  }, [enter, pathname])

  const refresh = async () => {
    setRefreshing(true)
    await queryClient.invalidateQueries().catch(() => undefined)
    setRefreshing(false)
  }

  return (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.mutedForeground} colors={[colors.foreground]} progressBackgroundColor={colors.card} />}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 48 }}
    >
      <Animated.View style={{
        gap: 24, width: '100%', maxWidth: 720, alignSelf: 'center', opacity: enter,
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}>
        {children}
      </Animated.View>
    </ScrollView>
  )
}
