import { useState } from 'react'
import { View } from 'react-native'

import { Card, Col } from '@/components/ui/layout'
import { Tabs } from '@/components/ui/menu'
import { useT } from '@/i18n/language-context'
import { CategoriesPanel, RunningOutPanel, TopProductsPanel, WastePanel } from '@/pages/dashboard/report-panels'

const REPORTS = [
  { value: 'waste', panel: WastePanel },
  { value: 'runningOut', panel: RunningOutPanel },
  { value: 'topProducts', panel: TopProductsPanel },
  { value: 'categories', panel: CategoriesPanel },
] as const

// All reports stay on the page and only the chosen one is shown, so switching never waits for
// the server.
export function ReportsCard() {
  const t = useT()
  const [selected, setSelected] = useState<(typeof REPORTS)[number]['value']>('waste')
  return (
    <Col gap={12} role="region" aria-label={t.reports.label}>
      <Tabs value={selected} onChange={setSelected} options={REPORTS.map(({ value }) => ({ value, label: t.reports.tabs[value] }))} />
      <Card>
        {REPORTS.map(({ value, panel: Panel }) => (
          <View key={value} style={{ display: value === selected ? 'flex' : 'none' }}><Panel /></View>
        ))}
      </Card>
    </Col>
  )
}
