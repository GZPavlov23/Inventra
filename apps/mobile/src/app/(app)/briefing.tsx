import { Page } from '@/components/layout/page'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { BriefingPage } from '@/pages/briefing/briefing-page'

export default function Route() {
  return <Page requires="plan" name={useMobileTexts().deck.title}><BriefingPage /></Page>
}
