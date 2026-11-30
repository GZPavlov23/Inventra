import { useQuery } from '@tanstack/react-query'
import { ChevronsUpDown, Plus, X } from 'lucide-react-native'
import { useState } from 'react'

import { Dialog } from '@/components/ui/dialog'
import { SearchInput } from '@/components/ui/field'
import { Col } from '@/components/ui/layout'
import { FieldButton, MenuItem } from '@/components/ui/menu'
import { T } from '@/components/ui/text'
import { useT } from '@/i18n/language-context'
import { productsApi } from '@/lib/products-api'

type Props = { value: string; onChange: (category: string) => void; invalid?: boolean }

// Pick one of the store's categories or add a new one. Offering the existing ones keeps people
// from typing a slightly different name.
export function CategoryPicker({ value, onChange, invalid }: Props) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <FieldButton text={value || undefined} placeholder={t.products.chooseOrAdd} icon={ChevronsUpDown} invalid={invalid}
        label={t.products.category} onPress={() => setOpen(true)} />
      <Dialog open={open} onOpenChange={setOpen} title={t.products.category} dismissable>
        <Options value={value} onChoose={(category) => {
          onChange(category)
          setOpen(false)
        }} />
      </Dialog>
    </>
  )
}

function Options({ value, onChoose }: { value: string; onChoose: (category: string) => void }) {
  const t = useT()
  const [query, setQuery] = useState('')
  const categories = useQuery({
    // Starts with 'products', so adding a product refreshes this list too.
    queryKey: ['products', 'categories'],
    queryFn: productsApi.categories,
  })

  const existing = categories.data ?? []
  // A category added a moment ago in this form isn't in the server's list yet.
  const options = value && !existing.includes(value) ? [value, ...existing] : existing
  const typed = query.trim().replace(/\s+/g, ' ')
  const search = typed.toLowerCase()
  const matches = options.filter((option) => option.toLowerCase().includes(search))
  const isNew = typed !== '' && !options.some((option) => option.toLowerCase() === search)

  return (
    <Col gap={10}>
      <SearchInput autoFocus maxLength={80} value={query} onChangeText={setQuery} placeholder={t.products.categorySearch} />
      <Col>
        {categories.data && options.length === 0 && !isNew && (
          <T align="center" color="mutedForeground" style={{ paddingVertical: 16 }}>{t.products.noCategories}</T>
        )}
        {matches.map((option) => (
          <MenuItem key={option} checked={option === value} onPress={() => onChoose(option)}>{option}</MenuItem>
        ))}
        {isNew && <MenuItem icon={Plus} onPress={() => onChoose(typed)}>{t.products.addCategory(typed)}</MenuItem>}
        {value !== '' && typed === '' && <MenuItem icon={X} onPress={() => onChoose('')}>{t.products.noCategory}</MenuItem>}
      </Col>
    </Col>
  )
}
