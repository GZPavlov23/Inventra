import { type Href, router } from 'expo-router'
import {
  Boxes, Building2, CalendarHeart, ChartColumn, type LucideIcon, LogOut, Settings, ShoppingCart, Target, TrendingUp, Truck,
} from 'lucide-react-native'
import type { ReactNode } from 'react'

import { useAuth, useCan, useCurrentUser } from '@/auth/use-auth'
import { QuickSearchRow } from '@/components/layout/quick-search-button'
import { Button } from '@/components/ui/button'
import { Col, Divided, Panel } from '@/components/ui/layout'
import { LinkRow } from '@/components/ui/link-row'
import { Tabs } from '@/components/ui/menu'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { isDemo } from '@/lib/api'
import type { Permission } from '@/lib/auth-api'
import { useTheme } from '@/theme/theme-provider'

type Item = { path: Href; title: string; icon: LucideIcon; requires?: Permission }

// Everything that isn't done all day, one tap behind the person in the corner.
export function MorePage() {
  const user = useCurrentUser()
  const { logout } = useAuth()
  const can = useCan()
  const t = useT()
  const texts = useMobileTexts()
  const { choice, choose } = useTheme()

  const goods: Item[] = [
    { path: '/inventory', title: t.nav.inventory, icon: Boxes },
    { path: '/deliveries', title: t.nav.deliveries, icon: Truck },
    { path: '/suppliers', title: t.nav.suppliers, icon: Building2 },
  ]
  const money: Item[] = [
    { path: '/sales', title: t.nav.sales, icon: ShoppingCart, requires: 'see_finances' },
    { path: '/reports', title: texts.menu.reports, icon: ChartColumn, requires: 'see_finances' },
    { path: '/month', title: t.nav.month, icon: CalendarHeart, requires: 'see_finances' },
    { path: '/forecast', title: t.nav.forecast, icon: TrendingUp, requires: 'plan' },
    { path: '/accuracy', title: texts.menu.accuracy, icon: Target, requires: 'plan' },
  ]
  const rows = (items: Item[]) => items.filter(({ requires }) => !requires || can(requires)).map(({ path, title, icon }) => (
    <LinkRow key={title} icon={icon} title={title} onPress={() => router.push(path)} />
  ))
  const moneyRows = rows(money)

  return (
    <>
      <Col>
        <T accessibilityRole="header" size="2xl" weight="semibold" font="heading">{user.full_name}</T>
        <T color="mutedForeground">{t.roles[user.role]} · {user.store.name}</T>
      </Col>

      <Panel><QuickSearchRow /></Panel>
      <Group title={texts.menu.goods}>{rows(goods)}</Group>
      {moneyRows.length > 0 && <Group title={texts.menu.money}>{moneyRows}</Group>}
      <Group title={texts.menu.you}>
        <LinkRow icon={Settings} title={t.nav.settings} onPress={() => router.push('/settings')} />
      </Group>

      <Col gap={10}>
        <T weight="extrabold" color="mutedForeground">{t.header.theme}</T>
        <Tabs value={choice} onChange={choose} options={[
          { value: 'system', label: texts.themeSystem },
          { value: 'light', label: t.header.themeLight },
          { value: 'dark', label: t.header.themeDark.split(',')[0] },
        ]} />
      </Col>

      <Button variant="outline" icon={LogOut} onPress={() => void logout()}>{isDemo() ? texts.demo.leave : t.header.logOut}</Button>
    </>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Col gap={10}>
      <T weight="extrabold" color="mutedForeground">{title}</T>
      <Panel><Divided>{children}</Divided></Panel>
    </Col>
  )
}
