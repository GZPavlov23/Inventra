import { X } from 'lucide-react-native'
import { View } from 'react-native'

import { IconButton } from '@/components/ui/button'
import { FormField, NumberInput } from '@/components/ui/field'
import { Col, Row } from '@/components/ui/layout'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { formatMoney, lineCents } from '@/lib/format'
import type { Product } from '@/lib/products-api'

export type ProductLine = {
  product: Product
  quantity: string
  unitPrice: string
}

// One product of a sale or an order: how much, at what price, and what that comes to.
export function ProductLineRow({ line, priceLabel, currency, onChange, onRemove }: {
  line: ProductLine
  priceLabel: string
  currency: string
  onChange: (changes: Partial<ProductLine>) => void
  onRemove: () => void
}) {
  const { product, quantity, unitPrice } = line
  const t = useT()

  return (
    <Col gap={8} style={{ paddingVertical: 12 }}>
      <View>
        <T weight="medium" numberOfLines={1}>{product.name}</T>
        <T size="xs" color="mutedForeground">{t.units[product.unit]}</T>
      </View>
      <Row gap={10} align="flex-end">
        <FormField small label={t.shared.quantity} style={{ flex: 1 }}>
          <NumberInput whole={product.unit === 'pcs'} selectTextOnFocus accessibilityLabel={t.shared.quantityOf(product.name)}
            value={quantity} onChangeText={(text) => onChange({ quantity: text })} />
        </FormField>
        <FormField small label={priceLabel} style={{ flex: 1 }}>
          <NumberInput selectTextOnFocus accessibilityLabel={t.shared.fieldOf(priceLabel, product.name)}
            value={unitPrice} onChangeText={(text) => onChange({ unitPrice: text })} />
        </FormField>
        <View style={{ height: 42, minWidth: 66, justifyContent: 'center' }}>
          <T weight="medium" figures align="right">{formatMoney(lineCents(quantity, unitPrice) / 100, currency)}</T>
        </View>
        <View style={{ height: 42, justifyContent: 'center' }}>
          <IconButton icon={X} size={32} label={t.shared.remove(product.name)} onPress={onRemove} />
        </View>
      </Row>
    </Col>
  )
}

// Choosing the same product again means one more of it, not a second line.
export function withProduct(lines: ProductLine[], product: Product, unitPrice: string): ProductLine[] {
  return lines.some((line) => line.product.id === product.id)
    ? lines.map((line) => (line.product.id === product.id ? { ...line, quantity: String(Number(line.quantity) + 1) } : line))
    : [...lines, { product, quantity: '1', unitPrice }]
}

export const linesCents = (lines: ProductLine[]) =>
  lines.reduce((sum, line) => sum + lineCents(line.quantity, line.unitPrice), 0)
