import { type Href, router, usePathname } from 'expo-router'
import { Boxes, CirclePlus, ClipboardList, House, type LucideIcon, Package, ScanLine, Truck } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useCan } from '@/auth/use-auth'
import { T } from '@/components/ui/text'
import { isActivePath } from '@/config/navigation'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { useColors } from '@/theme/theme-provider'

type Tab = { path: string; label: string; icon: LucideIcon }

// The few things a shop does all day, with the scanner raised in the middle.
export function TabBar() {
  const can = useCan()
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const pathname = usePathname()

  const products: Tab = { path: '/products', label: texts.tabs.products, icon: Package }
  const sell: Tab = { path: '/sell', label: texts.tabs.sell, icon: CirclePlus }
  // Staff work the till and the shelves, so theirs are about goods instead of planning.
  const [left, right]: [Tab[], Tab[]] = can('plan')
    ? [[{ path: '/', label: texts.tabs.today, icon: House }, { path: '/orders', label: texts.tabs.orders, icon: ClipboardList }], [products, sell]]
    : [[products, { path: '/inventory', label: t.nav.inventory, icon: Boxes }], [{ path: '/deliveries', label: t.nav.deliveries, icon: Truck }, sell]]

  const item = ({ path, label, icon: Icon }: Tab) => {
    const active = isActivePath(path, pathname)
    const color = active ? colors.foreground : colors.mutedForeground
    return (
      <Pressable key={path} onPress={() => router.navigate(path as Href)} role="tab" aria-selected={active} aria-label={label}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, height: 58 }}>
        <Icon size={22} color={color} strokeWidth={active ? 2.5 : 2} />
        <T size="tiny" weight={active ? 'extrabold' : 'bold'} numberOfLines={1} style={{ color }}>{label}</T>
      </Pressable>
    )
  }

  return (
    <View role="tablist" aria-label={t.nav.main} style={{
      backgroundColor: colors.card, borderTopWidth: 1, borderColor: colors.border, paddingBottom: insets.bottom,
    }}>
      <View style={{ flexDirection: 'row', width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        {left.map(item)}
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Pressable onPress={() => router.push('/scan')} accessibilityRole="button" accessibilityLabel={texts.tabs.scan}
            style={({ pressed }) => ({
              marginTop: -22, width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
              backgroundColor: colors.primary, borderWidth: 5, borderColor: colors.card, opacity: pressed ? 0.9 : 1,
              boxShadow: '0px 8px 20px rgba(45, 42, 38, 0.28)',
            })}>
            <ScanLine size={27} strokeWidth={2.4} color={colors.primaryForeground} />
          </Pressable>
        </View>
        {right.map(item)}
      </View>
    </View>
  )
}
