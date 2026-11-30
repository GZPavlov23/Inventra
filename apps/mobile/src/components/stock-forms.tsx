import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { View } from 'react-native'

import { QuantityPicker, readQuantity } from '@/components/quantity-picker'
import { Button } from '@/components/ui/button'
import { DateInput, FormField, Input } from '@/components/ui/field'
import { Col, Pair, Row } from '@/components/ui/layout'
import { Select, Tabs } from '@/components/ui/menu'
import { ErrorAlert } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { formatDay, formatQuantity } from '@/lib/format'
import { type Batch, inventoryApi, type WasteReason } from '@/lib/inventory-api'
import type { Product } from '@/lib/products-api'
import { throwAway } from '@/lib/stock-actions'
import { alpha, RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

// The two things done with scanned goods besides selling them.

function Frame({ title, danger, children }: { title: string; danger?: boolean; children: ReactNode }) {
  const colors = useColors()
  return (
    <View style={{
      gap: 14, padding: 16, borderRadius: RADIUS.xl, backgroundColor: danger ? alpha(colors.destructive, 0.1) : colors.background,
    }}>
      <T size="lg" weight="bold" font="heading" color={danger ? 'destructive' : 'foreground'}>{title}</T>
      {children}
    </View>
  )
}

function useRefreshStock() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['batches'] })
    void queryClient.invalidateQueries({ queryKey: ['products'] })
  }
}

// Goods arriving: how many, and the expiry date and lot if known (filled in from a GS1 code).
export function ReceiveForm({ product, expiry, lot, onCancel, onDone }: {
  product: Product
  expiry?: string
  lot?: string
  onCancel: () => void
  onDone: (text: string) => void
}) {
  const t = useT()
  const texts = useMobileTexts()
  const refresh = useRefreshStock()
  const [quantity, setQuantity] = useState('1')
  const [date, setDate] = useState(expiry ?? '')
  const [lotCode, setLotCode] = useState(lot ?? '')
  const amount = readQuantity(quantity, product.unit)
  const words = formatQuantity(amount ?? 0, product.unit)

  const receive = useMutation({
    mutationFn: () => inventoryApi.receive({
      product_id: product.id, quantity, expiry_date: date || null, lot_code: lotCode.trim(), purchase_price: null,
    }),
    onSuccess: () => {
      refresh()
      onDone(date ? texts.stock.receivedUntil(words, formatDay(date)) : texts.stock.received(words))
    },
  })

  return (
    <Frame title={texts.scan.receive}>
      <FormField label={texts.stock.howManyArrived}>
        <QuantityPicker label={t.inventory.quantity} value={quantity} onChange={setQuantity} unit={product.unit} />
      </FormField>
      {(expiry || lot) && <T size="xs" color="mutedForeground">{texts.stock.fromCode}</T>}
      <FormField label={t.inventory.expiryDate} hint={t.inventory.expiryHint}>
        <DateInput label={t.inventory.expiryDate} value={date} onChange={setDate} />
      </FormField>
      <FormField label={t.inventory.lotNumber}>
        <Input maxLength={64} autoCorrect={false} autoCapitalize="characters" accessibilityLabel={t.inventory.lotNumber} value={lotCode} onChangeText={setLotCode} />
      </FormField>
      {receive.error && <ErrorAlert error={receive.error} />}
      <Pair>
        <Button variant="outline" onPress={onCancel}>{t.common.cancel}</Button>
        <Button loading={receive.isPending} disabled={!amount} onPress={() => receive.mutate()}>{texts.stock.addAmount(words)}</Button>
      </Pair>
    </Frame>
  )
}

const REASONS: WasteReason[] = ['expired', 'damaged', 'other']

// Goods thrown away: from which batch, how much of it, and why.
export function ThrowAwayForm({ product, batches, onCancel, onDone }: {
  product: Product
  // With something left in them, the one to start with first.
  batches: Batch[]
  onCancel: () => void
  onDone: (text: string) => void
}) {
  const t = useT()
  const texts = useMobileTexts()
  const refresh = useRefreshStock()
  const [batchId, setBatchId] = useState(batches[0].id)
  const batch = batches.find(({ id }) => id === batchId) ?? batches[0]
  const left = Number(batch.remaining_quantity)
  // An expired batch usually goes as a whole; a damaged item one at a time.
  const start = (from: Batch) => (from.expiry_status === 'expired' ? String(Number(from.remaining_quantity)) : '1')
  const [quantity, setQuantity] = useState(start(batch))
  const [reason, setReason] = useState<WasteReason>(batch.expiry_status === 'expired' ? 'expired' : 'damaged')
  const amount = readQuantity(quantity, product.unit)
  const words = formatQuantity(amount ?? 0, product.unit)

  const waste = useMutation({
    mutationFn: () => throwAway(batch.id, quantity, reason),
    onSuccess: () => {
      refresh()
      onDone(texts.stock.thrown(words))
    },
    onError: refresh,
  })

  return (
    <Frame title={texts.scan.throwAway} danger>
      {batches.length > 1 && (
        <FormField label={texts.stock.batch}>
          <Select value={String(batch.id)} label={texts.stock.batch}
            onChange={(value) => {
              const next = batches.find(({ id }) => id === Number(value)) ?? batch
              setBatchId(next.id)
              setQuantity(start(next))
              setReason(next.expiry_status === 'expired' ? 'expired' : 'damaged')
              if (waste.isError) waste.reset()
            }}
            options={batches.map((item) => ({
              value: String(item.id),
              label: `${item.expiry_date ? formatDay(item.expiry_date) : texts.stock.noDate} · ${formatQuantity(item.remaining_quantity, product.unit)}`,
            }))} />
        </FormField>
      )}
      <FormField label={texts.stock.howMuch}>
        <QuantityPicker tone="destructive" label={t.inventory.quantity} value={quantity} onChange={setQuantity} unit={product.unit} max={left} />
      </FormField>
      <Row between>
        <T color="mutedForeground" figures>{texts.stock.available(formatQuantity(left, product.unit))}</T>
        <Button variant="link" color="destructive" onPress={() => setQuantity(String(left))}>{texts.stock.all}</Button>
      </Row>
      <FormField label={texts.stock.why}>
        <Tabs inset={0} value={reason} onChange={setReason} options={REASONS.map((value) => ({ value, label: t.inventory.reasons[value] }))} />
      </FormField>
      {waste.error && <ErrorAlert error={waste.error} />}
      <Col gap={8}>
        <Button variant="solidDestructive" loading={waste.isPending} disabled={!amount || amount > left} onPress={() => waste.mutate()}>
          {texts.stock.throwAmount(words)}
        </Button>
        <Button variant="outline" onPress={onCancel}>{t.common.cancel}</Button>
      </Col>
    </Frame>
  )
}
