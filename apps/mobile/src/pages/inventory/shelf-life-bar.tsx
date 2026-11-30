import { View } from 'react-native'

import { useT } from '@/i18n/language-context'
import { daysUntil } from '@/lib/format'
import type { Batch } from '@/lib/inventory-api'
import { useColors } from '@/theme/theme-provider'

// Two weeks or more fill the bar. One scale for every product, so a short bar always means soon.
const FULL_BAR_DAYS = 14
const COLORS = { fresh: 'good', expiring: 'signal', expired: 'destructive', none: 'muted' } as const

// How long a batch can still be sold, for scanning a long list.
export function ShelfLifeBar({ batch }: { batch: Batch }) {
  const t = useT()
  const colors = useColors()
  if (!batch.expiry_date) return null
  const days = daysUntil(batch.expiry_date)
  const expired = batch.expiry_status === 'expired'
  // The last day still counts: goods expiring today get a sliver, not an empty bar.
  const share = expired ? 1 : Math.min((days + 1) / (FULL_BAR_DAYS + 1), 1)

  return (
    <View accessible accessibilityLabel={expired ? t.inventory.barExpired : t.inventory.barLeft(days + 1, FULL_BAR_DAYS + 1)}
      style={{ width: 80, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.muted }}>
      <View style={{ height: '100%', borderRadius: 2, width: `${share * 100}%`, backgroundColor: colors[COLORS[batch.expiry_status]] }} />
    </View>
  )
}
