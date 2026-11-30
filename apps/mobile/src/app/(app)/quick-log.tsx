import { Page } from '@/components/layout/page'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { QuickLogPage } from '@/pages/quick-log/quick-log-page'

export default function Route() {
  return <Page requires="sell" name={useMobileTexts().log.title}><QuickLogPage /></Page>
}
