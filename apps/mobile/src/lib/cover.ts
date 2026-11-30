// How long stock lasts at the forecast rate, in days with a fraction: 2.5 means it runs out
// halfway through the third day. null when it lasts past the last forecast day.
export function coverDays(stock: number, daily: number[]): number | null {
  let left = stock
  for (let index = 0; index < daily.length; index++) {
    if (daily[index] > 0 && left < daily[index]) return index + left / daily[index]
    left -= daily[index]
  }
  return null
}

// Stock lasting under this many days is critical.
export const CRITICAL_DAYS = 3

export function coverTone(cover: number | null): 'destructive' | 'warning' | 'good' {
  if (cover !== null && cover < CRITICAL_DAYS) return 'destructive'
  return cover !== null && cover < 7 ? 'warning' : 'good'
}

// To the half day: more would be false precision.
export const halfDays = (cover: number) => Math.round(cover * 2) / 2
