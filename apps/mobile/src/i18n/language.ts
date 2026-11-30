import { bg } from '@/i18n/bg'
import { en, type Messages } from '@/i18n/en'
import { getItem, setItem } from '@/lib/storage'

// The app's language: Bulgarian unless the person chose English, kept on this phone only.

export type Language = 'bg' | 'en'

const LANGUAGE_KEY = 'inventra-language'
const MESSAGES: Record<Language, Messages> = { bg, en }
// For dates and numbers: "20 ноември", "1 582,01 €" against "November 20", "€1,582.01".
const LOCALES: Record<Language, string> = { bg: 'bg-BG', en: 'en-US' }

export const readLanguage = (): Language => (getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'bg')
export const saveLanguage = (language: Language) => setItem(LANGUAGE_KEY, language)

// The language in use, for the formatting helpers in lib/format.ts, which aren't components and
// so can't ask React. The provider keeps it in step.
let current: Language = 'bg'

export function setCurrentLanguage(language: Language) {
  current = language
}

export const currentLanguage = () => current
export const currentLocale = () => LOCALES[current]
export const currentMessages = () => MESSAGES[current]
export const messagesFor = (language: Language) => MESSAGES[language]
