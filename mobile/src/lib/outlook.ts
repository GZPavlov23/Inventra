import { coverDays } from '@/lib/cover'
import type { ProductForecast } from '@/lib/forecasts-api'

// A product's coming days, with the weather taken into account if that is switched on.
export type Outlook = {
  daily: number[]
  // What can still be sold: expired goods on the shelf don't count.
  stock: number
  week: number
  shortage: number
  cover: number | null
}

export function outlookOf(item: ProductForecast, adjust: (daily: number[]) => number[]): Outlook {
  const daily = adjust(item.days.map(({ quantity }) => Number(quantity)))
  const stock = Number(item.stock)
  const week = daily.slice(0, 7).reduce((sum, value) => sum + value, 0)
  return { daily, stock, week, shortage: Math.max(0, week - stock), cover: coverDays(stock, daily) }
}
