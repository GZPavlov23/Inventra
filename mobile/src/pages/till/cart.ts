import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import type { ProductLine } from '@/components/product-line-row'
import type { Product } from '@/lib/products-api'

// Why the last try to record the cart didn't end in a sale. "unsure": the answer was lost, so the
// sale may be recorded all the same.
export type Problem = { kind: 'refused'; text: string } | { kind: 'unsure' }
export type Cart = { lines: ProductLine[]; problem: Problem | null }

export const EMPTY_CART: Cart = { lines: [], problem: null }
const KEY = ['till', 'cart']

// The cart outlives its screen: after a lost answer the person goes to look in Sales, and must
// find the cart and its warning when they come back. It sits among the server's data because that
// is emptied when someone logs in or out, so nobody inherits another person's cart.
export function useCart() {
  const queryClient = useQueryClient()
  const { data: cart } = useQuery<Cart>({
    queryKey: KEY,
    // Never asked of a server: there is only the cart that is already here.
    queryFn: () => queryClient.getQueryData<Cart>(KEY) ?? EMPTY_CART,
    enabled: false,
    initialData: EMPTY_CART,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  return useMemo(() => ({
    cart,
    // What is in the cart this instant, which a screen drawn a moment ago may not show yet.
    current: () => queryClient.getQueryData<Cart>(KEY) ?? EMPTY_CART,
    change: (next: (cart: Cart) => Cart) => {
      queryClient.setQueryData<Cart>(KEY, (now) => next(now ?? EMPTY_CART))
    },
  }), [cart, queryClient])
}

// A different cart may well be accepted, so a refusal is forgotten. The doubt about an earlier
// sale isn't: it stays until the cart is recorded or emptied.
function withLines(cart: Cart, lines: ProductLine[]): Cart {
  return { lines, problem: cart.problem?.kind === 'unsure' && lines.length > 0 && cart.lines.length > 0 ? cart.problem : null }
}

export const lineOf = (cart: Cart, productId: number) => cart.lines.find(({ product }) => product.id === productId)

// One line per product, the last one touched on top, where the person is looking.
export function putProduct(cart: Cart, product: Product, quantity: string): Cart {
  const others = cart.lines.filter((line) => line.product.id !== product.id)
  return withLines(cart, [{ product, quantity, unitPrice: product.sale_price }, ...others])
}

export function addPiece(cart: Cart, product: Product): Cart {
  return putProduct(cart, product, String(Number(lineOf(cart, product.id)?.quantity ?? 0) + 1))
}

// Stays in its place: the row mustn't move away under a finger that is tapping plus.
export function changeQuantity(cart: Cart, productId: number, by: number): Cart {
  return withLines(cart, cart.lines.map((line) =>
    line.product.id === productId ? { ...line, quantity: String(Math.max(1, Number(line.quantity) + by)) } : line))
}

export function removeProduct(cart: Cart, productId: number): Cart {
  return withLines(cart, cart.lines.filter(({ product }) => product.id !== productId))
}

// The same cart with today's stock and prices.
export function withFresh(cart: Cart, fresh: Product[]): Cart {
  const byId = new Map(fresh.map((product) => [product.id, product]))
  return {
    ...cart,
    lines: cart.lines.map((line) => {
      const product = byId.get(line.product.id)
      return product ? { ...line, product, unitPrice: product.sale_price } : line
    }),
  }
}
