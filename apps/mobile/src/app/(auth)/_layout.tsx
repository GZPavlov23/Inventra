import { Redirect, Slot } from 'expo-router'
import { KeyboardAvoidingView, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAuth } from '@/auth/use-auth'
import { Brand } from '@/components/layout/brand'
import { FullPageSpinner } from '@/components/layout/full-page-spinner'
import { LanguageToggle } from '@/components/layout/language-toggle'
import { Row } from '@/components/ui/layout'

// The frame for the pages shown before logging in. Someone who is already logged in has nothing
// to do there.
export default function AuthLayout() {
  const { state } = useAuth()
  const insets = useSafeAreaInsets()
  if (state.status === 'loading') return <FullPageSpinner />
  if (state.status === 'authenticated') return <Redirect href="/" />

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{
        flexGrow: 1, paddingHorizontal: 24, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24,
      }}>
        <Row between>
          <Brand />
          <LanguageToggle />
        </Row>
        <View style={{ flex: 1, justifyContent: 'center', width: '100%', maxWidth: 384, alignSelf: 'center', paddingVertical: 48 }}>
          <Slot />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
