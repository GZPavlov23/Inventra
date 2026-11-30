import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import * as SMS from 'expo-sms'
import { Check, MessageSquare } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { useCan, useCurrentUser } from '@/auth/use-auth'
import { QuantityPicker, readQuantity } from '@/components/quantity-picker'
import { Button } from '@/components/ui/button'
import { FormField, Input, NumberInput } from '@/components/ui/field'
import { Col, Row } from '@/components/ui/layout'
import { Tabs } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { Alert, Badge, ErrorAlert, Skeleton } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { toApiError } from '@/lib/api'
import { formatMoney, formatQuantity } from '@/lib/format'
import { productsApi, type ProductUnit } from '@/lib/products-api'
import { addQuote, quotesFor, winners } from '@/lib/quotes'
import { type Supplier, suppliersApi } from '@/lib/suppliers-api'
import { RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

export type ToBuy = {
  product: { id: number; name: string; barcode: string | null; unit: ProductUnit }
  // How many to start with.
  quantity: number
  // The supplier set on the product, if the page already knows; looked up otherwise.
  supplierId?: number | null
}

// The order to start with: what is missing, rounded up, at least one.
export function roundUp(missing: number, unit: ProductUnit): number {
  // Adding up decimals leaves crumbs (3.0000000000000004), which mustn't become a whole piece.
  const clean = Math.round(missing * 1000) / 1000
  return Math.max(1, unit === 'pcs' ? Math.ceil(clean) : Math.ceil(clean * 10) / 10)
}

// Buy: how many, from whom, and a ready-made text message in the phone's own messages app, either
// an order or a question about the price. Nothing is sent until the person presses send there too.
export function BuySheet({ item, onClose, onOrdered }: { item: ToBuy | undefined; onClose: () => void; onOrdered?: () => void }) {
  const texts = useMobileTexts()
  return (
    <Sheet open={item !== undefined} onClose={onClose} label={texts.buy.title} title={item?.product.name ?? ''}
      subtitle={item?.product.barcode ? texts.scan.barcode(item.product.barcode) : undefined}>
      {item && <BuyForm key={item.product.id} item={item} onClose={onClose} onOrdered={onOrdered} />}
    </Sheet>
  )
}

function BuyForm({ item: { product, quantity: suggested, supplierId: known }, onClose, onOrdered }: {
  item: ToBuy
  onClose: () => void
  onOrdered?: () => void
}) {
  const { store } = useCurrentUser()
  const can = useCan()
  const t = useT()
  const texts = useMobileTexts()
  const colors = useColors()
  const [mode, setMode] = useState<'order' | 'quote'>('order')
  const [quantity, setQuantity] = useState(String(suggested))
  // Until something is ticked by hand: an order goes to the usual supplier and nobody else, since
  // three texts are three orders. A question about the price may go to everyone.
  const [ticked, setTicked] = useState<Set<number> | null>(null)
  const [editing, setEditing] = useState<number | undefined>()
  const [logging, setLogging] = useState<number | undefined>()
  const [quotes, setQuotes] = useState(() => quotesFor(product.id, store.id))
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | undefined>()
  const [sending, setSending] = useState(false)

  const query = useQuery({ queryKey: ['suppliers', 'choices'], queryFn: suppliersApi.choices })
  const details = useQuery({
    queryKey: ['products', 'one', product.id],
    queryFn: () => productsApi.get(product.id),
    enabled: known === undefined,
  })
  const supplierId = known === undefined ? details.data?.supplier?.id : known
  const suppliers = [...(query.data?.items ?? [])].sort(
    (a, b) => Number(b.id === supplierId) - Number(a.id === supplierId) || a.name.localeCompare(b.name))
  const reachable = suppliers.filter(({ phone }) => phone)
  const usual = reachable.find(({ id }) => id === supplierId)
  const chosen = ticked ?? new Set(mode === 'quote' ? reachable.map(({ id }) => id) : usual ? [usual.id] : [])
  const recipients = reachable.filter(({ id }) => chosen.has(id))
  const amount = readQuantity(quantity, product.unit)
  const write = mode === 'quote' ? texts.buy.ask : texts.buy.order
  const message = write(store.name, product.name, product.barcode, formatQuantity(amount ?? 0, product.unit))
  const { cheapest, fastest } = winners(quotes)

  const toggle = (id: number) => {
    const next = new Set(chosen)
    if (!next.delete(id)) next.add(id)
    setTicked(next)
    setNotice(undefined)
  }

  const send = async () => {
    if (recipients.length === 0) {
      setNotice({ text: texts.buy.chooseOne, bad: true })
      return
    }
    setSending(true)
    let sent = 0
    try {
      if (!(await SMS.isAvailableAsync())) {
        await Clipboard.setStringAsync(message)
        toast.success(texts.buy.copied)
        if (mode === 'order') onClose()
        return
      }
      // A message of their own for each: in a shared one they would see each other's numbers.
      let sure = true
      for (const { phone } of recipients) {
        const { result } = await SMS.sendSMSAsync([(phone ?? '').replace(/[^\d+]/g, '')], message)
        if (result === 'cancelled') break
        sent++
        // Android never says whether the message really went out.
        if (result !== 'sent') sure = false
      }
      if (sent < recipients.length) {
        setNotice({ text: sent === 0 ? texts.buy.notSent : texts.buy.someSent(sent, recipients.length), bad: true })
      } else if (mode === 'quote') {
        setNotice({ text: texts.buy.asked })
      } else {
        toast.success(sure ? texts.buy.sent : texts.buy.handedOver)
        onOrdered?.()
        onClose()
      }
    } catch (error) {
      setNotice({ text: toApiError(error).message, bad: true })
    } finally {
      // Whoever already has the message isn't asked again by a second press.
      if (sent > 0) setTicked(new Set(recipients.slice(sent).map(({ id }) => id)))
      setSending(false)
    }
  }

  return (
    <>
      <Tabs inset={0} value={mode} onChange={(next) => {
        setMode(next)
        setTicked(null)
        setNotice(undefined)
        setLogging(undefined)
      }} options={[{ value: 'order', label: texts.buy.orderNow }, { value: 'quote', label: texts.buy.askPrice }]} />
      <FormField label={mode === 'quote' ? texts.buy.aboutHowMany : texts.buy.howMany}>
        <QuantityPicker label={t.shared.quantity} value={quantity} onChange={setQuantity} unit={product.unit} />
      </FormField>

      <Col gap={8}>
        <Row between>
          <T weight="medium">{texts.buy.sendTo}</T>
          <T color="mutedForeground">{texts.buy.selected(recipients.length)}</T>
        </Row>
        {query.isError && <ErrorAlert error={query.error} onRetry={() => void query.refetch()} />}
        {(query.isPending || details.isLoading) && <Skeleton height={56} />}
        {query.data && suppliers.length === 0 && <T color="mutedForeground">{texts.buy.noSuppliers}</T>}
        {!details.isLoading && suppliers.map((supplier) => {
          const on = chosen.has(supplier.id) && Boolean(supplier.phone)
          const quote = quotes.get(supplier.id)
          return (
            <View key={supplier.id} style={{ borderRadius: RADIUS.lg, backgroundColor: on ? colors.secondary : colors.background, padding: 12, gap: 10 }}>
              <Pressable onPress={() => toggle(supplier.id)} disabled={!supplier.phone} accessibilityRole="checkbox"
                accessibilityLabel={supplier.name} accessibilityState={{ checked: on, disabled: !supplier.phone }}>
                <Row gap={12}>
                  <View style={{
                    width: 24, height: 24, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
                    borderColor: on ? colors.primary : colors.input, backgroundColor: on ? colors.primary : 'transparent', opacity: supplier.phone ? 1 : 0.4,
                  }}>
                    {on && <Check size={15} strokeWidth={3.2} color={colors.primaryForeground} />}
                  </View>
                  <Col gap={4} style={{ flex: 1 }}>
                    <T weight="bold">{supplier.name}</T>
                    <T color="mutedForeground" figures>{supplier.phone ?? texts.buy.noPhone}</T>
                    {quote && <T figures>{texts.buy.quoted(formatMoney(quote.unitPrice, store.currency), quote.hours)}</T>}
                  </Col>
                  <Col gap={4} style={{ alignItems: 'flex-end' }}>
                    {supplier.id === supplierId && <Badge tone="outline">{texts.buy.usual}</Badge>}
                    {supplier.id === cheapest && <Badge tone="good">{texts.buy.cheapest}</Badge>}
                    {supplier.id === fastest && <Badge tone="warning">{texts.buy.fastest}</Badge>}
                  </Col>
                </Row>
              </Pressable>
              {!supplier.phone && can('manage_catalog') && (editing === supplier.id
                ? <AddPhone supplier={supplier} onDone={() => setEditing(undefined)} />
                : <Button variant="link" style={{ alignSelf: 'flex-start', marginLeft: 36 }} onPress={() => setEditing(supplier.id)}>{texts.buy.addPhone}</Button>)}
              {mode === 'quote' && (logging === supplier.id ? (
                <LogReply onSave={(unitPrice, hours) => {
                  addQuote({ supplierId: supplier.id, productId: product.id, unitPrice, hours }, store.id)
                  setQuotes(quotesFor(product.id, store.id))
                  setLogging(undefined)
                }} />
              ) : (
                <Button variant="link" style={{ alignSelf: 'flex-start', marginLeft: 36 }} label={`${texts.buy.logReply}: ${supplier.name}`}
                  onPress={() => setLogging(supplier.id)}>{texts.buy.logReply}</Button>
              ))}
            </View>
          )
        })}
      </Col>

      <Col gap={6}>
        <T weight="medium">{texts.buy.message}</T>
        <View style={{ borderRadius: RADIUS.lg, backgroundColor: colors.paper, padding: 14 }}><T>{message}</T></View>
        <T size="xs" color="mutedForeground">{recipients.length > 1 ? texts.buy.oneEach : texts.buy.messageNote}</T>
      </Col>

      {notice && <Alert destructive={notice.bad}>{notice.text}</Alert>}
      <Button icon={MessageSquare} loading={sending} disabled={!amount || !query.data} onPress={() => void send()}>
        {mode === 'quote' ? texts.buy.sendAsk(recipients.length) : texts.buy.send(recipients.length)}
      </Button>
    </>
  )
}

// What a supplier answered: the price of one, and how soon.
function LogReply({ onSave }: { onSave: (unitPrice: number, hours: number) => void }) {
  const t = useT()
  const texts = useMobileTexts()
  const [price, setPrice] = useState('')
  const [hours, setHours] = useState('')
  const valid = price.trim() !== '' && Number(price) > 0 && hours.trim() !== '' && Number(hours) >= 0
  return (
    <Row gap={8} align="flex-end" style={{ marginLeft: 36 }}>
      <FormField small label={texts.buy.unitPrice} style={{ flex: 1 }}>
        <NumberInput autoFocus accessibilityLabel={texts.buy.unitPrice} value={price} onChangeText={setPrice} />
      </FormField>
      <FormField small label={texts.buy.hours} style={{ flex: 1 }}>
        <NumberInput accessibilityLabel={texts.buy.hours} value={hours} onChangeText={setHours} />
      </FormField>
      <Button disabled={!valid} onPress={() => onSave(Number(price), Number(hours))}>{t.common.save}</Button>
    </Row>
  )
}

function AddPhone({ supplier, onDone }: { supplier: Supplier; onDone: () => void }) {
  const t = useT()
  const queryClient = useQueryClient()
  const [phone, setPhone] = useState('')
  const save = useMutation({
    mutationFn: () => suppliersApi.update(supplier.id, { phone }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['suppliers'] })
      onDone()
    },
  })
  const error = save.error ? toApiError(save.error) : null
  return (
    <FormField label={t.suppliers.phone} error={error ? (error.fieldErrors.phone ?? error.message) : undefined}>
      <Row gap={8}>
        <Input autoFocus keyboardType="phone-pad" maxLength={32} invalid={Boolean(error)} accessibilityLabel={t.suppliers.phone} style={{ flex: 1 }}
          value={phone} onChangeText={(text) => {
            setPhone(text)
            if (save.isError) save.reset()
          }} />
        <Button loading={save.isPending} disabled={phone.trim() === ''} onPress={() => save.mutate()}>{t.common.save}</Button>
      </Row>
    </FormField>
  )
}
