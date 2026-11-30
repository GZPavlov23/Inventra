import Constants from 'expo-constants'
import { Platform } from 'react-native'

import { getItem, removeItem, setItem } from '@/lib/storage'

const KEY = 'inventra-server'

// A website asks its own address; an app has to be told where the API is.
// 1. EXPO_PUBLIC_API_URL, if set: see .env.example.
// 2. In development, the computer that runs `expo start`, port 8000: a phone can't reach that
//    computer as "localhost", but Expo knows the address the phone loaded the app from.
// 3. Otherwise the live site, which passes /api on to the API.
function suggest(): string {
  const chosen = process.env.EXPO_PUBLIC_API_URL
  if (chosen) return clean(chosen)
  if (__DEV__) {
    const host = Platform.OS === 'web' ? window.location.hostname : Constants.expoConfig?.hostUri?.split(':')[0]
    if (host) return `http://${host}:8000`
  }
  return 'https://inventra.day'
}

// "192.168.1.20:8000 " becomes "http://192.168.1.20:8000".
export function clean(address: string): string {
  const trimmed = address.trim().replace(/\/+$/, '')
  return trimmed === '' || /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
}

export const suggestedServer = () => suggest()
// The address typed in the app wins, and is kept on this phone.
export const serverAddress = () => getItem(KEY) ?? suggest()

export function saveServerAddress(address: string) {
  const next = clean(address)
  if (next === '' || next === suggest()) removeItem(KEY)
  else setItem(KEY, next)
}
