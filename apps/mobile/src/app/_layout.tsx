import { QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Slot } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { AppState, Platform, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { focusManager } from '@tanstack/react-query'

import { AuthProvider } from '@/auth/auth-provider'
import { Toaster } from '@/components/ui/toast'
import { LanguageProvider } from '@/i18n/language-provider'
import { queryClient } from '@/lib/query-client'
import { loadStorage } from '@/lib/storage'
import { FONT_FILES } from '@/theme/fonts'
import { ThemeProvider, useTheme } from '@/theme/theme-provider'

void SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const [fontsLoaded, fontsFailed] = useFonts(FONT_FILES)
  const [stored, setStored] = useState(false)
  const ready = (fontsLoaded || fontsFailed !== null) && stored

  useEffect(() => {
    void loadStorage().then(() => setStored(true))
  }, [])
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync()
  }, [ready])

  // Coming back to the app is what returning to the tab is on the website: old data is asked for
  // again, and nothing is asked for while the app is in the background.
  useEffect(() => {
    if (Platform.OS === 'web') return
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'))
    return () => subscription.remove()
  }, [])

  if (!ready) return null
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemeProvider>
            <LanguageProvider>
              <Frame />
            </LanguageProvider>
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  )
}

function Frame() {
  const { colors, dark } = useTheme()
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Slot />
      <Toaster />
    </View>
  )
}
