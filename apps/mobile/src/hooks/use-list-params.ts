import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'

import { useDebouncedValue } from '@/hooks/use-debounced-value'

export const PAGE_SIZE = 20

// The website's useListParams on Expo Router: search, filter and page are the screen's
// parameters, so a link such as /inventory?status=expired opens the list already filtered.
export function useListParams() {
  const params = useLocalSearchParams<Record<string, string>>()
  const search = params.q ?? ''
  const page = Math.max(1, Number(params.page) || 1)

  // Sets or removes several parameters at once (null removes one).
  const updateParams = useCallback((changes: Record<string, string | null>) => {
    router.setParams(Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value || undefined])))
  }, [])

  // The box updates instantly; the parameter (and so the request) only after typing pauses.
  const [searchInput, setSearchInput] = useState(search)
  const debouncedSearch = useDebouncedValue(searchInput.trim())

  // The parameter can also change from outside the box: a link or the quick search.
  const [seenSearch, setSeenSearch] = useState(search)
  if (search !== seenSearch) {
    setSeenSearch(search)
    if (search !== searchInput.trim()) setSearchInput(search)
  }

  useEffect(() => {
    if (debouncedSearch !== search && debouncedSearch === searchInput.trim()) {
      updateParams({ q: debouncedSearch, page: null })
    }
  }, [debouncedSearch, search, searchInput, updateParams])

  return { params, search, searchInput, setSearchInput, page, updateParams }
}

// Removing the last row of the last page would leave an empty page: go back to the last page
// that still has rows.
export function useReturnToLastPage(
  data: { items: unknown[]; total: number } | undefined,
  updateParams: (changes: Record<string, string | null>) => void,
) {
  const pageIsPastTheEnd = data !== undefined && data.items.length === 0 && data.total > 0
  useEffect(() => {
    if (!pageIsPastTheEnd) return
    const lastPage = Math.ceil(data.total / PAGE_SIZE)
    updateParams({ page: lastPage > 1 ? String(lastPage) : null })
  }, [pageIsPastTheEnd, data, updateParams])
}
