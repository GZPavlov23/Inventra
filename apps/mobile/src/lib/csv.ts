import { File, Paths } from 'expo-file-system'
import { shareAsync } from 'expo-sharing'
import { Platform } from 'react-native'

// Excel runs a cell that starts with one of these as a formula. Names come from people and from
// imported files, so a product called =HYPERLINK(...) must stay plain text.
const FORMULA_START = /^[=+\-@\t\r]/

function cell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value
  return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

// Semicolons and a byte order mark, as on the website. A phone has no downloads bar, so the file
// goes to the share sheet: to be saved, mailed or sent on.
export async function downloadCsv(fileName: string, rows: string[][]) {
  const text = `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`
  if (Platform.OS === 'web') {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
    link.download = fileName
    link.click()
    URL.revokeObjectURL(link.href)
    return
  }
  const file = new File(Paths.cache, fileName)
  if (file.exists) file.delete()
  file.create()
  await file.write(text)
  await shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' })
}
