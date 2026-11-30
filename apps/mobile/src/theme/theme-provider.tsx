import { createContext, type ReactNode, useContext, useMemo, useState } from 'react'
import { useColorScheme } from 'react-native'

import { getItem, removeItem, setItem } from '@/lib/storage'
import { type Colors, PALETTES } from '@/theme/colors'

// Light, dark, or whatever the phone is set to. The choice is kept on this phone only.
export type ThemeChoice = 'system' | 'light' | 'dark'

const KEY = 'inventra-theme'

type ThemeValue = { colors: Colors; dark: boolean; choice: ThemeChoice; choose: (choice: ThemeChoice) => void }

const ThemeContext = createContext<ThemeValue | null>(null)

function readTheme(): ThemeChoice {
  const saved = getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme()
  const [choice, setChoice] = useState<ThemeChoice>(readTheme)
  const dark = choice === 'dark' || (choice === 'system' && system === 'dark')

  const value = useMemo<ThemeValue>(() => ({
    colors: dark ? PALETTES.dark : PALETTES.light,
    dark,
    choice,
    choose: (next) => {
      if (next === 'system') removeItem(KEY)
      else setItem(KEY, next)
      setChoice(next)
    },
  }), [dark, choice])

  return <ThemeContext value={value}>{children}</ThemeContext>
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (value === null) throw new Error('useTheme must be used inside <ThemeProvider>')
  return value
}
export const useColors = () => useTheme().colors
