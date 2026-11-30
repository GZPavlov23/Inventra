import { Shuffle } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { Fold } from '@/components/ui/fold'
import { Col, Row } from '@/components/ui/layout'
import { Tabs } from '@/components/ui/menu'
import { T } from '@/components/ui/text'
import { currentLocale } from '@/i18n/language'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { coverDays, halfDays } from '@/lib/cover'
import { formatExpected, formatQuantity, formatShortage } from '@/lib/format'
import type { Outlook } from '@/lib/outlook'
import type { ProductUnit } from '@/lib/products-api'
import type { ColorName } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

const SCENARIOS = [
  { value: '0.8', label: '−20%' }, { value: '1', label: '' }, { value: '1.2', label: '+20%' }, { value: '1.5', label: '+50%' },
]

// "What if next week is busier?": the same stock against a changed forecast. Nothing is saved.
export function WhatIf({ outlook, unit }: { outlook: Outlook; unit: ProductUnit }) {
  const texts = useMobileTexts()
  const [scenario, setScenario] = useState('1')
  const daily = outlook.daily.map((value) => value * Number(scenario))
  const week = daily.slice(0, 7).reduce((sum, value) => sum + value, 0)
  const short = Math.max(0, week - outlook.stock)
  const cover = coverDays(outlook.stock, daily)
  const most = Math.max(outlook.stock, week, 1)

  return (
    <Fold icon={Shuffle} title={texts.whatIf.title} subtitle={texts.whatIf.text}>
      <Tabs value={scenario} onChange={setScenario}
        options={SCENARIOS.map(({ value, label }) => ({ value, label: label || texts.whatIf.normal }))} />
      <Bar label={texts.whatIf.stock} text={formatQuantity(outlook.stock, unit)} share={outlook.stock / most} color="chart1" />
      <Bar label={texts.whatIf.needed} text={formatExpected(week, unit)} share={week / most} color={short > 0 ? 'destructive' : 'chart2'} />
      <T figures>
        {short > 0 ? texts.whatIf.short(formatShortage(short, unit)) : texts.whatIf.spare(formatExpected(outlook.stock - week, unit))}
        {' '}
        {cover === null ? texts.product.coveredFor(daily.length)
          : cover < 0.5 ? texts.product.runsOutToday : texts.product.runsOutIn(halfDays(cover).toLocaleString(currentLocale()))}.
      </T>
    </Fold>
  )
}

function Bar({ label, text, share, color }: { label: string; text: string; share: number; color: ColorName }) {
  const colors = useColors()
  return (
    <Col gap={6}>
      <Row between>
        <T color="mutedForeground">{label}</T>
        <T weight="bold" figures>{text}</T>
      </Row>
      <View style={{ height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.secondary }}>
        <View style={{ height: '100%', borderRadius: 5, width: `${share * 100}%`, backgroundColor: colors[color] }} />
      </View>
    </Col>
  )
}
