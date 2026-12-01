import { Page } from '@/components/layout/page'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { TillPage } from '@/pages/till/till-page'

export default function Route() {
  return <Page requires="sell" name={useMobileTexts().till.title}><TillPage /></Page>
}
