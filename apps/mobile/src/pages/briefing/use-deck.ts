import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { useCan, useCurrentUser } from '@/auth/use-auth'
import { CRITICAL_DAYS } from '@/lib/cover'
import { forecastsApi } from '@/lib/forecasts-api'
import { today } from '@/lib/format'
import { inventoryApi } from '@/lib/inventory-api'
import { saleOf } from '@/lib/markdowns'
import { type Outlook, outlookOf } from '@/lib/outlook'
import { type Overstock, overstockOf } from '@/lib/overstock'
import { type Product, productsApi } from '@/lib/products-api'
import { readForStore, writeForStore } from '@/lib/store-storage'
import { useWeather } from '@/weather/weather-provider'

export type Card = { key: string; product: Product; outlook: Outlook } & ({ kind: 'reorder' } | { kind: 'markdown'; overstock: Overstock })

const NAME = 'briefing-handled'
const MOST = 12
const LARGEST_PAGE = 200
type Handled = { day: string; keys: string[] }

// Today's urgent things, one card each: what is about to run out, and what there is too much of.
// A card that was dealt with or put off stays away until tomorrow.
export function useDeck() {
  const { store } = useCurrentUser()
  const plan = useCan()('plan')
  const { adjust } = useWeather()
  const products = useQuery({
    queryKey: ['products', 'deck'],
    queryFn: () => productsApi.list({ search: '', status: 'active', sort: 'name', order: 'asc', limit: LARGEST_PAGE, offset: 0 }),
    enabled: plan,
  })
  const forecast = useQuery({ queryKey: ['sales', 'forecast', 14], queryFn: () => forecastsApi.forecast(14), enabled: plan })
  const batches = useQuery({
    queryKey: ['batches', 'deck'],
    queryFn: () => inventoryApi.list({ search: '', status: 'in_stock', limit: LARGEST_PAGE, offset: 0 }),
    enabled: plan,
  })
  const [handled, setHandled] = useState(() => {
    const saved = readForStore<Handled>(NAME, store.id, { day: '', keys: [] })
    return saved.day === today() ? saved.keys : []
  })
  const keep = (keys: string[]) => {
    setHandled(keys)
    writeForStore(NAME, store.id, { day: today(), keys })
  }

  const all: Card[] = []
  if (products.data && forecast.data && batches.data) {
    const forecasts = new Map(forecast.data.items.map((item) => [item.product.id, item]))
    // Too much of something that doesn't expire isn't urgent.
    const expires = new Set(batches.data.items.filter((batch) => batch.expiry_date).map((batch) => batch.product.id))
    const reorder: Card[] = []
    const markdown: (Card & { kind: 'markdown' })[] = []
    for (const product of products.data.items) {
      const item = forecasts.get(product.id)
      if (!item) continue
      const outlook = outlookOf(item, adjust)
      if (outlook.cover !== null && outlook.cover < CRITICAL_DAYS) {
        reorder.push({ key: `reorder-${product.id}`, kind: 'reorder', product, outlook })
      } else if (expires.has(product.id) && !saleOf(product, store.id)) {
        const overstock = overstockOf(outlook.stock, outlook.daily, Number(product.purchase_price))
        if (overstock) markdown.push({ key: `markdown-${product.id}`, kind: 'markdown', product, outlook, overstock })
      }
    }
    reorder.sort((a, b) => (a.outlook.cover ?? 99) - (b.outlook.cover ?? 99))
    markdown.sort((a, b) => b.overstock.atRisk - a.overstock.atRisk)
    all.push(...[...reorder, ...markdown].slice(0, MOST))
  }

  return {
    cards: all.filter(({ key }) => !handled.includes(key)),
    total: all.length,
    isPending: products.isPending || forecast.isPending || batches.isPending,
    error: products.error ?? forecast.error ?? batches.error,
    retry: () => void Promise.all([products.refetch(), forecast.refetch(), batches.refetch()]),
    dismiss: (key: string) => keep([...handled, key]),
    reset: () => keep([]),
  }
}
