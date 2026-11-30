import { Pressable, View } from 'react-native'

import { Divided, Row } from '@/components/ui/layout'
import { AllGood } from '@/components/ui/small'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { formatQuantity } from '@/lib/format'
import type { Batch } from '@/lib/inventory-api'
import { openBatchesOf } from '@/lib/links'
import { ExpiryBadge } from '@/pages/inventory/expiry-badge'

export function AttentionList({ batches }: { batches: Batch[] }) {
  const t = useT()
  if (batches.length === 0) return <AllGood>{t.dashboard.attentionNone}</AllGood>

  return (
    <Divided label={t.dashboard.attentionLabel}>
      {batches.map((batch) => (
        <Pressable key={batch.id} accessibilityRole="link" onPress={() => openBatchesOf(batch.product.name)}>
          <Row between style={{ paddingVertical: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T weight="medium" numberOfLines={1}>{batch.product.name}</T>
              <T size="xs" color="mutedForeground" figures>{formatQuantity(batch.remaining_quantity, batch.product.unit)}</T>
            </View>
            <ExpiryBadge batch={batch} />
          </Row>
        </Pressable>
      ))}
    </Divided>
  )
}
