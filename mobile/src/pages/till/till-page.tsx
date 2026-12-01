import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import { useCameraPermissions } from 'expo-camera'
import { router } from 'expo-router'
import { Minus, Pencil, Plus, X, Zap } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { BackHandler, ScrollView, StyleSheet, useWindowDimensions, Vibration, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useCurrentUser } from '@/auth/use-auth'
import { linesCents, type ProductLine } from '@/components/product-line-row'
import { readQuantity } from '@/components/quantity-picker'
import { CameraPermission, CodeCamera, RoundButton, ScanFrame, TypeCodeButton, TypeCodeSheet } from '@/components/scanner'
import { Button, IconButton } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { FormField, NumberInput } from '@/components/ui/field'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { FieldButton } from '@/components/ui/menu'
import { Portal } from '@/components/ui/portal'
import { Sheet } from '@/components/ui/sheet'
import { Alert, Total } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { isDemo, toApiError } from '@/lib/api'
import { formatMoney, formatQuantity, lineCents } from '@/lib/format'
import { type Product, productsApi } from '@/lib/products-api'
import { salesApi } from '@/lib/sales-api'
import { parseScan, type Scanned, usualSpelling } from '@/lib/scan-codes'
import { productByBarcode } from '@/lib/stock-actions'
import { addPiece, changeQuantity, EMPTY_CART, lineOf, putProduct, removeProduct, useCart, withFresh } from '@/pages/till/cart'
import { RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

// The camera reports a code in front of it many times a second. It counts again only after being
// out of sight for this long.
const SAME_CODE_MS = 1_500
const SHORT_BUZZ = 30
const LONG_BUZZ = 300
const CAMERA_SHARE = 0.4
// Enough for every amount the API takes; more digits can only be a slip of the finger.
const LONGEST_AMOUNT = 9
const SALE = ['till', 'sale']

// The till covers the whole screen, so it is drawn above the scrolling column that other pages
// live in.
export function TillPage() {
  return <Portal><Till /></Portal>
}

function Till() {
  const { store } = useCurrentUser()
  const texts = useMobileTexts()
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const queryClient = useQueryClient()
  const { cart, current, change } = useCart()
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [typing, setTyping] = useState(false)
  const [clearing, setClearing] = useState(false)
  // Weighed goods waiting for their amount. More than one only if the camera read several before
  // the first answer came.
  const [weighing, setWeighing] = useState<Product[]>([])
  const [looking, setLooking] = useState(0)
  // The same number without waiting for the screen to be drawn.
  const lookups = useRef(0)
  const lastRead = useRef(new Map<string, number>())
  const here = useRef(true)
  const saving = useIsMutating({ mutationKey: SALE }) > 0
  // Asked at the moment of a tap or a scan: the screen may not have been drawn since the first tap.
  const isSaving = () => queryClient.isMutating({ mutationKey: SALE }) > 0

  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])

  // Leaving in the middle of a sale would hide how it ended.
  useEffect(() => {
    if (!saving) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true)
    return () => subscription.remove()
  }, [saving])

  const refuse = (text: string) => {
    Vibration.vibrate(LONG_BUZZ)
    toast.error(text)
  }

  const add = async (scanned: Scanned) => {
    lookups.current++
    setLooking(lookups.current)
    try {
      const product = scanned.kind === 'product' ? await productByBarcode(scanned.candidates) : null
      if (!here.current) return
      if (!product) return refuse(texts.till.notFound)
      if (!product.active) return refuse(texts.till.archived)
      Vibration.vibrate(SHORT_BUZZ)
      if (product.unit === 'pcs') change((now) => addPiece(now, product))
      else setWeighing((queue) => (queue.some(({ id }) => id === product.id) ? queue : [...queue, product]))
    } catch (error) {
      if (here.current) refuse(toApiError(error).message)
    } finally {
      lookups.current--
      setLooking(lookups.current)
    }
  }

  const read = (data: string) => {
    if (data.trim() === '') return
    const scanned = parseScan(data)
    // One product's code has several spellings, and the camera may report either.
    const key = scanned.kind === 'product' ? usualSpelling(scanned.candidates) : data
    const now = Date.now()
    const recent = now - (lastRead.current.get(key) ?? 0) < SAME_CODE_MS
    const paused = typing || clearing || weighing.length > 0 || isSaving()
    // Also while paused, or a product left in front of the camera would start the next cart.
    if (recent || !paused) lastRead.current.set(key, now)
    if (!recent && !paused) void add(scanned)
  }

  const save = useMutation({
    mutationKey: SALE,
    // Only a person may try again: the sale may be recorded even though its answer was lost. And
    // without 'always', a try made offline would wait and go out by itself later.
    retry: false,
    networkMode: 'always',
    mutationFn: async (lines: ProductLine[]) => {
      // The demo refuses to save anything, but the till must be possible to try there.
      if (isDemo()) return linesCents(lines) / 100
      const sale = await salesApi.create({
        items: lines.map(({ product, quantity, unitPrice }) => ({ product_id: product.id, quantity, unit_price: unitPrice })),
      })
      return Number(sale.total)
    },
    onSuccess: (total) => {
      Vibration.vibrate(LONG_BUZZ)
      change(() => EMPTY_CART)
      toast.success(texts.till.recorded(formatMoney(total, store.currency)))
    },
    onError: (error, lines) => {
      const { status, message } = toApiError(error)
      const unsure = status === 0 || status >= 500
      change((now) => ({ ...now, problem: unsure ? { kind: 'unsure' } : { kind: 'refused', text: message } }))
      // Most likely the stock changed, and the rows should show by how much.
      if (!unsure) void refreshProducts(lines)
    },
    onSettled: () => {
      for (const key of ['sales', 'batches', 'products']) void queryClient.invalidateQueries({ queryKey: [key] })
    },
  })

  const refreshProducts = async (lines: ProductLine[]) => {
    const fresh = await Promise.all(lines.map(({ product }) => productsApi.get(product.id).catch(() => product)))
    change((now) => withFresh(now, fresh))
  }

  const finalize = () => {
    // A product still being looked up belongs to this sale too.
    if (isSaving() || lookups.current > 0) return
    const { lines } = current()
    if (lines.length > 0) save.mutate(lines)
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace('/sell'))
  const toWeigh = weighing[0] as Product | undefined
  const weighed = () => setWeighing((queue) => queue.slice(1))

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
      <View style={{ height: Math.round(height * CAMERA_SHARE), backgroundColor: '#14110e', overflow: 'hidden' }}>
        {permission?.granted ? (
          <>
            <CodeCamera active torch={torch} onCode={read} />
            <View style={[StyleSheet.absoluteFill, {
              alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + 52, paddingBottom: 60, pointerEvents: 'none',
            }]}>
              <ScanFrame width={250} height={Math.min(130, Math.round(height * 0.13))} />
            </View>
          </>
        ) : permission && (
          <View style={{ flex: 1, paddingTop: insets.top + 44, paddingBottom: 56 }}>
            <CameraPermission compact permission={permission} request={requestPermission} />
          </View>
        )}

        <View style={{
          position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <RoundButton icon={X} label={texts.till.close} disabled={saving} onPress={close} />
          <T size="md" weight="bold" style={{ color: '#ffffff' }}>{looking > 0 ? texts.scan.looking : texts.till.title}</T>
          <RoundButton icon={Zap} label={texts.scan.light} active={torch} onPress={() => setTorch(!torch)} />
        </View>

        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 10, alignItems: 'center' }}>
          <TypeCodeButton disabled={saving} onPress={() => setTyping(true)} />
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
        {isDemo() && <T size="xs" weight="bold" align="center" color="warningForeground">{texts.demo.banner}</T>}
        <Row between>
          <T accessibilityRole="header" size="xl" weight="bold" font="heading">{texts.till.cart}</T>
          {cart.lines.length > 0 && (
            <Button variant="ghost" size="sm" color="destructive" disabled={saving} onPress={() => setClearing(true)}>{texts.till.clear}</Button>
          )}
        </Row>
        {cart.lines.length === 0 ? (
          <T size="base" align="center" color="mutedForeground" style={{ paddingVertical: 24 }}>{texts.till.empty}</T>
        ) : (
          <Panel style={{ overflow: 'hidden' }}>
            <Divided label={texts.till.cart}>
              {cart.lines.map((line) => (
                <CartRow key={line.product.id} line={line} currency={store.currency} disabled={saving}
                  onStep={(by) => change((now) => changeQuantity(now, line.product.id, by))}
                  onWeigh={() => setWeighing([line.product])}
                  onRemove={() => change((now) => removeProduct(now, line.product.id))} />
              ))}
            </Divided>
          </Panel>
        )}
      </ScrollView>

      <View style={{ backgroundColor: colors.card, borderTopWidth: 1, borderColor: colors.border, paddingBottom: insets.bottom }}>
        <Col gap={10} style={{ width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 12 }}>
          {cart.problem && cart.lines.length > 0 && !saving && (
            <Alert destructive>{cart.problem.kind === 'unsure' ? texts.till.unsure : cart.problem.text}</Alert>
          )}
          <Row between gap={16}>
            <Col style={{ flexShrink: 1 }}>
              <T size="xs" color="mutedForeground">{texts.sell.total}</T>
              <T size="2xl" weight="bold" font="heading" figures numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(linesCents(cart.lines) / 100, store.currency)}
              </T>
            </Col>
            <Button loading={saving} disabled={cart.lines.length === 0 || looking > 0} onPress={finalize} style={{ height: 52, paddingHorizontal: 24 }}>
              {texts.till.finalize}
            </Button>
          </Row>
        </Col>
      </View>

      <TypeCodeSheet open={typing} onClose={() => setTyping(false)} onCode={(code) => {
        setTyping(false)
        // Typing a code is meant, however soon after the last one.
        void add(parseScan(code))
      }} />
      {toWeigh && (
        <WeighSheet key={toWeigh.id} product={toWeigh} inCart={lineOf(cart, toWeigh.id)?.quantity} currency={store.currency} onClose={weighed}
          onSave={(quantity) => {
            change((now) => putProduct(now, toWeigh, quantity))
            weighed()
          }} />
      )}
      <ClearDialog open={clearing} onOpenChange={setClearing} onClear={() => change(() => EMPTY_CART)} />
    </View>
  )
}

function CartRow({ line: { product, quantity, unitPrice }, currency, disabled, onStep, onWeigh, onRemove }: {
  line: ProductLine
  currency: string
  disabled: boolean
  onStep: (by: number) => void
  onWeigh: () => void
  onRemove: () => void
}) {
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  // Only a warning: the server decides, because stock can change while the cart is open.
  const tooMany = Number(quantity) > Number(product.stock)
  return (
    <Col gap={8} style={{ paddingHorizontal: 16, paddingVertical: 12, backgroundColor: tooMany ? colors.warning : undefined }}>
      <Row between align="flex-start">
        <Col style={{ flex: 1, minWidth: 0 }}>
          <T size="base" weight="bold" numberOfLines={2}>{product.name}</T>
          <T size="xs" weight={tooMany ? 'bold' : 'normal'} color={tooMany ? 'warningForeground' : 'mutedForeground'} figures>
            {(tooMany ? texts.till.onlyLeft : texts.sell.left)(formatQuantity(product.stock, product.unit))}
          </T>
        </Col>
        <IconButton icon={X} size={32} label={t.shared.remove(product.name)} disabled={disabled} onPress={onRemove} />
      </Row>
      <Row between>
        {product.unit === 'pcs' ? (
          <Row gap={10}>
            <IconButton icon={Minus} variant="secondary" size={40} label={`${texts.less}: ${product.name}`}
              disabled={disabled || Number(quantity) <= 1} onPress={() => onStep(-1)} />
            <T size="lg" weight="bold" figures align="center" style={{ minWidth: 34 }}
              accessibilityLabel={`${t.shared.quantityOf(product.name)}: ${quantity}`}>{quantity}</T>
            <IconButton icon={Plus} variant="secondary" size={40} label={`${texts.more}: ${product.name}`} disabled={disabled} onPress={() => onStep(1)} />
          </Row>
        ) : (
          <View style={{ width: 130 }}>
            <FieldButton text={formatQuantity(quantity, product.unit)} icon={Pencil} label={t.shared.quantityOf(product.name)}
              disabled={disabled} onPress={onWeigh} />
          </View>
        )}
        <T size="base" weight="bold" figures>{formatMoney(lineCents(quantity, unitPrice) / 100, currency)}</T>
      </Row>
    </Col>
  )
}

// A weighed product needs its weight before it can be in the cart.
function WeighSheet({ product, inCart, currency, onClose, onSave }: {
  product: Product
  // The amount already in the cart, which the new one replaces.
  inCart?: string
  currency: string
  onClose: () => void
  onSave: (quantity: string) => void
}) {
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const [text, setText] = useState(inCart ?? '')
  const amount = readQuantity(text, product.unit)
  // Rounded to thousandths, so the total on screen is for exactly what the server will be told.
  const quantity = String(amount ?? 0)
  const submit = () => {
    if (amount) onSave(quantity)
  }
  return (
    <Sheet open onClose={onClose} dismissable={false} title={product.name} subtitle={texts.sell.left(formatQuantity(product.stock, product.unit))}>
      <FormField label={texts.till.howMuch[product.unit]} hint={inCart === undefined ? undefined : texts.till.inAll}>
        <NumberInput autoFocus selectTextOnFocus maxLength={LONGEST_AMOUNT} accessibilityLabel={t.shared.quantityOf(product.name)}
          value={text} onChangeText={setText} returnKeyType="done" onSubmitEditing={submit}
          style={{ height: 60, fontSize: 28, textAlign: 'center', fontFamily: 'Nunito-700' }} />
      </FormField>
      {amount !== null && amount > Number(product.stock) && (
        <View style={{ borderRadius: RADIUS.lg, backgroundColor: colors.warning, padding: 12 }}>
          <T weight="bold" color="warningForeground" figures>{texts.till.onlyLeft(formatQuantity(product.stock, product.unit))}</T>
        </View>
      )}
      <Total strong large label={texts.sell.total} value={formatMoney(lineCents(quantity, product.sale_price) / 100, currency)} />
      <Button disabled={!amount} onPress={submit} style={{ height: 52 }}>{inCart === undefined ? texts.till.add : t.common.save}</Button>
    </Sheet>
  )
}

function ClearDialog({ open, onOpenChange, onClear }: { open: boolean; onOpenChange: (open: boolean) => void; onClear: () => void }) {
  const t = useT()
  const texts = useMobileTexts()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={texts.till.clearTitle} description={texts.till.clearText} dismissable>
      <DialogFooter>
        <Button variant="outline" onPress={() => onOpenChange(false)}>{t.common.cancel}</Button>
        <Button variant="solidDestructive" onPress={() => {
          onClear()
          onOpenChange(false)
        }}>{texts.till.clear}</Button>
      </DialogFooter>
    </Dialog>
  )
}
