import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { CircleCheck, Mic, ScanBarcode, ScanLine, ShoppingCart } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'

import { useCan, useCurrentUser } from '@/auth/use-auth'
import { useOpenNewSale } from '@/components/new-sale/new-sale-context'
import { QuantityPicker, readQuantity } from '@/components/quantity-picker'
import { Button, IconButton } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/field'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { LinkRow } from '@/components/ui/link-row'
import { ErrorAlert, ListSkeleton, Total } from '@/components/ui/small'
import { PageTitle, T } from '@/components/ui/text'
import { Toggle } from '@/components/ui/toggle'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { formatMoney, formatQuantity, lineCents } from '@/lib/format'
import { type Product, productsApi } from '@/lib/products-api'
import { salesApi } from '@/lib/sales-api'
import { markSoldOut } from '@/lib/stock-actions'
import { alpha, RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

type Saved = { name: string; text: string }

// Selling is what the shop does most: find it or scan it, say how many, done.
export function SellPage() {
  const texts = useMobileTexts()
  const openNewSale = useOpenNewSale()
  // Set by the scanner.
  const { productId } = useLocalSearchParams<{ productId?: string }>()
  const [product, setProduct] = useState<Product | undefined>()
  const [saved, setSaved] = useState<Saved[]>([])
  const [search, setSearch] = useState('')
  const term = useDebouncedValue(search.trim(), 250)

  const scanned = useQuery({
    queryKey: ['products', 'one', Number(productId)],
    queryFn: () => productsApi.get(Number(productId)),
    enabled: Boolean(productId),
  })
  useEffect(() => {
    if (!productId || !scanned.data) return
    setProduct(scanned.data)
    // Cleared, so coming back to this page later doesn't pick the same product again.
    router.setParams({ productId: undefined })
  }, [productId, scanned.data])

  const products = useQuery({
    queryKey: ['products', 'sell', term],
    queryFn: () => productsApi.list({ search: term, status: 'active', sort: 'name', order: 'asc', limit: 50, offset: 0 }),
    placeholderData: keepPreviousData,
  })

  if (product) {
    return (
      <SellForm key={product.id} product={product} onBack={() => setProduct(undefined)} onSaved={(text) => {
        setSaved((list) => [{ name: product.name, text }, ...list])
        setProduct(undefined)
        setSearch('')
      }} />
    )
  }

  return (
    <>
      <PageTitle title={texts.sell.title} subtitle={texts.sell.subtitle} />
      <Button icon={ScanBarcode} onPress={() => router.push('/till')} style={{ height: 52 }}>{texts.till.title}</Button>
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <SearchInput accessibilityLabel={texts.sell.find} placeholder={texts.sell.find} value={search} onChangeText={setSearch} />
        </View>
        <IconButton icon={ScanLine} variant="primary" size={44} label={texts.tabs.scan}
          onPress={() => router.push({ pathname: '/scan', params: { mode: 'sell' } })} />
      </Row>

      {saved.length > 0 && <SavedList saved={saved} />}
      {scanned.isError && productId && <ErrorAlert error={scanned.error} />}

      {products.isError ? (
        <ErrorAlert error={products.error} onRetry={() => void products.refetch()} />
      ) : products.isPending ? (
        <ListSkeleton />
      ) : (
        <ProductList products={products.data.items} faded={products.isPlaceholderData} onChoose={setProduct} />
      )}

      <Row wrap gap={10}>
        <Button variant="secondary" icon={Mic} onPress={() => router.push('/quick-log')}>{texts.log.open}</Button>
        <Button variant="secondary" icon={ShoppingCart} onPress={openNewSale}>{texts.sell.several}</Button>
      </Row>
    </>
  )
}

function ProductList({ products, faded, onChoose }: { products: Product[]; faded: boolean; onChoose: (product: Product) => void }) {
  const t = useT()
  const texts = useMobileTexts()
  if (products.length === 0) return <T align="center" color="mutedForeground">{t.shared.noProducts}</T>
  return (
    <Panel style={{ opacity: faded ? 0.6 : 1 }}>
      <Divided label={t.products.caption}>
        {products.map((product) => (
          <LinkRow key={product.id} title={product.name} onPress={() => onChoose(product)}
            right={<T color="mutedForeground" figures>{texts.sell.left(formatQuantity(product.stock, product.unit))}</T>} />
        ))}
      </Divided>
    </Panel>
  )
}

function SavedList({ saved }: { saved: Saved[] }) {
  const texts = useMobileTexts()
  const colors = useColors()
  return (
    <View style={{ borderRadius: RADIUS['2xl'], backgroundColor: alpha(colors.good, 0.12), padding: 16, gap: 8 }}>
      <T weight="extrabold" color="good">{texts.sell.session}</T>
      {saved.slice(0, 4).map((entry, index) => (
        <Row key={`${saved.length - index}`} gap={10}>
          <CircleCheck size={17} color={colors.good} />
          <Col style={{ flex: 1 }}>
            <T weight="medium">{entry.name}</T>
            <T color="mutedForeground" figures>{entry.text}</T>
          </Col>
        </Row>
      ))}
    </View>
  )
}

function SellForm({ product, onBack, onSaved }: { product: Product; onBack: () => void; onSaved: (text: string) => void }) {
  const { store } = useCurrentUser()
  const can = useCan()
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const queryClient = useQueryClient()
  const [quantity, setQuantity] = useState('1')
  const [ranOut, setRanOut] = useState(false)
  const amount = readQuantity(quantity, product.unit)
  const words = formatQuantity(amount ?? 0, product.unit)

  const save = useMutation({
    mutationFn: async () => {
      const done: string[] = []
      try {
        if (amount) {
          await salesApi.create({ items: [{ product_id: product.id, quantity, unit_price: product.sale_price }] })
          done.push(texts.sell.sold(words))
          // Already recorded: a second try must not sell it again.
          setQuantity('0')
        }
        if (ranOut) {
          await markSoldOut(product.id, texts.sell.ranOutReason)
          done.push(texts.sell.soldOut)
        }
        return done.join(' · ')
      } catch (error) {
        // The sale may have gone through before marking it as sold out failed.
        if (error instanceof Error && done.length > 0) error.message += texts.sell.partly(done.join(', '))
        throw error
      }
    },
    onSuccess: onSaved,
    onSettled: () => {
      for (const key of ['sales', 'batches', 'products']) void queryClient.invalidateQueries({ queryKey: [key] })
    },
  })

  return (
    <Panel radius="3xl" style={{ padding: 22, gap: 20 }}>
      <Row between align="flex-start">
        <Col gap={2} style={{ flex: 1 }}>
          <T accessibilityRole="header" size="2xl" weight="bold" font="heading">{product.name}</T>
          <T color="mutedForeground" figures>{texts.sell.left(formatQuantity(product.stock, product.unit))}</T>
        </Col>
        <Button variant="outline" size="sm" onPress={onBack}>{texts.sell.change}</Button>
      </Row>

      <Col gap={10}>
        <T weight="medium">{texts.sell.howMuch}</T>
        <QuantityPicker label={texts.sell.howMuch} value={quantity} onChange={(text) => {
          setQuantity(text)
          if (save.isError) save.reset()
        }} unit={product.unit} />
      </Col>

      {can('handle_stock') && (
        <Pressable onPress={() => setRanOut(!ranOut)} accessible={false} style={{
          borderRadius: RADIUS.xl, padding: 14, gap: 6, backgroundColor: ranOut ? alpha(colors.destructive, 0.1) : colors.background,
        }}>
          <Row between>
            <Col style={{ flex: 1 }}>
              <T size="base" weight="bold">{texts.sell.ranOut}</T>
              <T color="mutedForeground">{texts.sell.ranOutHint}</T>
            </Col>
            <Toggle tone="destructive" value={ranOut} onChange={setRanOut} label={texts.sell.ranOut} />
          </Row>
          {ranOut && <T color="destructive">{texts.sell.ranOutNote}</T>}
        </Pressable>
      )}

      <Total strong large label={texts.sell.total} value={formatMoney(lineCents(quantity || '0', product.sale_price) / 100, store.currency)} />
      {save.error && <ErrorAlert error={save.error} />}
      <Button loading={save.isPending} disabled={amount === null || (amount === 0 && !ranOut)} onPress={() => save.mutate()} style={{ height: 52 }}>
        {amount ? texts.sell.save(words) : texts.sell.justSave}
      </Button>
      <Button variant="ghost" onPress={onBack}>{t.common.cancel}</Button>
    </Panel>
  )
}
