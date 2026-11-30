import { router } from 'expo-router'
import { Linking } from 'react-native'

// The inventory, showing only the batches found by this name or barcode.
export const openBatchesOf = (text: string) => router.push({ pathname: '/inventory', params: { q: text } })

export const call = (phone: string) => void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`).catch(() => undefined)
export const writeTo = (email: string) => void Linking.openURL(`mailto:${email}`).catch(() => undefined)
