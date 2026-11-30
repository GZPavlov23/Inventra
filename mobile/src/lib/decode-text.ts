// The upper half of Windows-1251, the encoding Excel on a Bulgarian computer often saves in. The
// phone's JavaScript engine can't read it by itself (the website's browser can).
const WINDOWS_1251_80_BF =
  'ЂЃ‚ѓ„…†‡€‰Љ‹ЊЌЋЏђ‘’“”•–—\uFFFD™љ›њќћџ\u00A0ЎўЈ¤Ґ¦§Ё©Є«¬\u00AD®Ї°±Ііґµ¶·ё№є»јЅѕї'

function windows1251(bytes: Uint8Array): string {
  const parts: string[] = []
  for (const byte of bytes) {
    if (byte < 0x80) parts.push(String.fromCharCode(byte))
    else if (byte < 0xc0) parts.push(WINDOWS_1251_80_BF[byte - 0x80])
    else parts.push(String.fromCharCode(0x0410 + byte - 0xc0)) // А…я, in alphabetical order
  }
  return parts.join('')
}

export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return windows1251(bytes)
  }
}
