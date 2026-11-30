import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Archive, ArchiveRestore, ArrowLeft, Pencil } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { useCan, useCurrentUser } from '@/auth/use-auth'
import { Col, Panel, Row } from '@/components/ui/layout'
import { RowMenu, Tabs } from '@/components/ui/menu'
import { Badge, ErrorAlert, Skeleton } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { ApiError, toApiError } from '@/lib/api'
import { formatMoney, formatPercent, formatQuantity, marginPercent, markupPercent } from '@/lib/format'
import { type Product, productsApi } from '@/lib/products-api'
import { ProductFormDialog } from '@/pages/products/product-form-dialog'
import { ProductOverview } from '@/pages/products/product-overview'
import { ProductStory } from '@/pages/products/product-story'
import { useColors } from '@/theme/theme-provider'

export function ProductPage() {
  const productId = Number(useLocalSearchParams<{ productId: string }>().productId)
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const [tab, setTab] = useState<'overview' | 'story'>('overview')
  const product = useQuery({
    queryKey: ['products', 'one', productId],
    queryFn: () => productsApi.get(productId),
    enabled: Number.isInteger(productId),
    retry: false,
  })
  const missing = !Number.isInteger(productId) || (product.error instanceof ApiError && product.error.status === 404)

  return (
    <>
      <Pressable onPress={() => router.navigate('/products')} accessibilityRole="link" hitSlop={10} style={{ alignSelf: 'flex-start' }}>
        <Row gap={6}>
          <ArrowLeft size={16} color={colors.mutedForeground} />
          <T weight="bold" color="mutedForeground">{t.story.back}</T>
        </Row>
      </Pressable>

      {missing ? (
        <T size="2xl" weight="semibold" font="heading" align="center">{product.error?.message ?? t.pages.notFoundTitle}</T>
      ) : product.isError ? (
        <ErrorAlert error={product.error} onRetry={() => void product.refetch()} />
      ) : !product.data ? (
        <Skeleton height={200} radius={35} />
      ) : (
        <>
          <ProductCard product={product.data} />
          <Tabs value={tab} onChange={setTab} options={[
            { value: 'overview', label: texts.product.chart },
            { value: 'story', label: texts.product.story },
          ]} />
          {tab === 'overview' ? <ProductOverview product={product.data} /> : <ProductStory item={product.data} />}
        </>
      )}
    </>
  )
}

// What it is, what it costs and how much there is, with editing in the corner.
function ProductCard({ product }: { product: Product }) {
  const { store } = useCurrentUser()
  const can = useCan()
  const t = useT()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const markup = markupPercent(product.purchase_price, product.sale_price)
  const margin = marginPercent(product.purchase_price, product.sale_price)

  const setActive = useMutation({
    mutationFn: (active: boolean) => productsApi.update(product.id, { active }),
    onSuccess: (_, active) => {
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success(active ? t.products.restored(product.name) : t.products.archived(product.name), active ? {} : {
        action: { label: t.products.undo, onClick: () => setActive.mutate(true) },
      })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <Panel radius="3xl" style={{ padding: 22, gap: 14 }} aria-label={t.story.nowLabel}>
      <Row align="flex-start" gap={8}>
        <Col gap={6} style={{ flex: 1 }}>
          <Row gap={8} wrap>
            {product.category && <Badge>{product.category}</Badge>}
            {!product.active && <Badge tone="outline">{t.story.archived}</Badge>}
          </Row>
          <T accessibilityRole="header" size="2xl" weight="bold" font="heading">{product.name}</T>
          <T color="mutedForeground">
            {product.barcode && <T font="mono" color="mutedForeground">{product.barcode}</T>}
            {product.barcode && product.supplier && ' · '}
            {product.supplier?.name}
          </T>
        </Col>
        {can('manage_catalog') && (
          <RowMenu label={t.inventory.actionsFor(product.name)} actions={[
            { icon: Pencil, label: t.products.edit, onPress: () => setEditing(true) },
            product.active
              ? { icon: Archive, label: t.products.archive, onPress: () => setActive.mutate(false) }
              : { icon: ArchiveRestore, label: t.products.restore, onPress: () => setActive.mutate(true) },
          ]} />
        )}
      </Row>
      <Row wrap gap={0} align="flex-start" style={{ rowGap: 12 }}>
        <Fact label={t.story.onShelf} strong>{formatQuantity(product.stock, product.unit)}</Fact>
        <Fact label={t.story.salePrice} strong>{formatMoney(product.sale_price, store.currency)}</Fact>
        <Fact label={t.story.purchasePrice}>{formatMoney(product.purchase_price, store.currency)}</Fact>
        <Fact label={`${t.story.markup} · ${t.story.margin}`}>
          {`${markup === null ? '—' : formatPercent(markup)} · ${margin === null ? '—' : formatPercent(margin)}`}
        </Fact>
      </Row>
      <ProductFormDialog product={product} open={editing} onOpenChange={setEditing} />
    </Panel>
  )
}

function Fact({ label, strong, children }: { label: string; strong?: boolean; children: string }) {
  return (
    <View style={{ width: '50%', paddingRight: 8 }}>
      <T size="xs" weight="bold" color="mutedForeground">{label}</T>
      <T size={strong ? '2xl' : 'base'} weight="bold" font={strong ? 'heading' : 'sans'} figures>{children}</T>
    </View>
  )
}
