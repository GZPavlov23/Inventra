import { CameraView, type PermissionResponse } from 'expo-camera'
import { type LucideIcon, ScanLine } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, Pressable, StyleSheet, View } from 'react-native'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { T } from '@/components/ui/text'
import { useMobileTexts } from '@/i18n/mobile-texts'

// The parts of a screen that reads codes, shared by the scanner and the till.

// Everything shop goods and their labels use. QR and DataMatrix can carry expiry dates.
const CODES = ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr', 'datamatrix', 'code128', 'itf14'] as const
const CORNER = { position: 'absolute', width: 30, height: 30, borderColor: '#ffffff' } as const

export function CodeCamera({ active, torch, onCode }: { active: boolean; torch: boolean; onCode?: (data: string) => void }) {
  return (
    <CameraView style={StyleSheet.absoluteFill} facing="back" active={active} enableTorch={torch}
      barcodeScannerSettings={{ barcodeTypes: [...CODES] }} onBarcodeScanned={onCode ? ({ data }) => onCode(data) : undefined} />
  )
}

export function ScanFrame({ width = 270, height = 200 }: { width?: number; height?: number }) {
  return (
    <View style={{ width, height }}>
      <View style={[CORNER, { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 22 }]} />
      <View style={[CORNER, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 22 }]} />
      <View style={[CORNER, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 22 }]} />
      <View style={[CORNER, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 22 }]} />
    </View>
  )
}

// Shown in the camera's place while the app may not use it.
export function CameraPermission({ permission, request, compact }: {
  permission: PermissionResponse
  request: () => Promise<PermissionResponse>
  // Where the camera has only a part of the screen.
  compact?: boolean
}) {
  const texts = useMobileTexts()
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: compact ? 8 : 14, padding: compact ? 16 : 28 }}>
      {!compact && <ScanLine size={44} color="#f2b134" />}
      <T size={compact ? 'lg' : '2xl'} weight="bold" font="heading" align="center" style={{ color: '#f3e9da' }}>{texts.scan.allowTitle}</T>
      <T size={compact ? 'xs' : 'base'} align="center" style={{ color: '#b8ac9b' }}>{texts.scan.allowText}</T>
      <View style={{ alignSelf: 'stretch', gap: 10, marginTop: compact ? 0 : 8, maxWidth: 360, width: '100%', marginHorizontal: 'auto' }}>
        <Button variant="solidSignal" onPress={() => void (permission.canAskAgain ? request() : Linking.openSettings())}>
          {permission.canAskAgain ? texts.scan.allow : texts.scan.openSettings}
        </Button>
      </View>
    </View>
  )
}

// A round button that stays readable over the camera's picture.
export function RoundButton({ icon: Icon, label, onPress, active, disabled }: {
  icon: LucideIcon
  label: string
  onPress: () => void
  active?: boolean
  disabled?: boolean
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }} hitSlop={8}
      style={{
        width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
        backgroundColor: active ? '#ffffff' : 'rgba(0, 0, 0, 0.5)', opacity: disabled ? 0.5 : 1,
      }}>
      <Icon size={20} color={active ? '#1f1b17' : '#ffffff'} />
    </Pressable>
  )
}

export function TypeCodeButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  const texts = useMobileTexts()
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)', borderRadius: 999, paddingHorizontal: 20, paddingVertical: 13, opacity: disabled ? 0.5 : 1 }}>
      <T weight="bold" style={{ color: '#ffffff' }}>{texts.scan.type}</T>
    </Pressable>
  )
}

// For a code the camera can't read.
export function TypeCodeSheet({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (code: string) => void }) {
  const texts = useMobileTexts()
  const [typed, setTyped] = useState('')
  const submit = () => {
    if (typed.trim() === '') return
    onCode(typed)
    setTyped('')
  }
  return (
    <Sheet open={open} onClose={onClose} title={texts.scan.typeTitle}>
      <Input autoFocus keyboardType="number-pad" autoCapitalize="none" autoCorrect={false} placeholder={texts.scan.typePlaceholder}
        accessibilityLabel={texts.scan.typeTitle} value={typed} onChangeText={setTyped} returnKeyType="search" onSubmitEditing={submit} />
      <Button disabled={typed.trim() === ''} onPress={submit}>{texts.scan.lookUp}</Button>
    </Sheet>
  )
}
