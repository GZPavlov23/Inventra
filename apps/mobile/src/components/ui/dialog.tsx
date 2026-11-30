import { X } from 'lucide-react-native'
import { Children, type ReactNode, useEffect, useRef } from 'react'
import { Animated, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { IconButton } from '@/components/ui/button'
import { Col, Row } from '@/components/ui/layout'
import { Portal } from '@/components/ui/portal'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { alpha, RADIUS } from '@/theme/colors'
import { useTheme } from '@/theme/theme-provider'

// Something over the page. Android's back button closes the topmost one.
export function Overlay({ onClose, children, backdrop = 0.12, dismissable = true }: {
  onClose: () => void
  children: ReactNode
  backdrop?: number
  // Forms don't close on a tap outside, so a filled-in one isn't lost by accident.
  dismissable?: boolean
}) {
  const t = useT()
  const opacity = useRef(new Animated.Value(0)).current
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: Platform.OS !== 'web' }).start()
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close.current()
      return true
    })
    return () => subscription.remove()
  }, [opacity])

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} accessibilityViewIsModal>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(20, 14, 8, ${backdrop})` }]}
        onPress={dismissable ? onClose : Keyboard.dismiss}
        accessibilityLabel={dismissable ? t.common.close : undefined}
        accessible={dismissable}
      />
      {children}
    </Animated.View>
  )
}

type DialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  dismissable?: boolean
  children: ReactNode
}

// A window in the middle of the screen. Its content only exists while it is open, so a form
// always starts from fresh values.
export function Dialog({ open, onOpenChange, title, description, dismissable = false, children }: DialogProps) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const t = useT()
  if (!open) return null
  const close = () => onOpenChange(false)

  return (
    <Portal>
      <Overlay onClose={close} dismissable={dismissable}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, pointerEvents: 'box-none' }}>
          <View style={{
            flex: 1, justifyContent: 'center', paddingHorizontal: 16, paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 12, pointerEvents: 'box-none',
          }}>
            <View role="dialog" aria-label={title} style={{
              flexShrink: 1, width: '100%', maxWidth: 520, alignSelf: 'center', overflow: 'hidden', borderRadius: RADIUS.xl,
              backgroundColor: colors.popover, borderWidth: 1, borderColor: alpha(colors.foreground, 0.1),
              boxShadow: '0px 20px 50px rgba(45, 42, 38, 0.18)',
            }}>
              <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 18, gap: 18 }}>
                <Col gap={8} style={{ paddingRight: 32 }}>
                  <T accessibilityRole="header" size="base" weight="medium" font="heading">{title}</T>
                  {description && <T color="mutedForeground">{description}</T>}
                </Col>
                {children}
              </ScrollView>
              <View style={{ position: 'absolute', top: 10, right: 10 }}>
                <IconButton icon={X} label={t.common.close} onPress={close} />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Overlay>
    </Portal>
  )
}

// The buttons at the bottom of a dialog. On a phone they are stacked with the main one on top,
// as on the website, so they are given in the order "cancel", "do it".
export function DialogFooter({ children }: { children: ReactNode }) {
  const { colors } = useTheme()
  return (
    <View style={{
      marginHorizontal: -18, marginBottom: -18, padding: 18, gap: 8, borderTopWidth: 1, borderColor: colors.border,
      backgroundColor: alpha(colors.muted, 0.5),
    }}>
      {Children.toArray(children).reverse()}
    </View>
  )
}

type DetailsPanelProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  badge?: ReactNode
  description?: string
  // Something that belongs next to the title, such as a stamp.
  aside?: ReactNode
  // For content that carries its own heading, like a receipt.
  hideHeader?: boolean
  children: ReactNode
}

// Details slide in from the right and cover the page, as the website's panel does on a phone.
export function DetailsPanel(props: DetailsPanelProps) {
  if (!props.open) return null
  return (
    <Portal>
      <Overlay onClose={() => props.onOpenChange(false)}>
        <PanelBody {...props} />
      </Overlay>
    </Portal>
  )
}

function PanelBody({ onOpenChange, title, badge, description, aside, hideHeader, children }: DetailsPanelProps) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const t = useT()
  const shift = useRef(new Animated.Value(40)).current
  useEffect(() => {
    Animated.timing(shift, { toValue: 0, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start()
  }, [shift])

  return (
    <Animated.View role="dialog" aria-label={title} style={{
      position: 'absolute', top: 0, bottom: 0, right: 0, width: '100%', maxWidth: 448, transform: [{ translateX: shift }],
      backgroundColor: colors.popover, paddingTop: insets.top, boxShadow: '0px 0px 30px rgba(45, 42, 38, 0.15)',
    }}>
      {!hideHeader && (
        <Row between align="flex-start" style={{ padding: 18, paddingRight: 56, borderBottomWidth: 1, borderColor: colors.border }}>
          <Col gap={4} style={{ flex: 1 }}>
            <Row gap={8} wrap>
              <T accessibilityRole="header" size="base" weight="medium" font="heading">{title}</T>
              {badge}
            </Row>
            {description && <T color="mutedForeground">{description}</T>}
          </Col>
          {aside}
        </Row>
      )}
      <ScrollView contentContainerStyle={{ padding: 18, paddingTop: hideHeader ? 56 : 18, paddingBottom: insets.bottom + 24, gap: 16 }}>
        {children}
      </ScrollView>
      <View style={{ position: 'absolute', top: insets.top + 10, right: 12 }}>
        <IconButton icon={X} label={t.common.close} onPress={() => onOpenChange(false)} />
      </View>
    </Animated.View>
  )
}
