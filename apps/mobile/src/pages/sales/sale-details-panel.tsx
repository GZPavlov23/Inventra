import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'

import { useCurrentUser } from '@/auth/use-auth'
import { DetailsPanel } from '@/components/ui/dialog'
import { Col, Divider, Row } from '@/components/ui/layout'
import { Total } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { formatDateTime, formatDay, formatMoney, formatQuantity } from '@/lib/format'
import type { Sale, SaleLine } from '@/lib/sales-api'
import { useColors } from '@/theme/theme-provider'

const TOOTH = 6

// A receipt's torn edge: a row of little teeth.
function TornEdge({ width, bottom }: { width: number; bottom?: boolean }) {
  const colors = useColors()
  const base = bottom ? 0 : TOOTH
  const line = Array.from({ length: Math.ceil(width / (TOOTH * 2)) }, (_, index) => {
    const x = index * TOOTH * 2
    return `L${x + TOOTH} ${TOOTH - base} L${x + TOOTH * 2} ${base}`
  }).join(' ')
  return (
    // Half a pixel of overlap, so no hairline shows between the teeth and the paper.
    <Svg width={width} height={TOOTH} style={bottom ? { marginTop: -0.5 } : { marginBottom: -0.5 }}>
      <Path d={`M0 ${base} ${line} Z`} fill={colors.paper} />
    </Svg>
  )
}

// Laid out like the till receipt the customer took home, so it reads at a glance.
export function SaleDetailsPanel({ sale, currency, onClose }: { sale?: Sale; currency: string; onClose: () => void }) {
  const { store } = useCurrentUser()
  const t = useT()
  const colors = useColors()
  const [width, setWidth] = useState(0)

  return (
    <DetailsPanel open={sale !== undefined} onOpenChange={onClose} hideHeader title={t.sales.saleNumber(sale?.id ?? '')}>
      {sale && (
        <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
          <TornEdge width={width} />
          <View style={{ backgroundColor: colors.paper, paddingHorizontal: 20, paddingVertical: 24 }}>
            <Col gap={2} style={{ alignItems: 'center', marginBottom: 16 }}>
              <T weight="semibold" align="center">{store.name}</T>
              <T size="xs" color="mutedForeground" figures>{t.sales.saleNumber(sale.id)} · {formatDateTime(sale.sold_at)}</T>
              <T size="xs" color="mutedForeground">{sale.actor.full_name}</T>
            </Col>
            <Divider dashed />
            <Col gap={12} style={{ paddingVertical: 16 }}>
              {sale.items.map((line) => <SaleLineRow key={line.id} line={line} currency={currency} />)}
            </Col>
            <Divider dashed />
            <Col gap={4} style={{ paddingTop: 12 }}>
              <Total strong label={t.sales.total} value={formatMoney(sale.total, currency)} />
              <Total label={t.sales.cost} value={formatMoney(sale.cost, currency)} />
              <Total label={t.sales.profit} value={formatMoney(sale.profit, currency)} />
            </Col>
          </View>
          <TornEdge width={width} bottom />
        </View>
      )}
    </DetailsPanel>
  )
}

function SaleLineRow({ line, currency }: { line: SaleLine; currency: string }) {
  const { product } = line
  const t = useT()
  return (
    <Col gap={2}>
      <T weight="medium">{product.name}</T>
      <Row between gap={16}>
        <T color="mutedForeground" figures>{formatQuantity(line.quantity, product.unit)} × {formatMoney(line.unit_price, currency)}</T>
        <T weight="medium" figures>{formatMoney(line.total, currency)}</T>
      </Row>
      {line.movements.map(({ quantity_delta: delta, batch }) => (
        <T key={batch.id} size="xs" color="mutedForeground">
          {t.sales.fromBatch(formatQuantity(-Number(delta), product.unit))}
          {batch.expiry_date ? t.sales.expiring(formatDay(batch.expiry_date)) : t.sales.noExpiry}
          {batch.lot_code && t.sales.lot(batch.lot_code)}
        </T>
      ))}
    </Col>
  )
}
