import { currentLanguage } from '@/i18n/language'
import type { CurrentUser } from '@/lib/auth-api'
import type { Delivery } from '@/lib/deliveries-api'
import type { OrderLine, ProductForecast } from '@/lib/forecasts-api'
import { addDays, daysUntil, today } from '@/lib/format'
import type { Batch } from '@/lib/inventory-api'
import type { Product, ProductUnit } from '@/lib/products-api'
import type { BriefingNote } from '@/lib/reports-api'
import type { Sale } from '@/lib/sales-api'
import type { Supplier } from '@/lib/suppliers-api'

// Offline demo: invented data in the exact shapes the API returns, the same every day, so every
// screen can be tried without a server. Nothing here is real and nothing can be saved.

const HISTORY = 60
const MODELS = { ml: 'Machine learning', week: 'Average of the last 7 days', weekday: 'Same weekday, last 4 weeks' }
const CREATED = '2026-09-01T08:00:00Z'

const SUPPLIERS: Supplier[] = [
  ['Зелена долина (демо)', 'Мария Демова', '02 000 0001'],
  ['Пекарна Изгрев (демо)', 'Иван Демов', '02 000 0002'],
  ['Ферма Слънце (демо)', 'Елена Демова', '02 000 0003'],
].map(([name, contact, phone], index) => ({
  id: index + 1, name, contact_name: contact, phone, email: null, notes: null, active: true, product_count: 3,
  created_at: CREATED, updated_at: CREATED,
}))

// Name, category, unit, sold a day, in stock, supplier, purchase price, days until it expires.
const GOODS: [string, string, ProductUnit, number, number, number, number, number | null][] = [
  ['Прясно мляко 3% 1 л', 'Млечни', 'pcs', 14, 22, 1, 1.1, 2],
  ['Бял хляб 500 г', 'Хляб', 'pcs', 26, 18, 2, 0.7, 1],
  ['Кисело мляко 3.6% 400 г', 'Млечни', 'pcs', 8, 60, 1, 0.65, 14],
  ['Сирене краве 400 г', 'Млечни', 'pcs', 3, 12, 1, 3.8, 30],
  ['Минерална вода 1.5 л', 'Напитки', 'pcs', 6, 48, 3, 0.35, null],
  ['Банани', 'Плодове и зеленчуци', 'kg', 4.2, 9, 3, 1.2, 4],
  ['Яйца размер M 10 бр.', 'Яйца', 'pcs', 6, 12, 3, 2.1, 12],
  ['Пилешко филе 500 г', 'Месо', 'pcs', 4, 6, 3, 3.2, -1],
]
// Sunday to Saturday: weekends sell more.
const WEEKDAYS = [1.35, 0.85, 0.9, 0.95, 1, 1.15, 1.4]

// The same "random" numbers every time.
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
}

const round = (value: number, unit: ProductUnit) => (unit === 'pcs' ? Math.round(value) : Math.round(value * 10) / 10)
const weekdayOf = (day: string) => {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date).getDay()
}
const cents = (value: number) => value.toFixed(2)

// In-store barcodes (GS1 prefix 200), so they never clash with a real product.
function barcodeOf(id: number): string {
  const body = `20000000000${id}`
  const sum = body.split('').reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0)
  return body + ((10 - (sum % 10)) % 10)
}

const PRODUCTS: Product[] = GOODS.map(([name, category, unit, , stock, supplier, price], index) => ({
  id: index + 1, name, brand: SUPPLIERS[supplier - 1].name.replace(' (демо)', ''), barcode: barcodeOf(index + 1), category, unit,
  purchase_price: cents(price), sale_price: cents(price * 1.45), stock: String(stock),
  supplier: { id: supplier, name: SUPPLIERS[supplier - 1].name, active: true }, active: true, created_at: CREATED, updated_at: CREATED,
}))

// One quantity per finished day, the last one yesterday.
const soldOf = (product: Product): number[] => {
  const random = seeded(product.id * 97)
  const level = GOODS[product.id - 1][3]
  return Array.from({ length: HISTORY }, (_, index) =>
    round(level * WEEKDAYS[weekdayOf(addDays(today(), index - HISTORY))] * (0.75 + random() * 0.5), product.unit))
}

const ref = ({ id, name, barcode, unit }: Product) => ({ id, name, barcode, unit })

function forecastOf(product: Product, horizon: number): ProductForecast {
  const level = GOODS[product.id - 1][3]
  const days = Array.from({ length: horizon }, (_, index) => {
    const day = addDays(today(), index)
    return { day, quantity: (level * WEEKDAYS[weekdayOf(day)]).toFixed(2) }
  })
  const total = days.reduce((sum, { quantity }) => sum + Number(quantity), 0)
  return {
    product: ref(product), history_days: HISTORY, total: cents(total), stock: product.stock,
    shortage: cents(Math.max(0, total - Number(product.stock))), days,
  }
}

function orderOf(product: Product, days: number): OrderLine | null {
  const expected = Number(forecastOf(product, days).total)
  const buffer = expected * 0.15
  const need = expected + buffer - Number(product.stock)
  if (need <= 0) return null
  const order = product.unit === 'pcs' ? Math.ceil(need) : Math.ceil(need * 10) / 10
  return {
    product: ref(product), supplier: product.supplier, expected: expected.toFixed(1), from_stock: Math.min(expected, Number(product.stock)).toFixed(1),
    expiring_unsold: '0.0', left_over: '0.0', on_the_way: '0.0', buffer: buffer.toFixed(3), order: order.toFixed(1),
    unit_cost: product.purchase_price, cost: cents(order * Number(product.purchase_price)),
  }
}

const batches = (): Batch[] => PRODUCTS.map((product, index) => {
  const left = GOODS[index][7]
  const expiry = left === null ? null : addDays(today(), left)
  return {
    id: product.id, product: ref(product), lot_code: index % 2 ? `L-${100 + index}` : null, expiry_date: expiry,
    expiry_status: left === null ? 'none' as const : left < 0 ? 'expired' as const : left <= 7 ? 'expiring' as const : 'fresh' as const,
    received_at: `${addDays(today(), -3)}T08:00:00Z`, received_quantity: product.stock, remaining_quantity: product.stock,
    purchase_price: product.purchase_price,
  }
}).sort((a, b) => (a.expiry_date ?? '9999').localeCompare(b.expiry_date ?? '9999'))

// What the shop sold on one day, all products together.
function dayTotals(day: string) {
  const index = HISTORY + daysUntil(day)
  let revenue = 0
  let cost = 0
  if (index >= 0 && index < HISTORY) {
    for (const product of PRODUCTS) {
      const quantity = soldOf(product)[index]
      revenue += quantity * Number(product.sale_price)
      cost += quantity * Number(product.purchase_price)
    }
  }
  return { day, sales: revenue > 0 ? 18 + (index % 7) : 0, revenue, cost }
}

function daysBetween(from: string | null, to: string | null): string[] {
  const last = to ?? today()
  const days: string[] = []
  for (let day = from ?? addDays(today(), -HISTORY); day <= last && days.length < 400; day = addDays(day, 1)) days.push(day)
  return days
}

function salesList(): Sale[] {
  return Array.from({ length: 12 }, (_, index) => {
    const product = PRODUCTS[index % PRODUCTS.length]
    const quantity = 1 + (index % 3)
    const total = quantity * Number(product.sale_price)
    const cost = quantity * Number(product.purchase_price)
    return {
      id: 1200 - index, sold_at: `${addDays(today(), -1 - Math.floor(index / 4))}T${String(17 - (index % 4) * 2).padStart(2, '0')}:20:00`,
      actor: { full_name: 'Demo Staff' }, total: cents(total), cost: cents(cost), profit: cents(total - cost),
      items: [{
        id: index + 1, product: ref(product), quantity: quantity.toFixed(3), unit_price: product.sale_price, total: cents(total), cost: cents(cost),
        movements: [{
          quantity_delta: (-quantity).toFixed(3),
          batch: { id: product.id, lot_code: null, expiry_date: null, purchase_price: product.purchase_price },
        }],
      }],
    }
  })
}

function deliveries(): Delivery[] {
  return [1, 3].map((supplierId, index) => {
    const product = PRODUCTS[supplierId === 1 ? 0 : 6]
    return {
      id: 2 - index, supplier: { id: supplierId, name: SUPPLIERS[supplierId - 1].name, active: true }, actor: { full_name: 'Demo Owner' },
      status: 'ordered' as const, expected_on: addDays(today(), index === 0 ? 1 : -1), received_at: null, invoice_number: null,
      ordered_total: cents(20 * Number(product.purchase_price)), received_total: null, created_at: `${addDays(today(), -2)}T09:00:00Z`,
      items: [{ id: index + 1, product: ref(product), ordered_quantity: '20.000', unit_cost: product.purchase_price, received_quantity: null, batch: null }],
    }
  })
}

function notes(): BriefingNote[] {
  const note = (fields: Partial<BriefingNote> & Pick<BriefingNote, 'kind' | 'at_stake'>): BriefingNote => ({
    product: null, supplier: null, delivery_id: null, deliveries: null, quantity: null, expected: null, batches: null, day: null,
    delivery_day: null, ...fields,
  })
  return [
    note({ kind: 'late_delivery', at_stake: '42.00', supplier: { name: SUPPLIERS[2].name, phone: SUPPLIERS[2].phone }, delivery_id: 1, deliveries: 1, day: addDays(today(), -1) }),
    note({ kind: 'runs_out', at_stake: '38.10', product: ref(PRODUCTS[1]), quantity: '30', day: addDays(today(), 1) }),
    note({ kind: 'expired', at_stake: '19.20', batches: 1 }),
    note({ kind: 'above_forecast', at_stake: '21.60', product: ref(PRODUCTS[5]), quantity: '36.4', expected: '29.0' }),
  ]
}

const USER = (): CurrentUser => ({
  id: 0, email: 'demo@inventra.example', full_name: 'Demo Owner', role: 'owner',
  permissions: ['sell', 'handle_stock', 'manage_catalog', 'plan', 'see_finances', 'manage_team'],
  store: { id: 0, name: currentLanguage() === 'bg' ? 'Демо магазин (без сървър)' : 'Demo store (offline)', currency: 'EUR' },
})

const page = <Item>(items: Item[], query: URLSearchParams) => {
  const limit = Number(query.get('limit') ?? 50)
  const offset = Number(query.get('offset') ?? 0)
  return { items: items.slice(offset, offset + limit), total: items.length, limit, offset }
}

const topProducts = () => PRODUCTS.map((product) => {
  const quantity = soldOf(product).slice(-30).reduce((sum, value) => sum + value, 0)
  return {
    product: ref(product), quantity: quantity.toFixed(3), revenue: cents(quantity * Number(product.sale_price)),
    profit: cents(quantity * (Number(product.sale_price) - Number(product.purchase_price))),
  }
}).sort((a, b) => Number(b.profit) - Number(a.profit))

function findProducts(query: URLSearchParams): Product[] {
  const search = (query.get('search') ?? '').toLowerCase()
  if (query.get('status') === 'archived') return []
  return PRODUCTS.filter((product) => `${product.name} ${product.barcode}`.toLowerCase().includes(search))
    .sort((a, b) => a.name.localeCompare(b.name))
}

function findBatches(query: URLSearchParams): Batch[] {
  const search = (query.get('search') ?? '').toLowerCase()
  const status = query.get('status') ?? 'in_stock'
  const productId = query.get('product_id')
  return batches().filter((batch) =>
    `${batch.product.name} ${batch.product.barcode}`.toLowerCase().includes(search)
    && (productId === null || batch.product.id === Number(productId))
    && (status === 'all' || status === 'in_stock' || batch.expiry_status === status))
}

function read(path: string, query: URLSearchParams): unknown {
  const from = query.get('date_from')
  const to = query.get('date_to')
  const product = PRODUCTS.find(({ id }) => path === `/products/${id}` || path.startsWith(`/products/${id}/`))

  if (path.startsWith('/products/by-barcode/')) return PRODUCTS.find(({ barcode }) => path.endsWith(`/${barcode}`))
  if (path.endsWith('/story') && product) {
    const sold = soldOf(product)
    return {
      days: Array.from({ length: 7 }, (_, index) => ({
        day: addDays(today(), -1 - index),
        events: [{
          kind: 'sold', at: `${addDays(today(), -1 - index)}T18:00:00`, quantity: String(sold[HISTORY - 1 - index]), sales: 5, reason: null, actor: null,
          supplier: null, delivery_id: null, expiry_date: null, lot_code: null, expected_on: null, status: null,
        }],
      })),
      earlier: null,
      attention: { expired: [], late: [] },
    }
  }
  if (/^\/batches\/\d+\/movements$/.test(path)) return page([], query)

  switch (path) {
    case '/me': return USER()
    case '/store/setup': return { products: true, goods: true, sales: true, suppliers: true, team: true, done: true }
    case '/team': return [{ id: 0, full_name: 'Demo Owner', email: 'demo@inventra.example', role: 'owner', status: 'active', created_at: CREATED }]
    case '/products': return page(findProducts(query), query)
    case '/products/categories': return [...new Set(GOODS.map(([, category]) => category))]
    case '/suppliers': return page(query.get('status') === 'archived' ? [] : SUPPLIERS, query)
    case '/deliveries': return page(deliveries().filter(({ status }) => ['all', status].includes(query.get('status') ?? 'all')), query)
    case '/batches': return page(findBatches(query), query)
    case '/batches/summary': return { stock_value: '214.60', expired_value: '19.20', expired_batches: 1, expiring_batches: 3 }
    case '/forecasts': {
      const horizon = Number(query.get('horizon') ?? 7)
      const items = PRODUCTS.map((item) => forecastOf(item, horizon)).sort((a, b) => Number(b.shortage) - Number(a.shortage))
      return { horizon, method: MODELS.ml, items, not_enough_history: 0 }
    }
    case '/forecasts/accuracy': return {
      chosen: MODELS.ml,
      models: [
        { method: MODELS.weekday, daily_wape: '0.3120', weekly_wape: '0.1480', bias: '-4.20', days: 214, products: 8 },
        { method: MODELS.week, daily_wape: '0.3390', weekly_wape: '0.1710', bias: '6.80', days: 214, products: 8 },
        { method: MODELS.ml, daily_wape: '0.2870', weekly_wape: '0.1260', bias: '-1.30', days: 214, products: 8 },
      ],
    }
    case '/forecasts/orders': {
      const days = Number(query.get('days') ?? 7)
      const items = PRODUCTS.map((item) => orderOf(item, days)).filter((line) => line !== null).sort((a, b) => Number(b.cost) - Number(a.cost))
      return {
        days, method: MODELS.ml, buffer_share: '0.1500', items, products_checked: PRODUCTS.length,
        total_cost: cents(items.reduce((sum, line) => sum + Number(line.cost), 0)),
      }
    }
    case '/sales': return page(from === today() ? [] : salesList(), query)
    case '/sales/daily': return daysBetween(from, to).map(dayTotals).map(({ day, sales, revenue, cost }) => ({
      day, sales, revenue: cents(revenue), cost: cents(cost), profit: cents(revenue - cost),
    }))
    case '/sales/summary': {
      const days = daysBetween(from, to).map(dayTotals)
      const revenue = days.reduce((sum, day) => sum + day.revenue, 0)
      const cost = days.reduce((sum, day) => sum + day.cost, 0)
      return { sales: days.reduce((sum, day) => sum + day.sales, 0), revenue: cents(revenue), cost: cents(cost), profit: cents(revenue - cost) }
    }
    case '/reports/briefing': return { notes: notes(), method: MODELS.ml }
    case '/reports/sales-trend': return query.getAll('product_id').map((id) => {
      const item = PRODUCTS.find((candidate) => candidate.id === Number(id))
      const quantities = item ? soldOf(item).slice(-Number(query.get('days') ?? 14)) : []
      return { product_id: Number(id), quantities: quantities.map(String), total: quantities.reduce((sum, value) => sum + value, 0).toFixed(3) }
    })
    case '/reports/waste': return {
      total: '35.60', reasons: [{ reason: 'expired', value: '28.50', write_offs: 6 }, { reason: 'damaged', value: '7.10', write_offs: 2 }],
    }
    case '/reports/running-out': return PRODUCTS.slice(0, 2).map((item) => ({
      product: ref(item), stock: item.stock, average_daily_sales: String(GOODS[item.id - 1][3]), days_left: (Number(item.stock) / GOODS[item.id - 1][3]).toFixed(1),
    }))
    case '/reports/top-products': return topProducts().slice(0, 5)
    case '/reports/categories': {
      const sums = new Map<string, { revenue: number; profit: number }>()
      for (const line of topProducts()) {
        const category = GOODS[line.product.id - 1][1]
        const sum = sums.get(category) ?? { revenue: 0, profit: 0 }
        sums.set(category, { revenue: sum.revenue + Number(line.revenue), profit: sum.profit + Number(line.profit) })
      }
      return [...sums].map(([category, { revenue, profit }]) => ({ category, revenue: cents(revenue), profit: cents(profit) }))
        .sort((a, b) => Number(b.revenue) - Number(a.revenue))
    }
    case '/reports/expiry-calendar': {
      const value = (batch: Batch) => Number(batch.remaining_quantity) * Number(batch.purchase_price)
      const line = (batch: Batch) => ({
        batch_id: batch.id, product: batch.product, lot_code: batch.lot_code, remaining_quantity: batch.remaining_quantity, value: cents(value(batch)),
      })
      const dated = batches().filter((batch) => batch.expiry_date !== null)
      const days = [...new Set(dated.map((batch) => batch.expiry_date as string))].filter((day) => day >= (from ?? '') && day <= (to ?? '9999'))
        .map((day) => {
          const lines = dated.filter((batch) => batch.expiry_date === day)
          return { day, value: cents(lines.reduce((sum, batch) => sum + value(batch), 0)), batches: lines.map(line) }
        })
      const overdue = dated.filter((batch) => (batch.expiry_date as string) < (from ?? ''))
      return {
        days, total: cents(days.reduce((sum, day) => sum + Number(day.value), 0)), overdue: overdue.map(line),
        overdue_value: cents(overdue.reduce((sum, batch) => sum + value(batch), 0)),
      }
    }
  }
  return product && path === `/products/${product.id}` ? product : undefined
}

type Answer = { data?: unknown; error?: { status: number; code: string; message: string } }

export function demoAnswer(address: string, method: string): Answer {
  const bg = currentLanguage() === 'bg'
  if (method !== 'GET') {
    if (address === '/auth/logout') return {}
    return {
      error: {
        status: 403, code: 'demo_mode',
        message: bg ? 'В демо режим нищо не се записва. Влез в профила си, за да работиш истински.' : 'Nothing is saved in demo mode. Log in to work for real.',
      },
    }
  }
  const [path, query = ''] = address.split('?')
  const data = read(path, new URLSearchParams(query))
  if (data === undefined) return { error: { status: 404, code: 'not_found', message: bg ? 'Няма го в демото.' : 'Not in the demo.' } }
  return { data }
}
