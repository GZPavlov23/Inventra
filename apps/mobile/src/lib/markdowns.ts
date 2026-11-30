import type { Product } from '@/lib/products-api'
import { readForStore, writeForStore } from '@/lib/store-storage'

// Sales started from the app. The API has one sale price per product and no notion of a sale, so
// the old price is remembered here, to be put back when the sale ends.

export type Markdown = { originalPrice: string; salePrice: string; percent: number }

const NAME = 'markdowns'
type All = Record<string, Markdown>

// The sale a product is on. If its price was changed since, by hand or on the website, the sale is
// over: putting the remembered price back would undo that change.
export function saleOf(product: Product, storeId: number): Markdown | null {
  const found = readForStore<All>(NAME, storeId, {})[product.id]
  return found && Number(found.salePrice) === Number(product.sale_price) ? found : null
}

export function rememberSale(productId: number, storeId: number, sale: Markdown | null) {
  const all = { ...readForStore<All>(NAME, storeId, {}) }
  if (sale) all[productId] = sale
  else delete all[productId]
  writeForStore(NAME, storeId, all)
}
