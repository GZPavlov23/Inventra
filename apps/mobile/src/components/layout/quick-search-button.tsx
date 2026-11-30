import { Search } from 'lucide-react-native'
import { useState } from 'react'

import { SearchBox } from '@/components/layout/quick-search'
import { useOpenNewSale } from '@/components/new-sale/new-sale-context'
import { Dialog } from '@/components/ui/dialog'
import { LinkRow } from '@/components/ui/link-row'
import { useT } from '@/i18n/language-context'
import { useMobileTexts } from '@/i18n/mobile-texts'

// One box for everything, opened from the More page.
export function QuickSearchRow() {
  const t = useT()
  const texts = useMobileTexts()
  const [open, setOpen] = useState(false)
  const openNewSale = useOpenNewSale()
  return (
    <>
      <LinkRow icon={Search} title={texts.menu.openSearch} onPress={() => setOpen(true)} />
      <Dialog open={open} onOpenChange={setOpen} title={t.search.title} dismissable>
        <SearchBox close={() => setOpen(false)} openNewSale={openNewSale} />
      </Dialog>
    </>
  )
}
