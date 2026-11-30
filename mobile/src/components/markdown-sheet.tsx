import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Share2, Tag } from 'lucide-react-native'
import { useState } from 'react'
import { Share } from 'react-native'

import { useCan, useCurrentUser } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/field'
import { Row } from '@/components/ui/layout'
import { Tabs } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { Alert, ErrorAlert } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { formatExpected, formatMoney } from '@/lib/format'
import { rememberSale, saleOf } from '@/lib/markdowns'
import type { Overstock } from '@/lib/overstock'
import { type Product, productsApi } from '@/lib/products-api'

const PERCENTS = ['15', '20', '30', '40']

// Starts or ends a sale on one product, by changing its price and remembering the old one.
export function MarkdownSheet({ product, overstock, open, onClose, onStarted }: {
  product: Product | undefined
  overstock?: Overstock | null
  open: boolean
  onClose: () => void
  onStarted?: () => void
}) {
  const texts = useMobileTexts()
  return (
    <Sheet open={open && product !== undefined} onClose={onClose} label={texts.markdown.title} title={product?.name ?? ''}>
      {product && <MarkdownForm key={product.id} product={product} overstock={overstock ?? null} onClose={onClose} onStarted={onStarted} />}
    </Sheet>
  )
}

function MarkdownForm({ product, overstock, onClose, onStarted }: {
  product: Product
  overstock: Overstock | null
  onClose: () => void
  onStarted?: () => void
}) {
  const { store } = useCurrentUser()
  const can = useCan()
  const texts = useMobileTexts()
  const queryClient = useQueryClient()
  const money = (amount: string | number) => formatMoney(amount, store.currency)
  const [percent, setPercent] = useState(String(overstock?.percent ?? 20))
  const [sale, setSale] = useState(() => saleOf(product, store.id))

  // In whole cents, so a price like 1.005 can't round the wrong way.
  const price = (Math.round((Math.round(Number(product.sale_price) * 100) * (100 - Number(percent))) / 100) / 100).toFixed(2)
  const belowCost = Number(price) < Number(product.purchase_price)

  const change = useMutation({
    mutationFn: (next: string) => productsApi.update(product.id, { sale_price: next }),
    onSuccess: (_, next) => {
      const started = sale ? null : { originalPrice: product.sale_price, salePrice: next, percent: Number(percent) }
      rememberSale(product.id, store.id, started)
      setSale(started)
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      if (started) onStarted?.()
      else onClose()
    },
  })

  if (sale) {
    return (
      <>
        <Alert>{texts.markdown.onSale(sale.percent, money(sale.salePrice), money(sale.originalPrice))}</Alert>
        <T color="mutedForeground">{texts.markdown.label}</T>
        <Button variant="secondary" icon={Share2} onPress={() => void Share.share({
          message: texts.markdown.sign(sale.percent, product.name, money(sale.salePrice), money(sale.originalPrice)),
        }).catch(() => undefined)}>{texts.markdown.share}</Button>
        {change.error && <ErrorAlert error={change.error} />}
        {can('manage_catalog') && (
          <Button variant="outline" loading={change.isPending} onPress={() => change.mutate(sale.originalPrice)}>
            {texts.markdown.end(money(sale.originalPrice))}
          </Button>
        )}
      </>
    )
  }

  return (
    <>
      {overstock && (
        <Alert>{texts.markdown.why(formatExpected(overstock.excess, product.unit), money(overstock.atRisk))}</Alert>
      )}
      <FormField label={texts.markdown.cut} hint={overstock ? texts.markdown.suggested(overstock.percent) : undefined}>
        <Tabs inset={0} value={percent} onChange={setPercent} options={PERCENTS.map((value) => ({ value, label: `${value}%` }))} />
      </FormField>
      <Row gap={12} align="baseline">
        <T size="4xl" weight="bold" font="heading" figures>{money(price)}</T>
        <T size="base" color="mutedForeground" figures style={{ textDecorationLine: 'line-through' }}>{money(product.sale_price)}</T>
      </Row>
      {belowCost && <Alert destructive>{texts.markdown.belowCost(money(product.purchase_price))}</Alert>}
      {change.error && <ErrorAlert error={change.error} />}
      {can('manage_catalog')
        ? <Button icon={Tag} loading={change.isPending} onPress={() => change.mutate(price)}>{texts.markdown.start(Number(percent))}</Button>
        : <T color="mutedForeground">{texts.markdown.askOwner}</T>}
      <T size="xs" color="mutedForeground">{texts.markdown.note}</T>
    </>
  )
}
