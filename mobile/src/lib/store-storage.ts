import { isDemo } from '@/lib/api'
import { serverAddress } from '@/lib/api-origin'
import { getItem, setItem } from '@/lib/storage'

// Things the API has no place for (a sale's old price, suppliers' replies, snoozed cards), kept on
// this phone. They are about products and suppliers by number, and those numbers only mean
// something in one store on one server, so each store has its own.

const keyOf = (name: string, storeId: number) => `inventra-${name}:${serverAddress()}:${storeId}`
// The demo remembers nothing for longer than it lasts.
const demo = new Map<string, unknown>()

export function readForStore<Value>(name: string, storeId: number, fallback: Value): Value {
  if (isDemo()) return (demo.get(name) as Value | undefined) ?? fallback
  try {
    const text = getItem(keyOf(name, storeId))
    return text ? (JSON.parse(text) as Value) : fallback
  } catch {
    return fallback
  }
}

export function writeForStore(name: string, storeId: number, value: unknown) {
  if (isDemo()) demo.set(name, value)
  else setItem(keyOf(name, storeId), JSON.stringify(value))
}
