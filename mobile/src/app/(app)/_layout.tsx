import { Redirect, Slot, usePathname } from 'expo-router'
import { View } from 'react-native'

import { useAuth } from '@/auth/use-auth'
import { AppHeader } from '@/components/layout/app-header'
import { FullPageSpinner } from '@/components/layout/full-page-spinner'
import { TabBar } from '@/components/layout/tab-bar'
import { NewSaleProvider } from '@/components/new-sale/new-sale-provider'
import { Reminders } from '@/components/reminders'
import { PortalHost } from '@/components/ui/portal'
import { WeatherProvider } from '@/weather/weather-provider'

// The frame around every page: a small top bar, the page, and the tabs. The real protection is
// the API, which answers 401 to anyone who is not logged in.
export default function AppLayout() {
  const { state } = useAuth()
  // The scanner and the till take the whole screen.
  const fullScreen = ['/scan', '/till'].includes(usePathname())
  if (state.status === 'loading') return <FullPageSpinner />
  if (state.status === 'anonymous') return <Redirect href="/login" />

  return (
    <WeatherProvider>
      <PortalHost>
        <NewSaleProvider>
          <Reminders />
          {!fullScreen && <AppHeader />}
          <View style={{ flex: 1 }}>
            <Slot />
          </View>
          {!fullScreen && <TabBar />}
        </NewSaleProvider>
      </PortalHost>
    </WeatherProvider>
  )
}
