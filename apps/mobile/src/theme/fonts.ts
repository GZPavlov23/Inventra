import { Caveat_600SemiBold } from '@expo-google-fonts/caveat/600SemiBold'
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular'
import { Lora_500Medium } from '@expo-google-fonts/lora/500Medium'
import { Lora_600SemiBold } from '@expo-google-fonts/lora/600SemiBold'
import { Lora_700Bold } from '@expo-google-fonts/lora/700Bold'
import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular'
import { Nunito_500Medium } from '@expo-google-fonts/nunito/500Medium'
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold'
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold'
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold'

import SerifBG500 from '../../assets/fonts/InventraSerifBG-500.ttf'
import SerifBG600 from '../../assets/fonts/InventraSerifBG-600.ttf'
import SerifBG700 from '../../assets/fonts/InventraSerifBG-700.ttf'
import { currentLanguage } from '@/i18n/language'

// The website's fonts: a friendly rounded sans for reading, a warm serif for headings, and a hand
// for the odd note in the margin. On a phone every weight is a font of its own.
export const FONT_FILES = {
  'Nunito-400': Nunito_400Regular,
  'Nunito-500': Nunito_500Medium,
  'Nunito-600': Nunito_600SemiBold,
  'Nunito-700': Nunito_700Bold,
  'Nunito-800': Nunito_800ExtraBold,
  'Lora-500': Lora_500Medium,
  'Lora-600': Lora_600SemiBold,
  'Lora-700': Lora_700Bold,
  // Lora with Bulgarian letterforms: see scripts/make_bulgarian_serif.py.
  'SerifBG-500': SerifBG500,
  'SerifBG-600': SerifBG600,
  'SerifBG-700': SerifBG700,
  'Caveat-600': Caveat_600SemiBold,
  'IBMPlexMono-400': IBMPlexMono_400Regular,
}

export type Weight = 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold'
export type FontKind = 'sans' | 'heading' | 'hand' | 'mono'

const NUMBERS = { normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800 }

export function fontFamily(kind: FontKind, weight: Weight): string {
  if (kind === 'hand') return 'Caveat-600'
  if (kind === 'mono') return 'IBMPlexMono-400'
  if (kind === 'heading') {
    return `${currentLanguage() === 'bg' ? 'SerifBG' : 'Lora'}-${Math.min(700, Math.max(500, NUMBERS[weight]))}`
  }
  return `Nunito-${NUMBERS[weight]}`
}
