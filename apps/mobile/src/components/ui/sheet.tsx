import { X } from 'lucide-react-native'
import { type ReactNode, useEffect, useRef } from 'react'
import { Animated, KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { IconButton } from '@/components/ui/button'
import { Overlay } from '@/components/ui/dialog'
import { Col, Row } from '@/components/ui/layout'
import { Portal } from '@/components/ui/portal'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

// A panel that slides up from the bottom, within reach of a thumb.
export function Sheet({ open, onClose, label, title, subtitle, backdrop = 0.3, dismissable = true, children }: {
  open: boolean
  onClose: () => void
  // A word above the title: what kind of thing this is.
  label?: string
  title: string
  subtitle?: string
  backdrop?: number
  dismissable?: boolean
  children: ReactNode
}) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const t = useT()
  if (!open) return null

  return (
    <Portal>
      <Overlay onClose={onClose} backdrop={backdrop} dismissable={dismissable}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end', pointerEvents: 'box-none' }}>
          <Rise>
            <View role="dialog" aria-label={title} style={{
              maxHeight: height - insets.top - 40, width: '100%', maxWidth: 560, alignSelf: 'center', overflow: 'hidden',
              borderTopLeftRadius: RADIUS['2xl'], borderTopRightRadius: RADIUS['2xl'], backgroundColor: colors.popover,
              boxShadow: '0px -8px 30px rgba(45, 42, 38, 0.16)',
            }}>
              <View style={{ alignSelf: 'center', marginTop: 10, width: 40, height: 5, borderRadius: 3, backgroundColor: colors.input }} />
              <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}
                contentContainerStyle={{ padding: 20, paddingTop: 14, paddingBottom: insets.bottom + 20, gap: 18 }}>
                <Row between align="flex-start">
                  <Col gap={2} style={{ flex: 1 }}>
                    {label && <T size="xs" weight="extrabold" color="mutedForeground" style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>{label}</T>}
                    <T accessibilityRole="header" size="2xl" weight="bold" font="heading">{title}</T>
                    {subtitle && <T color="mutedForeground" figures>{subtitle}</T>}
                  </Col>
                  <IconButton icon={X} label={t.common.close} onPress={onClose} />
                </Row>
                {children}
              </ScrollView>
            </View>
          </Rise>
        </KeyboardAvoidingView>
      </Overlay>
    </Portal>
  )
}

function Rise({ children }: { children: ReactNode }) {
  const shift = useRef(new Animated.Value(60)).current
  useEffect(() => {
    Animated.timing(shift, { toValue: 0, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start()
  }, [shift])
  return <Animated.View style={{ transform: [{ translateY: shift }], pointerEvents: 'box-none' }}>{children}</Animated.View>
}
