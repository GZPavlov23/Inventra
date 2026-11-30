import { Page } from '@/components/layout/page'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { AccuracyPage } from '@/pages/accuracy/accuracy-page'

export default function Route() {
  return <Page requires="plan" name={useMobileTexts().menu.accuracy}><AccuracyPage /></Page>
}
