// Turns what the camera read into something the app understands.
//
// Shop goods carry three kinds of codes:
// - a plain barcode (EAN-13, EAN-8, UPC-A): the product, nothing else;
// - a GS1 code (DataMatrix, GS1-128, or a QR "GS1 Digital Link"): the product and, often, its
//   expiry date and lot, e.g. "(01)05901234123457(17)261231(10)LOT42";
// - anything else in a QR code: a link or plain text.

export type Scanned =
  | {
      kind: 'product'
      gtin: string
      // Spellings to try against the catalog: GTIN-14 "0590…" is EAN-13 "590…".
      candidates: string[]
      // "2026-12-31", from the use-by or the best-before date.
      expiry?: string
      lot?: string
    }
  | { kind: 'url'; url: string }
  | { kind: 'text'; text: string }

const GROUP = '\u001d'

// The GS1 check digit, as used by EAN-8, UPC-A, EAN-13 and GTIN-14.
export function isValidGtin(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false
  const digits = code.split('').map(Number)
  const check = digits.pop()
  const sum = digits.reverse().reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}

function spellings(gtin: string): string[] {
  const bare = gtin.replace(/^0+/, '')
  const found = new Set([gtin])
  for (const length of [13, 14, 12, 8]) {
    const padded = bare.padStart(length, '0')
    if (bare.length <= length && isValidGtin(padded)) found.add(padded)
  }
  return [...found]
}

// Shop barcodes are usually stored as EAN-13; a GTIN-14 that starts with 0 is the same code.
export const usualSpelling = (candidates: string[]) => candidates.find((code) => code.length === 13) ?? candidates[0]

// GS1 dates are YYMMDD; a day of 00 means the last day of that month.
function gs1Date(value: string | undefined): string | undefined {
  const match = /^(\d{2})(\d{2})(\d{2})$/.exec(value ?? '')
  if (!match) return undefined
  const year = 2000 + Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12) return undefined
  const lastDay = new Date(year, month, 0).getDate()
  const day = Number(match[3]) || lastDay
  if (day > lastDay) return undefined
  return `${year}-${match[2]}-${String(day).padStart(2, '0')}`
}

// Fixed-length identifiers that may come before the ones we want; the rest run to a separator.
const FIXED: Record<string, number> = { '00': 18, '01': 14, '02': 14, '11': 6, '12': 6, '13': 6, '15': 6, '16': 6, '17': 6, '20': 2 }
const VARIABLE = ['240', '241', '400', '10', '21', '22', '30', '37']

function elementString(input: string): Map<string, string> {
  const fields = new Map<string, string>()
  if (input.startsWith('(')) {
    for (const match of input.matchAll(/\((\d{2,4})\)([^(]*)/g)) fields.set(match[1], match[2].trim())
    return fields
  }
  let rest = input
  while (rest.length > 0) {
    if (rest.startsWith(GROUP)) {
      rest = rest.slice(1)
      continue
    }
    const fixed = FIXED[rest.slice(0, 2)]
    const variable = VARIABLE.find((id) => rest.startsWith(id))
    if (fixed !== undefined) {
      fields.set(rest.slice(0, 2), rest.slice(2, 2 + fixed))
      rest = rest.slice(2 + fixed)
    } else if (variable) {
      const end = rest.indexOf(GROUP)
      fields.set(variable, rest.slice(variable.length, end === -1 ? undefined : end))
      rest = end === -1 ? '' : rest.slice(end + 1)
    } else {
      break // An identifier we don't know: stop rather than misread the rest.
    }
  }
  return fields
}

// https://id.gs1.org/01/05901234123457/10/LOT42?17=261231 and the like.
function digitalLink(text: string): Map<string, string> {
  const fields = new Map<string, string>()
  try {
    const url = new URL(text)
    const parts = url.pathname.split('/').filter(Boolean)
    const start = parts.findIndex((part) => part === '01' || part === 'gtin')
    if (start === -1) return fields
    for (let index = start; index + 1 < parts.length; index += 2) {
      fields.set(parts[index] === 'gtin' ? '01' : parts[index], decodeURIComponent(parts[index + 1]))
    }
    url.searchParams.forEach((value, key) => {
      if (/^\d{2,4}$/.test(key)) fields.set(key, value)
    })
  } catch {
    // Not an address after all.
  }
  return fields
}

function toProduct(fields: Map<string, string>): Scanned | null {
  const gtin = fields.get('01') ?? fields.get('02')
  if (!gtin || !isValidGtin(gtin)) return null
  return {
    kind: 'product',
    gtin,
    candidates: spellings(gtin),
    expiry: gs1Date(fields.get('17')) ?? gs1Date(fields.get('15')),
    lot: fields.get('10') || undefined,
  }
}

export function parseScan(data: string): Scanned {
  // Scanners may put a symbology identifier such as "]C1" or "]d2" in front.
  const text = data.trim().replace(/^\][A-Za-z]\d/, '')
  if (isValidGtin(text)) return { kind: 'product', gtin: text, candidates: spellings(text) }
  if (/^https?:\/\//i.test(text)) return toProduct(digitalLink(text)) ?? { kind: 'url', url: text }
  return toProduct(elementString(text)) ?? { kind: 'text', text }
}
