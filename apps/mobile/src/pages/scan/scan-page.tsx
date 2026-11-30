import { CameraView, useCameraPermissions } from 'expo-camera'
import { router, useLocalSearchParams } from 'expo-router'
import { type LucideIcon, ScanLine, X, Zap } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { Linking, Pressable, StyleSheet, Vibration, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { T } from '@/components/ui/text'
import { useMobileTexts } from '@/i18n/mobile-texts'
import { parseScan, type Scanned } from '@/lib/scan-codes'
import { ScanResult } from '@/pages/scan/scan-result'

// Everything shop goods and their labels use. QR and DataMatrix can carry expiry dates.
const CODES = ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr', 'datamatrix', 'code128', 'itf14'] as const
const CORNER = { position: 'absolute', width: 30, height: 30, borderColor: '#ffffff' } as const

export function ScanPage() {
  const texts = useMobileTexts()
  const insets = useSafeAreaInsets()
  const selling = useLocalSearchParams<{ mode?: string }>().mode === 'sell'
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [typing, setTyping] = useState(false)
  const [typed, setTyped] = useState('')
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
    setTyped('')
    locked.current = false
  }
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const looking = !scanned && !typing

  return (
    <View style={{ flex: 1, backgroundColor: '#14110e' }}>
      {permission?.granted && (
        <CameraView style={StyleSheet.absoluteFill} facing="back" active={looking} enableTorch={torch && looking}
          barcodeScannerSettings={{ barcodeTypes: [...CODES] }} onBarcodeScanned={looking ? ({ data }) => accept(data) : undefined} />
      )}

      {permission?.granted ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: 22, pointerEvents: 'none' }]}>
          <View style={{ width: 270, height: 200 }}>
            <View style={[CORNER, { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 22 }]} />
            <View style={[CORNER, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 22 }]} />
            <View style={[CORNER, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 22 }]} />
            <View style={[CORNER, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 22 }]} />
          </View>
          <T size="base" weight="bold" style={{ color: '#ffffff' }}>{texts.scan.hint}</T>
        </View>
      ) : permission && (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28 }}>
          <ScanLine size={44} color="#f2b134" />
          <T size="2xl" weight="bold" font="heading" align="center" style={{ color: '#f3e9da' }}>{texts.scan.allowTitle}</T>
          <T size="base" align="center" style={{ color: '#b8ac9b' }}>{texts.scan.allowText}</T>
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8, maxWidth: 360, width: '100%', marginHorizontal: 'auto' }}>
            <Button variant="solidSignal" onPress={() => void (permission.canAskAgain ? requestPermission() : Linking.openSettings())}>
              {permission.canAskAgain ? texts.scan.allow : texts.scan.openSettings}
            </Button>
          </View>
        </View>
      )}

      <View style={{
        position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <Round icon={X} label={texts.scan.title} onPress={close} />
        <T size="md" weight="bold" style={{ color: '#ffffff' }}>{selling ? texts.scan.titleSell : texts.scan.title}</T>
        <Round icon={Zap} label={texts.scan.light} active={torch} onPress={() => setTorch(!torch)} />
      </View>

      {looking && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 24, alignItems: 'center' }}>
          <Pressable onPress={() => setTyping(true)} accessibilityRole="button"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)', borderRadius: 999, paddingHorizontal: 20, paddingVertical: 13 }}>
            <T weight="bold" style={{ color: '#ffffff' }}>{texts.scan.type}</T>
          </Pressable>
        </View>
      )}

      <Sheet open={typing} onClose={() => setTyping(false)} title={texts.scan.typeTitle}>
        <Input autoFocus keyboardType="number-pad" autoCapitalize="none" autoCorrect={false} placeholder={texts.scan.typePlaceholder}
          accessibilityLabel={texts.scan.typeTitle} value={typed} onChangeText={setTyped} returnKeyType="search" onSubmitEditing={() => accept(typed)} />
        <Button disabled={typed.trim() === ''} onPress={() => accept(typed)}>{texts.scan.lookUp}</Button>
      </Sheet>

      {scanned && <ScanResult scanned={scanned} selling={selling} onAgain={again} />}
    </View>
  )
}

function Round({ icon: Icon, label, onPress, active }: { icon: LucideIcon; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} hitSlop={8}
      style={{
        width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
        backgroundColor: active ? '#ffffff' : 'rgba(0, 0, 0, 0.5)',
      }}>
      <Icon size={20} color={active ? '#1f1b17' : '#ffffff'} />
    </Pressable>
  )
}
