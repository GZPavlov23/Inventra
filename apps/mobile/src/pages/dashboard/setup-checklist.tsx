import { type Href, router } from 'expo-router'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { Col, Panel, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import type { StoreSetup } from '@/lib/setup-api'
import { getItem, removeItem, setItem } from '@/lib/storage'
import { useStoreSetup } from '@/pages/dashboard/use-store-setup'
import { alpha } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

type Step = { key: keyof Omit<StoreSetup, 'done'>; path: Href }

// In the order they depend on each other: no products, nothing to receive; no stock, nothing to sell.
const STEPS: Step[] = [
  { key: 'products', path: '/products' },
  { key: 'goods', path: '/inventory' },
  { key: 'sales', path: '/sales' },
  { key: 'suppliers', path: '/suppliers' },
  { key: 'team', path: '/settings' },
]

const foldKey = (storeId: number) => `inventra-setup-folded-${storeId}`

// The first steps of a new store, on its dashboard until they are all done. Each step is ticked
// off by the data itself (a product exists, a batch exists...), never by a checkbox.
export function SetupChecklist() {
  const { store } = useCurrentUser()
  const t = useT()
  const colors = useColors()
  const setup = useStoreSetup()
  const [folded, setFolded] = useState(() => getItem(foldKey(store.id)) === 'yes')

  if (!setup.data || setup.data.done) return null
  const data = setup.data
  const steps = STEPS.filter((step) => data[step.key] !== null)
  const doneCount = steps.filter((step) => data[step.key]).length
  const current = steps.find((step) => !data[step.key])
  const fold = (next: boolean) => {
    if (next) setItem(foldKey(store.id), 'yes')
    else removeItem(foldKey(store.id))
    setFolded(next)
  }

  if (folded) {
    return (
      <Row wrap gap={8} style={{ justifyContent: 'center' }}>
        <T color="mutedForeground" figures>{t.setup.folded(doneCount, steps.length)}</T>
        <Button variant="link" onPress={() => fold(false)}>{t.common.show}</Button>
      </Row>
    )
  }

  return (
    <Panel radius="3xl" style={{ padding: 20, gap: 14 }}>
      <T accessibilityRole="header" size="2xl" weight="bold" font="heading">{t.setup.title(steps.length)}</T>
      <Row between>
        <T weight="bold" color="mutedForeground" figures>{t.setup.progress(doneCount, steps.length)}</T>
        <Button variant="ghost" size="sm" onPress={() => fold(true)}>{t.common.notNow}</Button>
      </Row>
      <View role="progressbar" aria-label={t.setup.progressLabel} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount}
        style={{ height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.secondary }}>
        <View style={{ height: '100%', borderRadius: 5, backgroundColor: colors.good, width: `${(doneCount / steps.length) * 100}%` }} />
      </View>

      <Col gap={6} style={{ marginHorizontal: -8 }}>
        {steps.map((step, index) => {
          const done = Boolean(data[step.key])
          const isCurrent = step === current
          const words = t.setup.steps[step.key]
          return (
            <Col key={step.key} gap={10} style={{
              borderRadius: 24, padding: 12, backgroundColor: isCurrent ? alpha(colors.warning, 0.6) : undefined,
            }}>
              <Row gap={14} align="flex-start">
                <View style={{
                  width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: done ? colors.good : undefined, borderWidth: done ? 0 : 2.5,
                  borderColor: isCurrent ? colors.foreground : colors.border,
                }}>
                  {done
                    ? <Check size={16} strokeWidth={3} color={colors.primaryForeground} />
                    : <T weight="extrabold" color={isCurrent ? 'foreground' : 'mutedForeground'}>{index + 1}</T>}
                </View>
                <View style={{ flex: 1 }}>
                  <T size="base" weight="bold" color={isCurrent ? 'foreground' : 'mutedForeground'}
                    accessibilityLabel={done ? `${words.title} ${t.common.done}` : words.title}
                    style={done && { textDecorationLine: 'line-through' }}>
                    {words.title}
                  </T>
                  {!done && <T color="mutedForeground">{words.why}</T>}
                </View>
              </Row>
              {isCurrent && <Button onPress={() => router.push(step.path)}>{words.action}</Button>}
            </Col>
          )
        })}
      </Col>
    </Panel>
  )
}
