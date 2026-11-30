import { type ReactNode, useCallback, useMemo, useState } from 'react'
import { useWindowDimensions } from 'react-native'

import { useInkWipe } from '@/i18n/ink-wipe'
import { type Language, messagesFor, readLanguage, saveLanguage, setCurrentLanguage } from '@/i18n/language'
import { LanguageContext } from '@/i18n/language-context'
import { useColors } from '@/theme/theme-provider'

export function LanguageProvider({ children }: { children: ReactNode }) {
  const colors = useColors()
  const { width } = useWindowDimensions()
  const { wipe, draw } = useInkWipe(colors.signal)
  const [language, setLanguage] = useState<Language>(() => {
    const saved = readLanguage()
    setCurrentLanguage(saved)
    return saved
  })

  const switchLanguage = useCallback((origin?: { x: number; y: number }) => {
    const next: Language = language === 'bg' ? 'en' : 'bg'
    wipe(origin ?? { x: width / 2, y: 0 }, () => {
      saveLanguage(next)
      setCurrentLanguage(next)
      setLanguage(next)
    })
  }, [language, wipe, width])

  const value = useMemo(() => ({ language, t: messagesFor(language), switchLanguage }), [language, switchLanguage])
  return <LanguageContext.Provider value={value}>{draw(children)}</LanguageContext.Provider>
}
