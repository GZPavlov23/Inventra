import { useCameraPermissions } from 'expo-camera'
import { router, useLocalSearchParams } from 'expo-router'
import { X, Zap } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { StyleSheet, Vibration, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { CameraPermission, CodeCamera, RoundButton, ScanFrame, TypeCodeButton, TypeCodeSheet } from '@/components/scanner'
import { T } from '@/components/ui/text'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { parseScan, type Scanned } from '@/lib/scan-codes'
import { ScanResult } from '@/pages/scan/scan-result'

export function ScanPage() {
  const texts = useMobileTexts()
  const insets = useSafeAreaInsets()
  const selling = useLocalSearchParams<{ mode?: string }>().mode === 'sell'
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [typing, setTyping] = useState(false)
  const [scanned, setScanned] = useState<Scanned | undefined>()
  // The camera reports the same code many times a second; only the first one counts.
  const locked = useRef(false)

  const accept = (data: string) => {
    if (locked.current || data.trim() === '') return
    locked.current = true
    Vibration.vibrate(30)
    setTyping(false)
    setScanned(parseScan(data))
  }
  const again = () => {
    setScanned(undefined)
    locked.current = false
  }
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const looking = !scanned && !typing

  return (
    <View style={{ flex: 1, backgroundColor: '#14110e' }}>
      {permission?.granted && <CodeCamera active={looking} torch={torch && looking} onCode={looking ? accept : undefined} />}

      {permission?.granted ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: 22, pointerEvents: 'none' }]}>
          <ScanFrame />
          <T size="base" weight="bold" style={{ color: '#ffffff' }}>{texts.scan.hint}</T>
        </View>
      ) : permission && (
        <CameraPermission permission={permission} request={requestPermission} />
      )}

      <View style={{
        position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <RoundButton icon={X} label={texts.scan.title} onPress={close} />
        <T size="md" weight="bold" style={{ color: '#ffffff' }}>{selling ? texts.scan.titleSell : texts.scan.title}</T>
        <RoundButton icon={Zap} label={texts.scan.light} active={torch} onPress={() => setTorch(!torch)} />
      </View>

      {looking && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 24, alignItems: 'center' }}>
          <TypeCodeButton onPress={() => setTyping(true)} />
        </View>
      )}

      <TypeCodeSheet open={typing} onClose={() => setTyping(false)} onCode={accept} />

      {scanned && <ScanResult scanned={scanned} selling={selling} onAgain={again} />}
    </View>
  )
}
