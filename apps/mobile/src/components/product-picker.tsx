import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronsUpDown } from 'lucide-react-native'
import { useState } from 'react'

import { Dialog } from '@/components/ui/dialog'
import { SearchInput } from '@/components/ui/field'
import { Col } from '@/components/ui/layout'
import { FieldButton, MenuItem } from '@/components/ui/menu'
import { T } from '@/components/ui/text'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useT } from '@/i18n/language-context'
import { formatQuantity } from '@/lib/format'
import { type Product, productsApi } from '@/lib/products-api'

// Finds a product on the server, because a store can have thousands of them. It searches by
// barcode too, so a Bluetooth scanner works: it types the code and presses Enter.
export function ProductPicker({ value, onChange, placeholder }: {
  value: Product | null
  onChange: (product: Product) => void
  placeholder?: string
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <FieldButton text={value?.name} placeholder={placeholder ?? t.shared.chooseProduct} icon={ChevronsUpDown} onPress={() => setOpen(true)} />
      <Dialog open={open} onOpenChange={setOpen} title={placeholder ?? t.shared.chooseProduct} dismissable>
        <Finder value={value} onChoose={(product) => {
          onChange(product)
          setOpen(false)
        }} />
      </Dialog>
    </>
  )
}

function Finder({ value, onChoose }: { value: Product | null; onChoose: (product: Product) => void }) {
  const t = useT()
  const [query, setQuery] = useState('')
  const typed = query.trim()
  const search = useDebouncedValue(typed)
  const products = useQuery({
    queryKey: ['products', 'picker', search],
    queryFn: () => productsApi.list({ search, status: 'active', sort: 'name', order: 'asc', limit: 20, offset: 0 }),
    placeholderData: keepPreviousData,
  })
  // Until the results for the current text arrive, the rows belong to the previous search.
  // Picking one then would book the goods on the wrong product.
  const outdated = typed !== search || products.isPlaceholderData
  const items = products.data?.items ?? []
  const [enterPressed, setEnterPressed] = useState(false)
  if (enterPressed && !outdated && products.data) {
    setEnterPressed(false)
    if (items[0]) queueMicrotask(() => onChoose(items[0]))
  }

  return (
    <Col gap={10}>
      <SearchInput autoFocus maxLength={100} value={query} onChangeText={setQuery} placeholder={t.shared.pickerSearch}
        submitBehavior="submit" onSubmitEditing={() => setEnterPressed(typed !== '')} />
      {!outdated && products.data?.total === 0 && (
        <T align="center" color="mutedForeground" style={{ paddingVertical: 16 }}>{t.shared.noProducts}</T>
      )}
      <Col style={{ opacity: outdated ? 0.5 : 1, minHeight: 200 }}>
        {items.map((product) => (
          <MenuItem key={product.id} checked={value ? product.id === value.id : undefined}
            detail={formatQuantity(product.stock, product.unit)} onPress={() => !outdated && onChoose(product)}>
            {product.name}
          </MenuItem>
        ))}
      </Col>
    </Col>
  )
}
