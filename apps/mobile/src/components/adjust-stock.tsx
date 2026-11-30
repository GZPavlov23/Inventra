import { useMutation, useQueryClient } from '@tanstack/react-query'
import { SlidersHorizontal } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { QuantityPicker, readQuantity } from '@/components/quantity-picker'
import { Button } from '@/components/ui/button'
import { Col, Pair, Row } from '@/components/ui/layout'
import { Fold } from '@/components/ui/fold'
import { Alert, ErrorAlert } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { formatChange, formatQuantity } from '@/lib/format'
import type { Product } from '@/lib/products-api'
import { adjustStock } from '@/lib/stock-actions'

// The shelf was counted and the number is off: put it right in one tap.
export function AdjustStock({ product }: { product: Product }) {
  const t = useT()
  const texts = useMobileTexts()
  const queryClient = useQueryClient()
  const [other, setOther] = useState(false)
  const [quantity, setQuantity] = useState('1')
  const stock = Number(product.stock)
  const amount = readQuantity(quantity, product.unit) ?? 0

  const change = useMutation({
    mutationFn: (delta: number) => adjustStock(product.id, delta, texts.adjust.reason),
    onSuccess: () => setOther(false),
    // Also after a failure: a part may have gone through, and the number may be old.
    onSettled: () => Promise.all(['batches', 'products', 'sales'].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  })
  const button = (delta: number) => (
    <View key={delta} style={{ flex: 1 }}>
      <Button variant={delta < 0 ? 'destructive' : 'secondary'} disabled={change.isPending || stock + delta < 0}
        label={formatChange(delta, product.unit)} onPress={() => change.mutate(delta)}>
        {delta > 0 ? `+${delta}` : `−${-delta}`}
      </Button>
    </View>
  )

  return (
    <Fold icon={SlidersHorizontal} title={texts.adjust.title} subtitle={texts.adjust.text}>
      <Row gap={8}>
        {[-1, 1, 10].map(button)}
        <View style={{ flex: 1.3 }}>
          <Button variant="outline" disabled={change.isPending} onPress={() => setOther(!other)}>{texts.adjust.other}</Button>
        </View>
      </Row>
      {other && (
        <Col gap={12}>
          <QuantityPicker label={t.shared.quantity} value={quantity} onChange={setQuantity} unit={product.unit} />
          <Pair>
            <Button variant="destructive" disabled={!amount || amount > stock || change.isPending} onPress={() => change.mutate(-amount)}>
              {texts.adjust.remove(formatQuantity(amount, product.unit))}
            </Button>
            <Button variant="secondary" disabled={!amount || change.isPending} onPress={() => change.mutate(amount)}>
              {texts.adjust.add(formatQuantity(amount, product.unit))}
            </Button>
          </Pair>
        </Col>
      )}
      {change.isSuccess && <Alert>{texts.adjust.done(formatChange(change.variables, product.unit), formatQuantity(product.stock, product.unit))}</Alert>}
      {change.error && <ErrorAlert error={change.error} />}
      <T size="xs" color="mutedForeground">{texts.adjust.note}</T>
    </Fold>
  )
}
