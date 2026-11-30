import { useMutation, useQueryClient } from '@tanstack/react-query'
import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import { CircleAlert, CircleCheck, Download, FileUp } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Platform, View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { Col, Row } from '@/components/ui/layout'
import { Tabs } from '@/components/ui/menu'
import { Alert, ErrorAlert, Total } from '@/components/ui/small'
import { B, T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { serverText } from '@/i18n/server-text'
import { toApiError } from '@/lib/api'
import { decodeText } from '@/lib/decode-text'
import { formatDay, formatMoney } from '@/lib/format'
import { downloadTemplate, type ImportMode, importsApi, MAX_FILE_BYTES, type SalesImportReport } from '@/lib/imports-api'
import { alpha, RADIUS } from '@/theme/colors'
import { useColors } from '@/theme/theme-provider'

const MODES: ImportMode[] = ['current', 'history']

// Opens the phone's own file chooser. null when nothing was chosen.
async function pickFile() {
  // Phones label a CSV in many ways (text, Excel, unknown), so every file can be chosen; the
  // server's check says so if it isn't one.
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, base64: false })
  if (picked.canceled) return null
  const asset = picked.assets[0]
  const read = async () =>
    decodeText(Platform.OS === 'web' && asset.file ? new Uint8Array(await asset.file.arrayBuffer()) : await new File(asset.uri).bytes())
  return { name: asset.name, size: asset.size ?? 0, read }
}

export function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.sales.importTitle} description={t.sales.importText}>
      <ImportForm onClose={() => onOpenChange(false)} />
    </Dialog>
  )
}

function ImportForm({ onClose }: { onClose: () => void }) {
  const { store } = useCurrentUser()
  const t = useT()
  const colors = useColors()
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<ImportMode>('current')
  const [file, setFile] = useState<{ name: string; content: string } | null>(null)
  const [fileProblem, setFileProblem] = useState<string | null>(null)

  const check = useMutation({
    mutationFn: ({ mode: chosen, content }: { mode: ImportMode; content: string }) => importsApi.sales(chosen, content, true),
  })
  const save = useMutation({
    mutationFn: (content: string) => importsApi.sales(mode, content, false),
    onSuccess: (report) => {
      // Refused after all, because something changed since the check: show why.
      if (!report.applied) return
      void queryClient.invalidateQueries({ queryKey: ['sales'] })
      void queryClient.invalidateQueries({ queryKey: ['batches'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success(t.sales.imported(report.rows))
      onClose()
    },
  })

  const startOver = () => {
    check.reset()
    save.reset()
  }

  async function chooseFile() {
    try {
      const chosen = await pickFile()
      if (!chosen) return
      startOver()
      setFile(null)
      if (chosen.size > MAX_FILE_BYTES) {
        setFileProblem(t.sales.tooBig)
        return
      }
      setFileProblem(null)
      const content = await chosen.read()
      setFile({ name: chosen.name, content })
      check.mutate({ mode, content })
    } catch (error) {
      setFileProblem(toApiError(error).message)
    }
  }

  const changeMode = (next: ImportMode) => {
    setMode(next)
    startOver()
    if (file) check.mutate({ mode: next, content: file.content })
  }

  const report = save.data ?? check.data
  const failure = save.error ?? check.error
  const busy = check.isPending || save.isPending
  const ready = file !== null && report !== undefined && report.error_count === 0

  return (
    <>
      <Col gap={8}>
        <Tabs inset={0} value={mode} onChange={changeMode} options={MODES.map((value) => ({ value, label: t.sales.modes[value] }))} />
        <T color="mutedForeground">{t.sales.modeTexts[mode]}</T>
      </Col>

      <Row wrap>
        <Button variant="outline" icon={FileUp} onPress={() => void chooseFile()}>{t.sales.chooseFile}</Button>
        <T color="mutedForeground" numberOfLines={1} style={{ flexShrink: 1 }}>{file?.name ?? t.sales.noFile}</T>
      </Row>

      <Col gap={8} style={{ alignItems: 'flex-start' }}>
        <T size="xs" color="mutedForeground">{t.sales.columns(mode === 'current')}</T>
        <Button variant="link" size="sm" icon={Download} onPress={downloadTemplate}>{t.sales.template}</Button>
      </Col>

      {fileProblem && <Alert destructive>{fileProblem}</Alert>}
      {failure && <ErrorAlert error={failure} />}
      {check.isPending && (
        <Row gap={8}>
          <ActivityIndicator size="small" color={colors.mutedForeground} />
          <T color="mutedForeground">{t.sales.checking}</T>
        </Row>
      )}
      {report && !check.isPending && (
        report.error_count > 0 ? <ErrorList report={report} /> : <Preview report={report} currency={store.currency} />
      )}

      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button disabled={!ready || busy} loading={save.isPending} onPress={() => file && save.mutate(file.content)}>
          {report && ready ? t.sales.importRows(report.rows) : t.sales.import}
        </Button>
      </DialogFooter>
    </>
  )
}

function Preview({ report, currency }: { report: SalesImportReport; currency: string }) {
  const t = useT()
  const colors = useColors()
  return (
    <View role="status" aria-label={t.sales.checkResult}
      style={{ gap: 8, padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg }}>
      <Row gap={8}>
        <CircleCheck size={16} color={colors.good} />
        <T weight="medium" style={{ flex: 1 }}>{t.sales.fileFine}</T>
      </Row>
      <Total label={t.sales.rows} value={String(report.rows)} />
      {report.mode === 'current' && <Total label={t.sales.sales} value={String(report.sales)} />}
      <Total label={t.sales.products} value={String(report.products)} />
      <Total label={t.sales.revenue} value={formatMoney(report.revenue, currency)} />
      {report.first_day && report.last_day && (
        <Total label={t.sales.period} value={report.first_day === report.last_day
          ? formatDay(report.first_day)
          : `${formatDay(report.first_day)} – ${formatDay(report.last_day)}`} />
      )}
    </View>
  )
}

function ErrorList({ report }: { report: SalesImportReport }) {
  const { error_count: count, errors } = report
  const hidden = count - errors.length
  const t = useT()
  const colors = useColors()
  return (
    <View role="alert" style={{ gap: 8, padding: 14, borderWidth: 1, borderColor: alpha(colors.destructive, 0.4), borderRadius: RADIUS.lg }}>
      <Row gap={8}>
        <CircleAlert size={16} color={colors.destructive} />
        <T weight="medium" style={{ flex: 1 }}>{t.sales.problems(count)}</T>
      </Row>
      {errors.map(({ row, message }) => (
        <T key={`${row}-${message}`} color="mutedForeground">
          <B weight="medium" color="foreground">{t.sales.row(row)}</B> {serverText('import', message, true)}
        </T>
      ))}
      {hidden > 0 && <T size="xs" color="mutedForeground">{t.sales.more(hidden)}</T>}
    </View>
  )
}
