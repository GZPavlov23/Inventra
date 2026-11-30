import { isDemo } from '@/lib/api'

// Open Food Facts: a free, open database of groceries by barcode (https://openfoodfacts.org, data
// under the Open Database Licence). Used only to fill in the form when a scanned barcode isn't in
// the store's catalog. Only the barcode is sent: nothing about the store or the person.

export type FoundProduct = {
  name: string
  brand: string
  category: string
  imageUrl: string | null
}

const FIELDS = 'product_name,product_name_bg,product_name_en,generic_name,brands,categories,quantity,image_front_small_url'
const TIMEOUT_MS = 8_000

// GS1 numbers starting with 2 are for use inside one shop: every shop gives them to its own goods,
// so a worldwide database would name someone else's product.
export const isInStoreCode = (barcode: string) => /^0?2\d{12}$/.test(barcode)

// "en:dairies, Milk" → "dairies"
const first = (list: string | undefined) =>
  list?.split(',').map((part) => part.trim()).find(Boolean)?.replace(/^[a-z]{2}:/, '') ?? ''

type Answer = { status: number; product?: Record<string, string | undefined> }

// The product, or null if the database doesn't know it or can't be reached.
export async function lookUpBarcode(barcode: string, language: string): Promise<FoundProduct | null> {
  if (isDemo() || isInStoreCode(barcode)) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`, { signal: controller.signal })
    if (!response.ok) return null
    const { status, product } = (await response.json()) as Answer
    if (status !== 1 || !product) return null
    const name = [product[`product_name_${language}`], product.product_name, product.product_name_en, product.generic_name]
      .map((text) => text?.trim()).find(Boolean)
    if (!name) return null
    // "400 g ℮": the mark (often typed as a lone "e") only says that the weight is an average.
    const size = product.quantity?.replace(/\s*℮\s*$|\s+e\s*$/u, '').trim()
    return {
      name: (size && !name.toLowerCase().includes(size.toLowerCase()) ? `${name} ${size}` : name).slice(0, 200),
      brand: first(product.brands).slice(0, 100),
      category: first(product.categories).slice(0, 100),
      imageUrl: product.image_front_small_url ?? null,
    }
  } catch {
    return null // Offline, slow or blocked: the form still works by hand.
  } finally {
    clearTimeout(timer)
  }
}
