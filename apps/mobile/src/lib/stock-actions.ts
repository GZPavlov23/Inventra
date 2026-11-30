import { currentLanguage } from '@/i18n/language'
import { ApiError, api } from '@/lib/api'
import { type Batch, type BatchPage, inventoryApi, type WasteReason } from '@/lib/inventory-api'
import type { Product } from '@/lib/products-api'

// What the scanner and the Sell page need on top of the website's API calls.

export async function productByBarcode(candidates: string[]): Promise<Product | null> {
  for (const barcode of candidates) {
    try {
      return await api<Product>(`/products/by-barcode/${encodeURIComponent(barcode)}`)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error
    }
  }
  return null
}

const firstToExpire = (a: Batch, b: Batch) => (a.expiry_date ?? '9999').localeCompare(b.expiry_date ?? '9999')

async function allBatches(productId: number): Promise<Batch[]> {
  return (await api<BatchPage>(`/batches?product_id=${productId}&status=all&limit=200`)).items
}

// A product's batches that still have something in them, the first to expire first.
export async function batchesOf(productId: number): Promise<Batch[]> {
  return (await allBatches(productId)).filter((batch) => Number(batch.remaining_quantity) > 0).sort(firstToExpire)
}

export const throwAway = (batchId: number, quantity: string, reason: WasteReason) =>
  inventoryApi.writeOff(batchId, { quantity, reason })

// "Ran out today": every batch is corrected to zero, so the API knows that sales stopped because
// nothing was left, and doesn't take the day for low demand.
export async function markSoldOut(productId: number, reason: string) {
  for (const batch of await batchesOf(productId)) {
    await inventoryApi.adjust(batch.id, {
      quantity_delta: `-${batch.remaining_quantity}`,
      reason,
      expected_quantity: batch.remaining_quantity,
    })
  }
}

const exact = (value: number) => Math.round(value * 1000) / 1000

// How much to take from each batch, the first to expire first. Refused as a whole when there isn't
// enough, so nothing is taken halfway.
async function spread(productId: number, quantity: number): Promise<{ batch: Batch; take: number }[]> {
  const batches = await batchesOf(productId)
  const available = exact(batches.reduce((sum, batch) => sum + Number(batch.remaining_quantity), 0))
  if (available < quantity) {
    throw new ApiError(409, 'insufficient_stock', currentLanguage() === 'bg' ? `Има само ${available} в наличност` : `Only ${available} in stock`)
  }
  const parts: { batch: Batch; take: number }[] = []
  let left = quantity
  for (const batch of batches) {
    if (left <= 0) break
    const take = Math.min(left, Number(batch.remaining_quantity))
    parts.push({ batch, take: exact(take) })
    left = exact(left - take)
  }
  return parts
}

export async function wasteStock(productId: number, quantity: number, reason: WasteReason) {
  for (const { batch, take } of await spread(productId, quantity)) await throwAway(batch.id, String(take), reason)
}

// Changes a product's stock after a count. The API corrects batches, not products: what is missing
// comes off the batch that expires first, what is extra goes to the newest one still good, or
// becomes a batch of its own if there is none.
export async function adjustStock(productId: number, delta: number, reason: string) {
  if (delta < 0) {
    for (const { batch, take } of await spread(productId, -delta)) {
      await inventoryApi.adjust(batch.id, { quantity_delta: String(-take), reason, expected_quantity: batch.remaining_quantity })
    }
    return
  }
  const good = (await allBatches(productId)).filter((batch) => batch.expiry_status !== 'expired' && Number(batch.remaining_quantity) > 0)
  const newest = good.sort((a, b) => b.received_at.localeCompare(a.received_at))[0] as Batch | undefined
  const quantity = String(exact(delta))
  if (newest) await inventoryApi.adjust(newest.id, { quantity_delta: quantity, reason, expected_quantity: newest.remaining_quantity })
  else await inventoryApi.receive({ product_id: productId, quantity, expiry_date: null, lot_code: '', purchase_price: null })
}
