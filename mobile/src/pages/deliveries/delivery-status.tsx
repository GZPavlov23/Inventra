import { Badge } from '@/components/ui/small'
import { useT } from '@/i18n/language-context'
import type { Delivery } from '@/lib/deliveries-api'
import { daysUntil } from '@/lib/format'

function isLate(delivery: Delivery): boolean {
  return delivery.status === 'ordered' && delivery.expected_on !== null && daysUntil(delivery.expected_on) < 0
}

export function DeliveryStatusBadge({ delivery }: { delivery: Delivery }) {
  const t = useT()
  if (isLate(delivery)) return <Badge tone="destructive">{t.deliveries.late}</Badge>
  const tone = { ordered: 'secondary', received: 'default', cancelled: 'outline' } as const
  return <Badge tone={tone[delivery.status]}>{t.deliveries.statuses[delivery.status]}</Badge>
}
