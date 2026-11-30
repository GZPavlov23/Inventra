import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Boxes, ClipboardCheck, History, PackagePlus, SearchX, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { useCurrentUser } from '@/auth/use-auth'
import { NewRow } from '@/components/new-row'
import { Pagination } from '@/components/pagination'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/field'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { RowMenu, Tabs } from '@/components/ui/menu'
import { Empty, ErrorAlert, ListSkeleton } from '@/components/ui/small'
import { PageTitle, T } from '@/components/ui/text'
import { PAGE_SIZE, useListParams, useReturnToLastPage } from '@/hooks/use-list-params'
import { useT } from '@/i18n/language-context'
import { formatDay, formatMoney, formatQuantity } from '@/lib/format'
import { type Batch, type BatchStatus, inventoryApi } from '@/lib/inventory-api'
import { CorrectionDialog } from '@/pages/inventory/correction-dialog'
import { ExpiryBadge } from '@/pages/inventory/expiry-badge'
import { ExpiryCalendarView } from '@/pages/inventory/expiry-calendar'
import { HistoryPanel } from '@/pages/inventory/history-panel'
import { ReceiveDialog } from '@/pages/inventory/receive-dialog'
import { ShelfLifeBar } from '@/pages/inventory/shelf-life-bar'
import { WasteDialog } from '@/pages/inventory/waste-dialog'

const STATUSES: BatchStatus[] = ['in_stock', 'expiring', 'expired', 'all']
type BatchAction = 'write-off' | 'correct' | 'history'

export function InventoryPage() {
  const { store } = useCurrentUser()
  const t = useT()
  const { params, search, searchInput, setSearchInput, page, updateParams } = useListParams()
  const status = STATUSES.find((value) => value === params.status) ?? 'in_stock'
  // The same batches two ways: a list in shelf order, or a calendar of when they expire.
  const view = params.view === 'calendar' ? 'calendar' : 'list'

  const batches = useQuery({
    queryKey: ['batches', { search, status, page }],
    queryFn: () => inventoryApi.list({ search, status, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
    // While the next page loads, keep showing the current one instead of a blank list.
    placeholderData: keepPreviousData,
    enabled: view === 'list',
  })
  useReturnToLastPage(batches.data, updateParams)

  const [selected, setSelected] = useState<{ action: BatchAction; batch: Batch } | undefined>()
  const [justAdded, setJustAdded] = useState<number | undefined>()
  // The row's latest numbers, in case a colleague changed the batch while the dialog is open.
  const batch = batches.data?.items.find((item) => item.id === selected?.batch.id) ?? selected?.batch
  const close = () => setSelected(undefined)

  const clearFilters = () => {
    setSearchInput('')
    updateParams({ q: null, status: null, page: null })
  }

  return (
    <>
      <Col gap={14}>
        <PageTitle title={t.nav.inventory} subtitle={view === 'calendar' ? t.inventory.calendarSubtitle : t.inventory.listSubtitle} />
        <Row wrap gap={10}>
          <View>
            <Tabs inset={0} label={t.inventory.showAs} value={view} onChange={(value) => updateParams({ view: value === 'list' ? null : value })}
              options={[{ value: 'list', label: t.inventory.list }, { value: 'calendar', label: t.inventory.calendar }]} />
          </View>
          <ReceiveGoodsButton onReceived={(received) => setJustAdded(received.id)} />
        </Row>
      </Col>

      {view === 'calendar' ? <ExpiryCalendarView /> : (
        <>
          <Col gap={12}>
            <SearchInput accessibilityLabel={t.inventory.searchLabel} placeholder={t.inventory.searchPlaceholder}
              value={searchInput} onChangeText={setSearchInput} />
            <Tabs value={status} onChange={(value) => updateParams({ status: value === 'in_stock' ? null : value, page: null })}
              options={STATUSES.map((value) => ({ value, label: t.inventory.statuses[value] }))} />
          </Col>

          {batches.isError ? (
            <ErrorAlert error={batches.error} onRetry={() => void batches.refetch()} />
          ) : batches.isPending ? (
            <ListSkeleton />
          ) : batches.data.total === 0 ? (
            search || status !== 'in_stock' ? (
              <Empty icon={SearchX} title={t.inventory.noneFound} text={search ? t.inventory.nothingMatches(search) : t.inventory.noneInList}>
                <Button variant="outline" onPress={clearFilters}>{t.inventory.showAll}</Button>
              </Empty>
            ) : (
              <Empty icon={Boxes} title={t.inventory.noStock} text={t.inventory.noStockText}>
                <ReceiveGoodsButton onReceived={(received) => setJustAdded(received.id)} />
              </Empty>
            )
          ) : (
            <>
              <Panel style={{ opacity: batches.isPlaceholderData ? 0.6 : 1 }}>
                <Divided label={t.inventory.caption}>
                  {batches.data.items.map((item) => (
                    <NewRow key={item.id} isNew={item.id === justAdded}>
                      <BatchRow batch={item} currency={store.currency} onAction={(action) => setSelected({ action, batch: item })} />
                    </NewRow>
                  ))}
                </Divided>
              </Panel>
              <Pagination page={page} total={batches.data.total} onPageChange={(next) => updateParams({ page: next === 1 ? null : String(next) })} />
            </>
          )}
        </>
      )}

      <WasteDialog batch={batch} open={selected?.action === 'write-off'} onOpenChange={close} />
      <CorrectionDialog batch={batch} open={selected?.action === 'correct'} onOpenChange={close} />
      <HistoryPanel batch={batch} open={selected?.action === 'history'} onOpenChange={close} />
    </>
  )
}

function BatchRow({ batch, currency, onAction }: { batch: Batch; currency: string; onAction: (action: BatchAction) => void }) {
  const t = useT()
  const { product } = batch
  const used = Number(batch.remaining_quantity) === 0
  return (
    <Row gap={10} align="flex-start" style={{ paddingLeft: 18, paddingRight: 8, paddingVertical: 14 }}>
      <Col gap={5} style={{ flex: 1, minWidth: 0 }}>
        <T weight="medium">{product.name}</T>
        {product.barcode && <T size="xs" font="mono" color="mutedForeground">{product.barcode}</T>}
        {batch.expiry_date && (
          <>
            <Row wrap gap={8}>
              <T figures>{formatDay(batch.expiry_date)}</T>
              <ExpiryBadge batch={batch} />
            </Row>
            <ShelfLifeBar batch={batch} />
          </>
        )}
        {batch.lot_code && <T size="xs" color="mutedForeground">{t.inventory.lot}: {batch.lot_code}</T>}
      </Col>
      <Col style={{ alignItems: 'flex-end' }}>
        <T weight={used ? 'normal' : 'medium'} color={used ? 'mutedForeground' : 'foreground'} figures>
          {formatQuantity(batch.remaining_quantity, product.unit)}
        </T>
        <T size="xs" color="mutedForeground" figures>{t.inventory.of(formatQuantity(batch.received_quantity, product.unit))}</T>
        <T size="xs" color="mutedForeground" figures style={{ marginTop: 4 }}>{formatMoney(batch.purchase_price, currency)}</T>
      </Col>
      <RowMenu label={t.inventory.actionsFor(product.name)} actions={[
        ...(used ? [] : [{ icon: Trash2, label: t.inventory.writeOff, onPress: () => onAction('write-off') }]),
        // Also for empty batches: goods can turn up after everything was written off.
        { icon: ClipboardCheck, label: t.inventory.correct, onPress: () => onAction('correct') },
        { icon: History, label: t.inventory.history, onPress: () => onAction('history') },
      ]} />
    </Row>
  )
}

function ReceiveGoodsButton({ onReceived }: { onReceived: (batch: Batch) => void }) {
  const [open, setOpen] = useState(false)
  const t = useT()
  return (
    <>
      <Button icon={PackagePlus} onPress={() => setOpen(true)}>{t.inventory.receive}</Button>
      <ReceiveDialog open={open} onOpenChange={setOpen} onReceived={onReceived} />
    </>
  )
}
