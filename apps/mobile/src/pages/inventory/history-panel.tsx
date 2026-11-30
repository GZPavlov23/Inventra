import { useInfiniteQuery } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { DetailsPanel } from '@/components/ui/dialog'
import { Col, Divided, Row } from '@/components/ui/layout'
import { ErrorAlert, Skeleton } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import type { Messages } from '@/i18n/en'
import { useT } from '@/i18n/language-context'
import { formatChange, formatDateTime, formatDay } from '@/lib/format'
import { type Batch, inventoryApi, type Movement } from '@/lib/inventory-api'

const HISTORY_PAGE_SIZE = 50

// Waste reasons are stored as codes; a correction's reason is what the person typed.
function movementReason({ type, reason }: Movement, t: Messages): string | null {
  return type === 'waste' && reason ? (t.inventory.wasteReasons[reason] ?? reason) : reason
}

export function HistoryPanel({ batch, open, onOpenChange }: { batch?: Batch; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT()
  return (
    <DetailsPanel open={open && batch !== undefined} onOpenChange={onOpenChange} title={t.inventory.historyTitle}
      description={batch && (batch.expiry_date ? t.inventory.historyOf(batch.product.name, formatDay(batch.expiry_date)) : `${batch.product.name}.`)}>
      {batch && <HistoryList key={batch.id} batch={batch} />}
    </DetailsPanel>
  )
}

function HistoryList({ batch }: { batch: Batch }) {
  const t = useT()
  const history = useInfiniteQuery({
    // Starts with 'batches', so every change to stock refreshes this list too.
    queryKey: ['batches', batch.id, 'movements'],
    queryFn: ({ pageParam }) => inventoryApi.movements(batch.id, HISTORY_PAGE_SIZE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const next = lastPage.offset + lastPage.limit
      return next < lastPage.total ? next : undefined
    },
  })

  if (history.isError) return <ErrorAlert error={history.error} onRetry={() => void history.refetch()} />
  if (history.isPending) {
    return (
      <Col gap={12}>
        <Skeleton height={40} />
        <Skeleton height={40} />
      </Col>
    )
  }

  return (
    <Col gap={12}>
      <Divided>
        {history.data.pages.flatMap((page) => page.items).map((movement) => {
          const reason = movementReason(movement, t)
          return (
            <Row key={movement.id} between align="flex-start" gap={16} style={{ paddingVertical: 10 }}>
              <Col style={{ flex: 1 }}>
                <T weight="medium">{t.inventory.movements[movement.type]}</T>
                {reason && <T color="mutedForeground">{reason}</T>}
                <T size="xs" color="mutedForeground">{formatDateTime(movement.occurred_at)} · {movement.actor.full_name}</T>
              </Col>
              <T weight="medium" figures>{formatChange(movement.quantity_delta, batch.product.unit)}</T>
            </Row>
          )
        })}
      </Divided>
      {history.hasNextPage && (
        <Button variant="outline" size="sm" style={{ alignSelf: 'center' }} loading={history.isFetchingNextPage} onPress={() => void history.fetchNextPage()}>
          {t.inventory.showOlder}
        </Button>
      )}
    </Col>
  )
}
