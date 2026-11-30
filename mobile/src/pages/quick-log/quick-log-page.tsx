import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable } from 'react-native'

import { useCan } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { Alert, Badge, type BadgeTone, ErrorAlert } from '@/components/ui/small'
import { PageTitle, T } from '@/components/ui/text'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { isDemo, toApiError } from '@/lib/api'
import type { Permission } from '@/lib/auth-api'
import { formatChange, formatQuantity } from '@/lib/format'
import { inventoryApi } from '@/lib/inventory-api'
import { type Product, productsApi } from '@/lib/products-api'
import { type LogAction, type LogLine, matches, parseLog } from '@/lib/quick-log'
import { salesApi } from '@/lib/sales-api'
import { adjustStock, wasteStock } from '@/lib/stock-actions'
import { useColors } from '@/theme/theme-provider'

const ACTIONS: Record<LogAction, { tone: BadgeTone; requires: Permission }> = {
  receive: { tone: 'good', requires: 'handle_stock' },
  sell: { tone: 'default', requires: 'sell' },
  damaged: { tone: 'destructive', requires: 'handle_stock' },
  expired: { tone: 'destructive', requires: 'handle_stock' },
  waste: { tone: 'destructive', requires: 'handle_stock' },
  adjust: { tone: 'outline', requires: 'handle_stock' },
}

type Outcome = 'saved' | { error: string }
type Ready = { line: LogLine; action: LogAction; product: Product }

// How much the API will be told: thousandths, as it stores them.
const amountOf = (line: LogLine) => String(Math.round(Math.abs(line.quantity) * 1000) / 1000)

async function save({ line, action, product }: Ready, reason: string): Promise<unknown> {
  const quantity = amountOf(line)
  switch (action) {
    case 'receive':
      return inventoryApi.receive({ product_id: product.id, quantity, expiry_date: null, lot_code: '', purchase_price: null })
    case 'sell':
      return salesApi.create({ items: [{ product_id: product.id, quantity, unit_price: product.sale_price }] })
    case 'adjust':
      return adjustStock(product.id, line.quantity, reason)
    default:
      return wasteStock(product.id, Number(quantity), action === 'waste' ? 'other' : action)
  }
}

// One sentence, typed or dictated with the keyboard's microphone, becomes stock changes. Nothing
// is saved until the button is pressed; then each line says how it went.
export function QuickLogPage() {
  const texts = useMobileTexts()
  const can = useCan()
  const colors = useColors()
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [choice, setChoice] = useState<Record<number, number>>({})
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({})
  const [saving, setSaving] = useState(false)
  // Dictation arrives in bursts.
  const settled = useDebouncedValue(text, 250)

  const products = useQuery({
    queryKey: ['products', 'quick-log'],
    queryFn: () => productsApi.list({ search: '', status: 'active', sort: 'name', order: 'asc', limit: 200, offset: 0 }),
  })
  const lines = parseLog(settled).map((line) => ({ line, found: line.action ? matches(line.query, products.data?.items ?? []) : [] }))

  const problemOf = (index: number): string | null => {
    const { line, found } = lines[index]
    if (!line.action) return texts.log.unclear
    if (!can(ACTIONS[line.action].requires)) return texts.log.notAllowed
    const product = found[choice[index] ?? 0]
    if (!product) return products.isPending ? '' : texts.log.noMatch(line.query)
    if (Number(amountOf(line)) === 0) return texts.log.zero
    if (product.unit === 'pcs' && !Number.isInteger(Number(amountOf(line)))) return texts.log.whole
    return null
  }
  const ready = lines.flatMap(({ line, found }, index) => (
    problemOf(index) === null && line.action && outcomes[index] !== 'saved'
      ? [{ index, line, action: line.action, product: found[choice[index] ?? 0] }] : []))
  const typed = text !== settled
  const saved = Object.values(outcomes).filter((outcome) => outcome === 'saved').length

  const change = (next: string) => {
    setText(next)
    setChoice({})
    setOutcomes({})
  }
  const apply = async () => {
    setSaving(true)
    const results = { ...outcomes }
    // One after another: two lines may be about the same product.
    for (const item of ready) {
      try {
        await save(item, texts.adjust.reason)
        results[item.index] = 'saved'
      } catch (error) {
        results[item.index] = { error: toApiError(error).message }
      }
      setOutcomes({ ...results })
    }
    setSaving(false)
    for (const key of ['sales', 'batches', 'products']) void queryClient.invalidateQueries({ queryKey: [key] })
  }

  return (
    <>
      <PageTitle title={texts.log.title} subtitle={texts.log.subtitle} />
      <Col gap={10}>
        {/* Locked once a line is saved: changing the sentence then could save it again. */}
        <Input multiline autoFocus editable={!saving && saved === 0} autoCapitalize="none" autoCorrect={false} accessibilityLabel={texts.log.title}
          placeholder={texts.log.examples[0]} value={text} onChangeText={change} style={{ minHeight: 110 }} />
        <T size="xs" color="mutedForeground">{texts.log.hint}</T>
        {text === '' && (
          <Col gap={8} style={{ alignItems: 'flex-start' }}>
            {texts.log.examples.map((example) => (
              <Button key={example} size="sm" variant="secondary" onPress={() => change(example)}>{example}</Button>
            ))}
          </Col>
        )}
      </Col>

      {products.isError && <ErrorAlert error={products.error} onRetry={() => void products.refetch()} />}
      {isDemo() && <Alert>{texts.demo.banner}</Alert>}

      {lines.length > 0 && (
        <Panel>
          <Divided label={texts.log.title}>
            {lines.map(({ line, found }, index) => {
              const product = found[choice[index] ?? 0]
              const outcome = outcomes[index]
              const problem = problemOf(index)
              const failed = typeof outcome === 'object' ? outcome.error : problem
              const amount = !product ? String(line.quantity)
                : line.action === 'adjust' ? formatChange(line.quantity, product.unit) : formatQuantity(line.quantity, product.unit)
              return (
                <Col key={index} gap={6} style={{ padding: 16 }}>
                  <Row between>
                    {line.action ? (
                      <Row gap={10}>
                        <Badge tone={ACTIONS[line.action].tone}>{texts.log.actions[line.action]}</Badge>
                        <T size="base" weight="extrabold" figures>{amount}</T>
                      </Row>
                    ) : <T weight="bold" style={{ flex: 1 }}>“{line.raw}”</T>}
                    {outcome === 'saved' && <CircleCheck size={20} color={colors.good} accessibilityLabel={texts.log.saved} />}
                    {typeof outcome === 'object' && <CircleAlert size={20} color={colors.destructive} />}
                  </Row>
                  {product && (
                    <Pressable disabled={found.length < 2 || saving || outcome === 'saved'} accessibilityRole="button" accessibilityHint={texts.log.another}
                      onPress={() => {
                        setChoice({ ...choice, [index]: ((choice[index] ?? 0) + 1) % found.length })
                        setOutcomes(({ [index]: _, ...rest }) => rest)
                      }}>
                      <T size="base" weight="medium">{product.name}</T>
                      <T size="xs" color="mutedForeground">“{line.query}”{found.length > 1 && outcome !== 'saved' ? ` · ${texts.log.another}` : ''}</T>
                    </Pressable>
                  )}
                  {failed ? <T color="destructive">{failed}</T> : null}
                </Col>
              )
            })}
          </Divided>
        </Panel>
      )}

      {saved > 0 && !saving && (
        <Alert>{saved === lines.length ? texts.log.allSaved(saved) : texts.log.someSaved(saved, lines.length - saved)}</Alert>
      )}
      <Col gap={10}>
        {ready.length > 0 && (
          <Button loading={saving} disabled={typed} onPress={() => void apply()}>{texts.log.apply(ready.length)}</Button>
        )}
        {saved > 0 && !saving && <Button variant="outline" onPress={() => change('')}>{texts.log.again}</Button>}
      </Col>
    </>
  )
}
