import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { CircleCheck, CirclePlus, Clock, Link as LinkIcon, PackagePlus, ScanLine, Share2, Trash2 } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Image, Linking, Share, View } from 'react-native'

import { useCan } from '@/auth/use-auth'
import { ReceiveForm, ThrowAwayForm } from '@/components/stock-forms'
import { Button } from '@/components/ui/button'
import { Col, Pair, Row } from '@/components/ui/layout'
import { Sheet } from '@/components/ui/sheet'
import { Alert, ErrorAlert, Skeleton } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useLanguage, useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { daysUntil, formatDay, formatMonthDay, formatQuantity } from '@/lib/format'
import { isInStoreCode, lookUpBarcode } from '@/lib/open-food-facts'
import type { Product } from '@/lib/products-api'
import { type Scanned, usualSpelling } from '@/lib/scan-codes'
import { batchesOf, productByBarcode } from '@/lib/stock-actions'
import { ProductFormDialog } from '@/pages/products/product-form-dialog'
import { alpha, RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

type ScannedProduct = Extract<Scanned, { kind: 'product' }>

// The sheet that slides up once a code is read.
export function ScanResult({ scanned, selling, onAgain }: { scanned: Scanned; selling: boolean; onAgain: () => void }) {
  const texts = useMobileTexts()
  if (scanned.kind === 'product') return <ProductResult scanned={scanned} selling={selling} onAgain={onAgain} />
  const link = scanned.kind === 'url'
  const words = link ? scanned.url : scanned.text
  return (
    <Sheet open onClose={onAgain} backdrop={0} title={link ? texts.scan.link : texts.scan.text}>
      <T size="base" selectable>{words}</T>
      <T color="mutedForeground">{link ? texts.scan.linkText : texts.scan.textNote}</T>
      {link && <Button icon={LinkIcon} onPress={() => void Linking.openURL(words).catch(() => undefined)}>{texts.scan.openLink}</Button>}
      <Button variant="secondary" icon={Share2} onPress={() => void Share.share({ message: words }).catch(() => undefined)}>{texts.scan.share}</Button>
      <Button variant="outline" icon={ScanLine} onPress={onAgain}>{texts.scan.another}</Button>
    </Sheet>
  )
}

const sellIt = (product: Product) => router.replace({ pathname: '/sell', params: { productId: String(product.id) } })

function ProductResult({ scanned, selling, onAgain }: { scanned: ScannedProduct; selling: boolean; onAgain: () => void }) {
  const texts = useMobileTexts()
  const can = useCan()
  const [panel, setPanel] = useState<'receive' | 'waste' | undefined>()
  const [done, setDone] = useState<string | undefined>()

  const found = useQuery({
    queryKey: ['products', 'scan', scanned.gtin],
    queryFn: () => productByBarcode(scanned.candidates),
    staleTime: 0,
  })
  const product = found.data
  const batches = useQuery({
    queryKey: ['batches', 'scan', product?.id],
    queryFn: () => batchesOf(product?.id ?? 0),
    enabled: Boolean(product),
  })

  // Scanning from the Sell page hands the product straight back to it.
  useEffect(() => {
    if (selling && product) sellIt(product)
  }, [selling, product])

  if (found.isPending) {
    return (
      <Sheet open onClose={onAgain} backdrop={0} title={texts.scan.looking} subtitle={texts.scan.barcode(scanned.gtin)}>
        <Skeleton height={70} />
      </Sheet>
    )
  }
  if (found.isError) {
    return (
      <Sheet open onClose={onAgain} backdrop={0} title={texts.scan.productBarcode} subtitle={texts.scan.barcode(scanned.gtin)}>
        <ErrorAlert error={found.error} onRetry={() => void found.refetch()} />
        <Button variant="outline" icon={ScanLine} onPress={onAgain}>{texts.scan.another}</Button>
      </Sheet>
    )
  }

  if (!product) {
    return <UnknownProduct barcode={usualSpelling(scanned.candidates)} onAgain={onAgain} onSaved={() => void found.refetch()} />
  }

  const stocked = batches.data ?? []
  // The batch this very item came from, when the code carries its lot or date.
  const match = stocked.find((batch) => scanned.lot && batch.lot_code === scanned.lot)
    ?? stocked.find((batch) => scanned.expiry && batch.expiry_date === scanned.expiry)
  const oldest = stocked.find((batch) => batch.expiry_date)
  const expiry = scanned.expiry ?? oldest?.expiry_date
  const finish = (text: string) => {
    setPanel(undefined)
    setDone(text)
    void found.refetch()
    void batches.refetch()
  }

  return (
    <Sheet open onClose={onAgain} backdrop={0} label={texts.scan.product} title={product.name}
      subtitle={[texts.scan.inStock(formatQuantity(product.stock, product.unit)), product.barcode].filter(Boolean).join(' · ')}>
      {done && <Alert>{done}</Alert>}

      {expiry ? (
        <ExpiryCard day={expiry} label={scanned.expiry ? texts.scan.onPack : texts.scan.oldest} lot={scanned.lot} />
      ) : batches.data && (
        <T color="mutedForeground">{stocked.length > 0 ? texts.scan.noExpiry : texts.scan.noBatches}</T>
      )}

      {panel === 'receive' ? (
        <ReceiveForm product={product} expiry={scanned.expiry} lot={scanned.lot} onCancel={() => setPanel(undefined)} onDone={finish} />
      ) : panel === 'waste' && stocked.length > 0 ? (
        <ThrowAwayForm product={product} batches={match ? [match, ...stocked.filter((batch) => batch !== match)] : stocked}
          onCancel={() => setPanel(undefined)} onDone={finish} />
      ) : (
        <Col gap={10}>
          <Pair>
            {can('sell') && <Button icon={CirclePlus} onPress={() => sellIt(product)}>{texts.scan.sell}</Button>}
            {can('handle_stock') && <Button variant="secondary" icon={PackagePlus} onPress={() => setPanel('receive')}>{texts.scan.receive}</Button>}
          </Pair>
          {can('handle_stock') && stocked.length > 0 && (
            <Button variant="destructive" icon={Trash2} onPress={() => setPanel('waste')}>{texts.scan.throwAway}</Button>
          )}
          <Button variant="ghost" onPress={() => router.replace(`/products/${product.id}`)}>{texts.scan.open}</Button>
        </Col>
      )}
      <Button variant="outline" icon={ScanLine} onPress={onAgain}>{texts.scan.another}</Button>
    </Sheet>
  )
}

// Not in the catalog. An open database may know the name, so it needn't be typed.
function UnknownProduct({ barcode, onAgain, onSaved }: { barcode: string; onAgain: () => void; onSaved: () => void }) {
  const texts = useMobileTexts()
  const can = useCan()
  const colors = useColors()
  const { language } = useLanguage()
  const [adding, setAdding] = useState(false)
  const lookup = useQuery({
    queryKey: ['open-food-facts', barcode, language],
    queryFn: () => lookUpBarcode(barcode, language),
    staleTime: Infinity,
    retry: false,
  })
  const details = lookup.data
  return (
    <>
      <Sheet open onClose={onAgain} backdrop={0} label={texts.scan.productBarcode} title={texts.scan.notFound} subtitle={texts.scan.barcode(barcode)}>
        {lookup.isPending ? <T color="mutedForeground">{texts.scan.searching}</T> : details ? (
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', borderRadius: RADIUS.xl, backgroundColor: colors.background, padding: 14 }}>
            {details.imageUrl && (
              <Image source={{ uri: details.imageUrl }} resizeMode="contain" style={{ width: 64, height: 64, borderRadius: RADIUS.md, backgroundColor: '#ffffff' }} />
            )}
            <Col gap={2} style={{ flex: 1 }}>
              <T size="base" weight="bold">{details.name}</T>
              {(details.brand || details.category) !== '' && <T color="mutedForeground">{[details.brand, details.category].filter(Boolean).join(' · ')}</T>}
              <T size="xs" color="mutedForeground">{texts.scan.foundIn}</T>
            </Col>
          </View>
        ) : <T color="mutedForeground">{isInStoreCode(barcode) ? texts.scan.inStore : texts.scan.unknown}</T>}
        {can('manage_catalog')
          ? <Button icon={CirclePlus} disabled={lookup.isPending} onPress={() => setAdding(true)}>{texts.scan.add}</Button>
          : <T color="mutedForeground">{texts.scan.askOwner}</T>}
        <Button variant="outline" icon={ScanLine} onPress={onAgain}>{texts.scan.another}</Button>
      </Sheet>
      <ProductFormDialog open={adding} onOpenChange={setAdding} onSaved={onSaved}
        start={{ barcode, name: details?.name ?? '', brand: details?.brand ?? '', category: details?.category ?? '' }} />
    </>
  )
}

function ExpiryCard({ day, label, lot }: { day: string; label: string; lot?: string }) {
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const days = daysUntil(day)
  const tone = days <= 0 ? 'destructive' : days <= 2 ? 'warningForeground' : 'good'
  const background = days <= 0 ? alpha(colors.destructive, 0.12) : days <= 2 ? colors.warning : alpha(colors.good, 0.12)
  const Icon = days > 2 ? CircleCheck : Clock
  const words = days < -1 ? t.inventory.expiredAgo(-days)
    : days === -1 ? t.inventory.expiredYesterday
      : days === 0 ? t.inventory.expiresToday
        : days === 1 ? t.inventory.expiresTomorrow
          : texts.scan.goodUntil(formatMonthDay(day))
  return (
    <View style={{ borderRadius: RADIUS.xl, backgroundColor: background, padding: 16, gap: 4 }}>
      <Row gap={10}>
        <Icon size={22} color={colors[tone]} />
        <T size="xl" weight="bold" font="heading" color={tone}>{words}</T>
      </Row>
      <T figures>{label}: {formatDay(day)}{lot ? ` · ${t.inventory.lot} ${lot}` : ''}</T>
      {days < 0 && <T weight="bold" color={tone}>{texts.scan.takeOff}</T>}
      {days >= 0 && days <= 2 && <T weight="bold" color={tone}>{texts.scan.toFront}</T>}
    </View>
  )
}
