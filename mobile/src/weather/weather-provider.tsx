import { useQuery } from '@tanstack/react-query'
import { createContext, type ReactNode, use, useMemo, useState } from 'react'

import { type Impact, impactOf, type Place, WEATHER_DAYS, type WeatherDay, weatherFor } from '@/lib/open-meteo'
import { getItem, removeItem, setItem } from '@/lib/storage'

const KEY = 'inventra-weather'
const FRESH_MS = 60 * 60_000

// No town, no weather: nothing is asked of the weather service until one is chosen in Settings.
type Saved = { place: Place | null; applied: boolean }

type Weather = Saved & {
  days: WeatherDay[] | undefined
  impact: Impact | undefined
  // How much the numbers on screen are changed by, in percent. 0 unless it is switched on.
  percent: number
  // Changes a product's coming days, as far ahead as the weather is known. Only on screen:
  // nothing on the server changes.
  adjust: (daily: number[]) => number[]
  setPlace: (place: Place | null) => void
  setApplied: (applied: boolean) => void
}

const WeatherContext = createContext<Weather | null>(null)

function load(): Saved {
  try {
    return { place: null, applied: false, ...(JSON.parse(getItem(KEY) ?? '{}') as Partial<Saved>) }
  } catch {
    return { place: null, applied: false }
  }
}

export function WeatherProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState(load)
  const { place, applied } = saved
  const { data: days } = useQuery({
    queryKey: ['weather', place?.latitude, place?.longitude],
    queryFn: () => weatherFor(place as Place),
    enabled: place !== null,
    staleTime: FRESH_MS,
    retry: 1,
  })

  const value = useMemo<Weather>(() => {
    const change = (next: Saved) => {
      setSaved(next)
      if (next.place) setItem(KEY, JSON.stringify(next))
      else removeItem(KEY)
    }
    const impact = place && days?.length ? impactOf(days) : undefined
    const percent = applied ? (impact?.percent ?? 0) : 0
    return {
      place, applied, days: place ? days : undefined, impact, percent,
      adjust: (daily) => (percent === 0 ? daily : daily.map((value, index) => (index < WEATHER_DAYS ? value * (1 + percent / 100) : value))),
      setPlace: (next) => change({ place: next, applied: next !== null && applied }),
      setApplied: (next) => change({ place, applied: next }),
    }
  }, [place, applied, days])
  return <WeatherContext value={value}>{children}</WeatherContext>
}

export function useWeather(): Weather {
  const weather = use(WeatherContext)
  if (!weather) throw new Error('useWeather must be used inside WeatherProvider')
  return weather
}
