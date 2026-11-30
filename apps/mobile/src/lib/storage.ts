import AsyncStorage from '@react-native-async-storage/async-storage'

// Small choices kept on this phone (language, theme, the folded checklist). Read into memory once
// while the splash screen is up, so the rest of the app can read them without waiting, like the
// website reads localStorage.
const values = new Map<string, string>()

export async function loadStorage() {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith('inventra-'))
    for (const [key, value] of await AsyncStorage.multiGet(keys)) {
      if (value !== null) values.set(key, value)
    }
  } catch {
    // Nothing remembered: the app starts with its defaults.
  }
}

export const getItem = (key: string) => values.get(key) ?? null

export function setItem(key: string, value: string) {
  values.set(key, value)
  // Not saved is fine: it still holds until the app is closed.
  AsyncStorage.setItem(key, value).catch(() => undefined)
}

export function removeItem(key: string) {
  values.delete(key)
  AsyncStorage.removeItem(key).catch(() => undefined)
}
