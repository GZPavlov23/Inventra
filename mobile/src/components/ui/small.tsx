import { CircleCheck, type LucideIcon } from 'lucide-react-native'
import { type ReactNode, useEffect, useRef } from 'react'
import { Animated, Platform, type StyleProp, View, type ViewStyle } from 'react-native'

import { Button } from '@/components/ui/button'
import { Col, Panel, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { alpha, RADIUS } from '@/theme/colors'
import { useTheme } from '@/theme/theme-provider'

export type BadgeTone = 'default' | 'secondary' | 'destructive' | 'outline' | 'warning' | 'good'

export function Badge({ children, tone = 'secondary' }: { children: string; tone?: BadgeTone }) {
  const { colors, dark } = useTheme()
  const [background, text] = {
    default: [colors.primary, colors.primaryForeground],
    secondary: [colors.secondary, colors.foreground],
    destructive: [alpha(colors.destructive, dark ? 0.2 : 0.1), colors.destructive],
    outline: ['transparent', colors.foreground],
    warning: [colors.warning, colors.warningForeground],
    good: [alpha(colors.good, 0.12), colors.good],
  }[tone]
  return (
    <View style={{
      backgroundColor: background, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2,
      borderWidth: 1, borderColor: tone === 'outline' ? colors.border : 'transparent', flexShrink: 0,
    }}>
      <T size="xs" weight="bold" numberOfLines={1} style={{ color: text }}>{children}</T>
    </View>
  )
}

export function Alert({ children, destructive, action, style }: {
  children: ReactNode
  destructive?: boolean
  action?: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  const { colors } = useTheme()
  return (
    <View role="alert" style={[{
      borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, backgroundColor: colors.card,
      paddingHorizontal: 14, paddingVertical: 10, gap: 10,
    }, style]}>
      <T color={destructive ? 'destructive' : 'mutedForeground'}>{children}</T>
      {action && <Row>{action}</Row>}
    </View>
  )
}

// What went wrong and a way to ask again.
export function ErrorAlert({ error, onRetry, style }: { error: unknown; onRetry?: () => void; style?: StyleProp<ViewStyle> }) {
  const t = useT()
  return (
    <Alert destructive style={style}
      action={onRetry && <Button size="sm" variant="outline" onPress={onRetry}>{t.common.tryAgain}</Button>}>
      {toApiError(error).message}
    </Alert>
  )
}

export function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children?: ReactNode }) {
  const { colors } = useTheme()
  return (
    <Panel style={{ alignItems: 'center', gap: 16, paddingHorizontal: 24, paddingVertical: 32 }}>
      <Col gap={8} style={{ alignItems: 'center' }}>
        <View style={{
          width: 36, height: 36, borderRadius: RADIUS.lg, backgroundColor: colors.muted, alignItems: 'center',
          justifyContent: 'center', marginBottom: 8,
        }}>
          <Icon size={17} color={colors.foreground} />
        </View>
        <T weight="medium" font="heading" align="center">{title}</T>
        <T color="mutedForeground" align="center">{text}</T>
      </Col>
      {children}
    </Panel>
  )
}

export function Skeleton({ height = 16, width = '100%', radius = 12 }: { height?: number; width?: ViewStyle['width']; radius?: number }) {
  const { colors } = useTheme()
  const opacity = useRef(new Animated.Value(1)).current
  useEffect(() => {
    const timing = { useNativeDriver: Platform.OS !== 'web', duration: 900 }
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.5, ...timing }),
      Animated.timing(opacity, { toValue: 1, ...timing }),
    ]))
    pulse.start()
    return () => pulse.stop()
  }, [opacity])
  return <Animated.View style={{ height, width, borderRadius: radius, backgroundColor: colors.muted, opacity }} />
}

// Grey rows in the place of a list that is still loading.
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Panel style={{ padding: 18, gap: 22 }} aria-busy>
      {Array.from({ length: rows }, (_, index) => (
        <Row key={index} between>
          <Col gap={8}>
            <Skeleton width={170} height={15} />
            <Skeleton width={100} height={11} />
          </Col>
          <Skeleton width={60} height={15} />
        </Row>
      ))}
    </Panel>
  )
}

// "Nothing wrong here", with a green tick.
export function AllGood({ children }: { children: string }) {
  const { colors } = useTheme()
  return (
    <Row gap={8} style={{ paddingVertical: 12 }}>
      <CircleCheck size={17} color={colors.good} />
      <T color="mutedForeground" style={{ flex: 1 }}>{children}</T>
    </Row>
  )
}

// One label and its value, at the two ends of a line.
export function Total({ label, value, strong, large }: { label: string; value: string; strong?: boolean; large?: boolean }) {
  const size = large ? 'lg' : 'sm'
  return (
    <Row between gap={16}>
      <T color={strong && !large ? 'foreground' : 'mutedForeground'} weight={strong && !large ? 'semibold' : 'normal'}>{label}</T>
      <T size={size} figures color={strong ? 'foreground' : 'mutedForeground'} weight={strong ? 'semibold' : 'normal'}>{value}</T>
    </Row>
  )
}
