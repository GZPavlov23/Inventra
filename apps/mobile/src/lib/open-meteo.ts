// Open-Meteo, a free weather service: https://open-meteo.com. It only ever gets the coordinates of
// a town (or a town's name, while searching for it): nothing about the store or the person.

export type Place = { name: string; latitude: number; longitude: number }
export type WeatherDay = { day: string; max: number; min: number; rain: number; code: number }
export type Impact = {
  kind: 'heat' | 'cold' | 'rain' | 'calm'
  // How many days are like that, and the number that says how much: degrees or millimetres.
  days: number
  measure: number
  // The suggested change to what is expected to sell: 15 is +15%.
  percent: number
}

const TIMEOUT_MS = 8_000
export const WEATHER_DAYS = 5

async function ask<Answer>(url: string): Promise<Answer> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`)
    return (await response.json()) as Answer
  } finally {
    clearTimeout(timer)
  }
}

type Daily = {
  time: string[]
  weather_code: number[]
  temperature_2m_max: number[]
  temperature_2m_min: number[]
  precipitation_sum: number[]
}

export async function weatherFor({ latitude, longitude }: Place): Promise<WeatherDay[]> {
  // Two decimals are about a kilometre: the town, not the shop.
  const { daily } = await ask<{ daily: Daily }>(
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(2)}&longitude=${longitude.toFixed(2)}`
    + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=${WEATHER_DAYS}&timezone=auto`)
  return daily.time.map((day, index) => ({
    day,
    max: daily.temperature_2m_max[index] ?? 0,
    min: daily.temperature_2m_min[index] ?? 0,
    rain: daily.precipitation_sum[index] ?? 0,
    code: daily.weather_code[index] ?? 0,
  }))
}

export async function findPlaces(name: string, language: string): Promise<(Place & { country: string })[]> {
  type Result = Place & { admin1?: string; country?: string }
  const { results } = await ask<{ results?: Result[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=${language}&format=json`)
  return (results ?? []).map(({ name: town, admin1, country, latitude, longitude }) => ({
    name: town, latitude, longitude, country: [admin1 === town ? undefined : admin1, country].filter(Boolean).join(', '),
  }))
}

// What the coming days mean for a small shop. Rules of thumb, not a model: heat brings people out
// for drinks and ice cream, days of rain or frost keep them home.
export function impactOf(days: WeatherDay[]): Impact {
  const hot = days.filter(({ max }) => max >= 30).length
  const freezing = days.filter(({ max }) => max <= 0).length
  const wet = days.filter(({ rain }) => rain >= 5).length
  if (hot >= 2) return { kind: 'heat', days: hot, measure: Math.round(Math.max(...days.map(({ max }) => max))), percent: 15 }
  if (freezing >= 2) return { kind: 'cold', days: freezing, measure: Math.round(Math.min(...days.map(({ min }) => min))), percent: -10 }
  if (wet >= 3) return { kind: 'rain', days: wet, measure: Math.round(days.reduce((sum, { rain }) => sum + rain, 0)), percent: -10 }
  return { kind: 'calm', days: days.length, measure: Math.round(Math.max(...days.map(({ max }) => max))), percent: 0 }
}
