import { useQuery } from '@tanstack/react-query'
import { type Href, router } from 'expo-router'
import { ArrowRight, Plus } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { Pressable, View } from 'react-native'

import { useCan } from '@/auth/use-auth'
import { SearchInput } from '@/components/ui/field'
import { Col } from '@/components/ui/layout'
import { Badge } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { ALL_NAV_ITEMS } from '@/config/navigation'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { en, type Messages } from '@/i18n/en'
import { useT } from '@/i18n/language-context'
import { daysUntil, formatDay, formatQuantity } from '@/lib/format'
import { inventoryApi } from '@/lib/inventory-api'
import { productsApi } from '@/lib/products-api'
import { RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

const PRODUCTS_SHOWN = 5
const BATCHES_SHOWN = 4

// One box for everything: type a name or a barcode, and go to the product, the batch, the page
// or the action.
export function SearchBox({ close, openNewSale }: { close: () => void; openNewSale: () => void }) {
  const can = useCan()
  const t = useT()
  const colors = useColors()
  const [text, setText] = useState('')
  const search = useDebouncedValue(text.trim(), 200)
  const looking = search.length > 0

  const products = useQuery({
    queryKey: ['products', 'quick-search', search],
    queryFn: () => productsApi.list({ search, status: 'active', sort: 'name', order: 'asc', limit: PRODUCTS_SHOWN, offset: 0 }),
    enabled: looking,
  })
  const batches = useQuery({
    queryKey: ['batches', 'quick-search', search],
    queryFn: () => inventoryApi.list({ search, status: 'in_stock', limit: BATCHES_SHOWN, offset: 0 }),
    enabled: looking && can('handle_stock'),
  })

  const go = (path: string) => {
    close()
    router.push(path as Href)
  }
  const matches = (words: string) => words.toLowerCase().includes(text.trim().toLowerCase())
  // A page is found by its name in the chosen language, and by its English name too.
  const pages = ALL_NAV_ITEMS.filter(
    (item) => (!item.requires || can(item.requires)) && matches(`${t.nav[item.key]} ${en.nav[item.key]}`),
  )
  const sellAction = can('sell') && matches(t.search.saleWords)
  const waiting = text.trim() !== search || (looking && (products.isFetching || batches.isFetching))
  const foundProducts = looking && !waiting ? products.data?.items ?? [] : []
  const foundBatches = looking && !waiting ? batches.data?.items ?? [] : []
  const nothing = !waiting && foundProducts.length + foundBatches.length + pages.length === 0 && !sellAction

  return (
    <Col gap={14}>
      <SearchInput autoFocus maxLength={100} value={text} onChangeText={setText} placeholder={t.search.placeholder} accessibilityLabel={t.search.label} />
      {nothing && <T align="center" color="mutedForeground" style={{ paddingVertical: 16 }}>{t.search.nothingFound(text.trim())}</T>}

      {foundProducts.length > 0 && (
        <Group title={t.search.products}>
          {foundProducts.map((product) => (
            <Item key={product.id} onPress={() => go(`/products/${product.id}`)} title={product.name}
              detail={`${t.search.inStock(formatQuantity(product.stock, product.unit))}${product.barcode ? ` · ${product.barcode}` : ''}`} />
          ))}
        </Group>
      )}

      {foundBatches.length > 0 && (
        <Group title={t.search.batches}>
          {foundBatches.map((batch) => (
            <Item key={batch.id}
              onPress={() => go(`/inventory?q=${encodeURIComponent(batch.product.barcode ?? batch.product.name)}`)}
              title={`${batch.product.name} · ${formatQuantity(batch.remaining_quantity, batch.product.unit)}`}
              detail={batch.expiry_date ? t.search.expires(formatDay(batch.expiry_date)) : t.search.noExpiry}
              right={batch.expiry_status === 'expiring' && batch.expiry_date
                ? <Badge tone="warning">{daysLeft(batch.expiry_date, t)}</Badge> : undefined} />
          ))}
        </Group>
      )}

      {sellAction && (
        <Group title={t.search.actions}>
          <Item left={<Plus size={17} color={colors.mutedForeground} />} title={t.newSale.button} onPress={() => {
            close()
            openNewSale()
          }} />
        </Group>
      )}

      {pages.length > 0 && (
        <Group title={t.search.goTo}>
          {pages.map((item) => (
            <Item key={item.path} left={<item.icon size={17} color={colors.mutedForeground} />} title={t.nav[item.key]}
              right={<ArrowRight size={16} color={colors.mutedForeground} />} onPress={() => go(item.path)} />
          ))}
        </Group>
      )}
    </Col>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <T size="xs" weight="medium" color="mutedForeground" style={{ paddingHorizontal: 8, paddingBottom: 4 }}>{title}</T>
      {children}
    </View>
  )
}

function Item({ left, title, detail, right, onPress }: {
  left?: ReactNode
  title: string
  detail?: string
  right?: ReactNode
  onPress: () => void
}) {
  const colors = useColors()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({
      flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42, paddingHorizontal: 8, paddingVertical: 8,
      borderRadius: RADIUS.md, backgroundColor: pressed ? colors.secondary : 'transparent',
    })}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T weight="bold" numberOfLines={1}>{title}</T>
        {detail && <T size="xs" color="mutedForeground" figures>{detail}</T>}
      </View>
      {right}
    </Pressable>
  )
}

function daysLeft(day: string, t: Messages): string {
  const days = daysUntil(day)
  return days === 0 ? t.search.today : days === 1 ? t.search.tomorrow : t.search.daysLeft(days)
}
