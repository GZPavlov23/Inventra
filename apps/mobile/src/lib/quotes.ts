import { readForStore, writeForStore } from '@/lib/store-storage'

// What suppliers answered when asked for a price, written down by hand on this phone.

export type Quote = {
  supplierId: number
  productId: number
  unitPrice: number
  // Hours until delivery, as the supplier promised.
  hours: number
  at: number
}

const NAME = 'quotes'
// Older answers say little about today's prices.
const KEEP_MS = 30 * 86_400_000

const load = (storeId: number) =>
  readForStore<Quote[]>(NAME, storeId, []).filter(({ at }) => Date.now() - at < KEEP_MS)

// The latest answer of each supplier about a product.
export function quotesFor(productId: number, storeId: number): Map<number, Quote> {
  const latest = new Map<number, Quote>()
  for (const quote of load(storeId)) {
    if (quote.productId === productId && quote.at >= (latest.get(quote.supplierId)?.at ?? 0)) latest.set(quote.supplierId, quote)
  }
  return latest
}

export function addQuote(quote: Omit<Quote, 'at'>, storeId: number) {
  writeForStore(NAME, storeId, [...load(storeId), { ...quote, at: Date.now() }])
}

// The lowest price and the soonest delivery. With one answer there is nothing to compare.
export function winners(quotes: Map<number, Quote>): { cheapest?: number; fastest?: number } {
  const list = [...quotes.values()]
  if (list.length < 2) return {}
  return {
    cheapest: [...list].sort((a, b) => a.unitPrice - b.unitPrice || a.hours - b.hours)[0].supplierId,
    fastest: [...list].sort((a, b) => a.hours - b.hours || a.unitPrice - b.unitPrice)[0].supplierId,
  }
}
