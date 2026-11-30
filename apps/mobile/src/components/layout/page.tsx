import { type Href, Redirect, router, usePathname } from 'expo-router'
import { Lock } from 'lucide-react-native'
import { Fragment, type ReactNode } from 'react'

import { useCan } from '@/auth/use-auth'
import { Screen } from '@/components/layout/screen'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/small'
import { ALL_NAV_ITEMS, isActivePath } from '@/config/navigation'
import { useLanguage } from '@/i18n/language-context'
import type { Permission } from '@/lib/auth-api'

// Every page goes through here. Pages the role doesn't include: the start page sends people to
// where their day begins, the others explain instead of showing a page the API would refuse.
export function Page({ children, requires, name }: {
  children: ReactNode
  // For pages the website doesn't have; the others are in config/navigation.ts.
  requires?: Permission
  name?: string
}) {
  const can = useCan()
  const { t, language } = useLanguage()
  const pathname = usePathname()
  const item = ALL_NAV_ITEMS.find((candidate) => isActivePath(candidate.path, pathname))
  const needed = requires ?? item?.requires
  const startPath: Href = can('plan') ? '/' : '/sell'

  if (needed && !can(needed)) {
    if (pathname === '/') return <Redirect href={startPath} />
    return (
      <Screen>
        <Empty icon={Lock} title={t.pages.noAccessTitle(name ?? (item ? t.nav[item.key] : ''))} text={t.pages.noAccessText}>
          <Button variant="outline" onPress={() => router.replace(startPath)}>{t.pages.goToStart}</Button>
        </Empty>
      </Screen>
    )
  }
  // A new key draws the whole page again, so dates and numbers change language too.
  return <Screen><Fragment key={language}>{children}</Fragment></Screen>
}
