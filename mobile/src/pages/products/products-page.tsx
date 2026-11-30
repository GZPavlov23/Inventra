import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ArrowDown, ArrowUp, Package, Plus, SearchX, SlidersHorizontal } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { useCan } from '@/auth/use-auth'
import { NewRow } from '@/components/new-row'
import { Pagination } from '@/components/pagination'
import { Button, IconButton } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/field'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { LinkRow } from '@/components/ui/link-row'
import { MenuDivider, MenuItem, Popover, Tabs, usePopover } from '@/components/ui/menu'
import { Badge, type BadgeTone, Empty, ErrorAlert, ListSkeleton } from '@/components/ui/small'
import { PageTitle } from '@/components/ui/text'
import { PAGE_SIZE, useListParams, useReturnToLastPage } from '@/hooks/use-list-params'
import { currentLocale } from '@/i18n/language'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { CRITICAL_DAYS, halfDays } from '@/lib/cover'
import { forecastsApi } from '@/lib/forecasts-api'
import { formatQuantity, formatShortage } from '@/lib/format'
import { type Outlook, outlookOf } from '@/lib/outlook'
import { type Product, productsApi, type ProductSort, type ProductStatus, type SortOrder } from '@/lib/products-api'
import { ProductFormDialog } from '@/pages/products/product-form-dialog'
import { useWeather } from '@/weather/weather-provider'

const STATUSES: ProductStatus[] = ['active', 'archived', 'all']
const FILTERS = ['all', 'short', 'critical'] as const
type Filter = (typeof FILTERS)[number]
// What each order is called in the dictionary.
const SORTS = {
  name: 'name', category: 'category', purchase_price: 'purchasePrice', sale_price: 'salePrice', markup: 'markup', margin: 'margin', stock: 'stock',
} as const satisfies Record<ProductSort, string>
const SORT_KEYS = Object.keys(SORTS) as ProductSort[]
// The short and critical products are found among this many, the API's largest page.
const LARGEST_PAGE = 200

const isCritical = ({ cover }: Outlook) => cover !== null && cover < CRITICAL_DAYS

export function ProductsPage() {
  const t = useT()
  const texts = useMobileTexts()
  const can = useCan()
  const plan = can('plan')
  const editable = can('manage_catalog')
  const { params, search, searchInput, setSearchInput, page, updateParams } = useListParams()
  const filter: Filter = (plan && FILTERS.find((value) => value === params.filter)) || 'all'
  const status = STATUSES.find((value) => value === params.status) ?? 'active'
  const sort = SORT_KEYS.find((value) => value === params.sort) ?? 'name'
  const order: SortOrder = params.order === 'desc' ? 'desc' : 'asc'
  const filtered = filter !== 'all'

  const products = useQuery({
    queryKey: ['products', { search, status, sort, order, page, filtered }],
    queryFn: () => productsApi.list({
      search, status, sort, order, limit: filtered ? LARGEST_PAGE : PAGE_SIZE, offset: filtered ? 0 : (page - 1) * PAGE_SIZE,
    }),
    placeholderData: keepPreviousData,
  })
  useReturnToLastPage(products.data, updateParams)
  const forecast = useQuery({
    queryKey: ['sales', 'forecast', 7],
    queryFn: () => forecastsApi.forecast(7),
    enabled: plan,
  })
  const { adjust } = useWeather()
  const forecasts = new Map(forecast.data?.items.map((item) => [item.product.id, item]))

  const rows = (products.data?.items ?? []).map((product) => {
    const item = forecasts.get(product.id)
    return { product, cover: item && outlookOf(item, adjust) }
  })
  // The most urgent first.
  const shown = !filtered ? rows : rows
    .filter(({ cover }) => cover && (filter === 'critical' ? isCritical(cover) : cover.shortage > 0))
    .sort((a, b) => (a.cover?.cover ?? 99) - (b.cover?.cover ?? 99))

  const [adding, setAdding] = useState(false)
  const [justSaved, setJustSaved] = useState<number | undefined>()
  const clearFilters = () => {
    setSearchInput('')
    updateParams({ q: null, status: null, filter: null, page: null })
  }

  return (
    <>
      <Row between align="flex-start">
        <View style={{ flex: 1 }}><PageTitle title={t.nav.products} subtitle={t.products.subtitle} /></View>
        {editable && <IconButton icon={Plus} variant="primary" size={44} label={t.products.add} onPress={() => setAdding(true)} />}
      </Row>

      <Col gap={12}>
        <Row gap={10}>
          <View style={{ flex: 1 }}>
            <SearchInput accessibilityLabel={t.products.searchLabel} placeholder={t.products.searchPlaceholder} value={searchInput} onChangeText={setSearchInput} />
          </View>
          <ListOptions status={status} sort={sort} order={order} onChange={updateParams} />
        </Row>
        {plan && status === 'active' && (
          <Tabs value={filter} onChange={(value) => updateParams({ filter: value === 'all' ? null : value, page: null })}
            options={FILTERS.map((value) => ({ value, label: texts.products.filters[value] }))} />
        )}
      </Col>

      {products.isError ? (
        <ErrorAlert error={products.error} onRetry={() => void products.refetch()} />
      ) : products.isPending || (filtered && forecast.isPending) ? (
        <ListSkeleton />
      ) : shown.length === 0 ? (
        filtered && !search ? (
          <Empty icon={Package} title={texts.products.enough} text={filter === 'critical' ? texts.products.noneCritical : texts.products.noneShort} />
        ) : search || status !== 'active' ? (
          <Empty icon={SearchX} title={t.products.noneFound} text={search ? t.inventory.nothingMatches(search) : t.products.noneInList}>
            <Button variant="outline" onPress={clearFilters}>{t.products.showAllActive}</Button>
          </Empty>
        ) : (
          <Empty icon={Package} title={t.products.noProducts} text={editable ? t.products.addFirst : t.products.ownerAdds}>
            {editable && <Button icon={Plus} onPress={() => setAdding(true)}>{t.products.add}</Button>}
          </Empty>
        )
      ) : (
        <>
          <Panel style={{ opacity: products.isPlaceholderData ? 0.6 : 1 }}>
            <Divided label={t.products.caption}>
              {shown.map(({ product, cover }) => (
                <NewRow key={product.id} isNew={product.id === justSaved}>
                  <LinkRow title={product.name} onPress={() => router.push(`/products/${product.id}`)}
                    subtitle={[formatQuantity(product.stock, product.unit), product.category].filter(Boolean).join(' · ')}
                    right={!product.active ? <Badge tone="outline">{t.products.archivedBadge}</Badge>
                      : plan && forecast.data ? <CoverBadge product={product} cover={cover} /> : undefined} />
                </NewRow>
              ))}
            </Divided>
          </Panel>
          {!filtered && <Pagination page={page} total={products.data.total} onPageChange={(next) => updateParams({ page: next === 1 ? null : String(next) })} />}
        </>
      )}

      <ProductFormDialog open={adding} onOpenChange={setAdding} onSaved={(product) => setJustSaved(product.id)} />
    </>
  )
}

// Whether the stock lasts the week, in a word or two.
function CoverBadge({ product, cover }: { product: Product; cover?: Outlook }) {
  const texts = useMobileTexts()
  const [tone, words]: [BadgeTone, string] = !cover ? ['secondary', texts.products.fresh]
    : isCritical(cover) ? ['destructive', (cover.cover ?? 0) < 0.5 ? texts.products.outToday
      : texts.products.daysLeft(halfDays(cover.cover ?? 0).toLocaleString(currentLocale()))]
      : cover.shortage > 0 ? ['warning', texts.products.short(formatShortage(cover.shortage, product.unit))]
        : ['good', texts.products.enough]
  return <Badge tone={tone}>{words}</Badge>
}

// The order of the list and the archived products: rarely needed, so behind a button.
function ListOptions({ status, sort, order, onChange }: {
  status: ProductStatus
  sort: ProductSort
  order: SortOrder
  onChange: (changes: Record<string, string | null>) => void
}) {
  const t = useT()
  const texts = useMobileTexts()
  const { anchor, box, open, close } = usePopover()
  const choose = (changes: Record<string, string | null>) => {
    close()
    onChange({ ...changes, page: null })
  }
  return (
    <>
      <IconButton ref={anchor} icon={SlidersHorizontal} variant="secondary" size={44} label={texts.sortBy} onPress={open} />
      <Popover box={box} onClose={close} width={240} align="end">
        {STATUSES.map((value) => (
          <MenuItem key={value} checked={value === status} onPress={() => choose({ status: value === 'active' ? null : value, filter: null })}>
            {t.products.statuses[value]}
          </MenuItem>
        ))}
        <MenuDivider />
        {SORT_KEYS.map((value) => (
          <MenuItem key={value} icon={value === sort ? (order === 'asc' ? ArrowUp : ArrowDown) : undefined}
            onPress={() => choose({ sort: value === 'name' ? null : value, order: value === sort && order === 'asc' ? 'desc' : null })}>
            {t.products[SORTS[value]]}
          </MenuItem>
        ))}
      </Popover>
    </>
  )
}
