import { coverDays } from '@/lib/cover'

// Stock that will sit on the shelf far longer than it sells.
export type Overstock = {
  // What is beyond the next 7 days' sales.
  excess: number
  // The price cut to suggest, in percent.
  percent: number
  // The excess at purchase price: the money to lose if it doesn't sell.
  atRisk: number
}

const TOO_MANY_DAYS = 10
const TOO_MANY_WEEKS = 1.5

// The cut grows with the excess: 15% just over the line, 20% from two weeks' worth, 30% from three.
export function overstockOf(stock: number, daily: number[], purchasePrice: number): Overstock | null {
  const week = daily.slice(0, 7).reduce((sum, value) => sum + value, 0)
  const excess = stock - week
  if (stock <= 0 || excess <= 0) return null
  const cover = coverDays(stock, daily)
  const weeks = week > 0 ? stock / week : Infinity
  const lasts = cover ?? daily.length
  if (weeks <= TOO_MANY_WEEKS && lasts <= TOO_MANY_DAYS) return null
  return { excess, percent: weeks >= 3 ? 30 : weeks >= 2 ? 20 : 15, atRisk: excess * purchasePrice }
}
