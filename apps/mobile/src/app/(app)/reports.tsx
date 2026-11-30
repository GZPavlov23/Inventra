import { Page } from '@/components/layout/page'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { ReportsPage } from '@/pages/reports/reports-page'

export default function Route() {
  return <Page requires="see_finances" name={useMobileTexts().menu.reports}><ReportsPage /></Page>
}
