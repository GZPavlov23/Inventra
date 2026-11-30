import { useAuth, useCan } from '@/auth/use-auth'
import { ReminderSettings } from '@/components/reminder-settings'
import { ServerSettings } from '@/components/server-settings'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/layout'
import { PageTitle } from '@/components/ui/text'
import { WeatherSettings } from '@/components/weather-settings'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { isDemo } from '@/lib/api'
import { AccountSection } from '@/pages/settings/account-section'
import { StoreSection } from '@/pages/settings/store-section'
import { TeamSection } from '@/pages/settings/team-section'

// Everyone has an account here. The store's name and its people are for the owner.
export function SettingsPage() {
  const can = useCan()
  const t = useT()
  const texts = useMobileTexts()
  const { logout } = useAuth()
  return (
    <>
      <PageTitle title={t.nav.settings} subtitle={t.settings.subtitle} />
      <AccountSection />
      <StoreSection editable={can('manage_team')} />
      {can('manage_team') && <TeamSection />}
      {!isDemo() && <ReminderSettings />}
      <WeatherSettings />
      {isDemo() ? (
        <Card title={texts.demo.title} description={texts.demo.text}>
          <Button onPress={() => void logout()}>{texts.demo.leave}</Button>
        </Card>
      ) : (
        <Card><ServerSettings beforeSave={logout} /></Card>
      )}
    </>
  )
}
