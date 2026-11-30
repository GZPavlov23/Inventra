import { ChevronLeft, ChevronRight } from 'lucide-react-native'

import { IconButton } from '@/components/ui/button'
import { Row } from '@/components/ui/layout'
import { B, T } from '@/components/ui/text'
import { PAGE_SIZE } from '@/hooks/use-list-params'
import { useT } from '@/i18n/language-context'
import { sentence } from '@/i18n/sentence'

export function Pagination({ page, total, onPageChange }: {
  page: number
  total: number
  onPageChange: (page: number) => void
}) {
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const first = (page - 1) * PAGE_SIZE + 1
  const last = Math.min(page * PAGE_SIZE, total)
  const t = useT()

  return (
    <Row between>
      <T color="mutedForeground" style={{ flexShrink: 1 }}>
        {sentence(t.shared.showing(
          <B weight="medium" color="foreground">{first}–{last}</B>,
          <B weight="medium" color="foreground">{total}</B>,
        ))}
      </T>
      {pageCount > 1 && (
        <Row gap={8}>
          <IconButton icon={ChevronLeft} variant="secondary" label={t.shared.previous} disabled={page <= 1} onPress={() => onPageChange(page - 1)} />
          <T color="mutedForeground" figures>{page} / {pageCount}</T>
          <IconButton icon={ChevronRight} variant="secondary" label={t.shared.next} disabled={page >= pageCount} onPress={() => onPageChange(page + 1)} />
        </Row>
      )}
    </Row>
  )
}
