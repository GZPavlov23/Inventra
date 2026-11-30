import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, Building2, Mail, Pencil, Phone, Plus, SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable } from 'react-native'

import { useCan } from '@/auth/use-auth'
import { Pagination } from '@/components/pagination'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/field'
import { Col, Divided, Panel, Row } from '@/components/ui/layout'
import { RowMenu, Tabs } from '@/components/ui/menu'
import { Badge, Empty, ErrorAlert, ListSkeleton } from '@/components/ui/small'
import { PageTitle, T } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'
import { PAGE_SIZE, useListParams, useReturnToLastPage } from '@/hooks/use-list-params'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { call, writeTo } from '@/lib/links'
import { type Supplier, suppliersApi, type SupplierStatus } from '@/lib/suppliers-api'
import { SupplierFormDialog } from '@/pages/suppliers/supplier-form-dialog'
import { useColors } from '@/theme/theme-provider'

const STATUSES: SupplierStatus[] = ['active', 'archived', 'all']

export function SuppliersPage() {
  const t = useT()
  const can = useCan()
  const editable = can('manage_catalog')
  const { params, search, searchInput, setSearchInput, page, updateParams } = useListParams()
  const status = STATUSES.find((value) => value === params.status) ?? 'active'

  const suppliers = useQuery({
    queryKey: ['suppliers', { search, status, page }],
    queryFn: () => suppliersApi.list({ search, status, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
    placeholderData: keepPreviousData,
  })
  useReturnToLastPage(suppliers.data, updateParams)

  const queryClient = useQueryClient()
  const setActive = useMutation({
    mutationFn: ({ supplier, active }: { supplier: Supplier; active: boolean }) => suppliersApi.update(supplier.id, { active }),
    onSuccess: (_, { supplier, active }) => {
      void queryClient.invalidateQueries({ queryKey: ['suppliers'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      if (active) {
        toast.success(t.products.restored(supplier.name))
      } else {
        toast.success(t.products.archived(supplier.name), {
          action: { label: t.products.undo, onClick: () => setActive.mutate({ supplier, active: true }) },
        })
      }
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const [editing, setEditing] = useState<Supplier | undefined>()
  const clearFilters = () => {
    setSearchInput('')
    updateParams({ q: null, status: null, page: null })
  }

  return (
    <>
      <Col gap={14}>
        <PageTitle title={t.nav.suppliers} subtitle={t.suppliers.subtitle} />
        {editable && <Row><AddSupplierButton /></Row>}
      </Col>

      <Col gap={12}>
        <SearchInput accessibilityLabel={t.suppliers.searchLabel} placeholder={t.suppliers.searchPlaceholder} value={searchInput} onChangeText={setSearchInput} />
        <Tabs value={status} onChange={(value) => updateParams({ status: value === 'active' ? null : value, page: null })}
          options={STATUSES.map((value) => ({ value, label: t.products.statuses[value] }))} />
      </Col>

      {suppliers.isError ? (
        <ErrorAlert error={suppliers.error} onRetry={() => void suppliers.refetch()} />
      ) : suppliers.isPending ? (
        <ListSkeleton rows={4} />
      ) : suppliers.data.total === 0 ? (
        search || status !== 'active' ? (
          <Empty icon={SearchX} title={t.suppliers.noneFound} text={search ? t.inventory.nothingMatches(search) : t.suppliers.noneInList}>
            <Button variant="outline" onPress={clearFilters}>{t.suppliers.showAllActive}</Button>
          </Empty>
        ) : (
          <Empty icon={Building2} title={t.suppliers.noSuppliers} text={editable ? t.suppliers.addFirst : t.suppliers.ownerAdds}>
            {editable && <AddSupplierButton />}
          </Empty>
        )
      ) : (
        <>
          <Panel style={{ opacity: suppliers.isPlaceholderData ? 0.6 : 1 }}>
            <Divided label={t.suppliers.caption}>
              {suppliers.data.items.map((supplier) => (
                <SupplierRow key={supplier.id} supplier={supplier} onEdit={editable ? () => setEditing(supplier) : undefined}
                  onSetActive={(active) => setActive.mutate({ supplier, active })} />
              ))}
            </Divided>
          </Panel>
          <Pagination page={page} total={suppliers.data.total} onPageChange={(next) => updateParams({ page: next === 1 ? null : String(next) })} />
        </>
      )}

      <SupplierFormDialog supplier={editing} open={editing !== undefined} onOpenChange={() => setEditing(undefined)} />
    </>
  )
}

function SupplierRow({ supplier, onEdit, onSetActive }: {
  supplier: Supplier
  onEdit?: () => void
  onSetActive: (active: boolean) => void
}) {
  const t = useT()
  const colors = useColors()
  const { phone, email } = supplier
  return (
    // Not one big button for screen readers: they would never reach the ones inside it.
    <Pressable onPress={onEdit} disabled={!onEdit} accessible={false} style={{ paddingLeft: 18, paddingRight: 8, paddingVertical: 14 }}>
      <Row gap={10} align="flex-start">
        <Col gap={4} style={{ flex: 1, minWidth: 0, alignItems: 'flex-start' }}>
          <Row gap={8} wrap>
            <T weight="medium" onPress={onEdit} accessibilityRole={onEdit ? 'button' : undefined}>{supplier.name}</T>
            {!supplier.active && <Badge tone="outline">{t.products.archivedBadge}</Badge>}
          </Row>
          {supplier.contact_name && <T>{supplier.contact_name}</T>}
          {supplier.notes && <T size="xs" color="mutedForeground" numberOfLines={2}>{supplier.notes}</T>}
          {/* A tap on a phone or email calls or writes, it doesn't also open the form behind it. */}
          <Row gap={16} wrap style={{ marginTop: 4, rowGap: 8 }}>
            {phone && (
              <Pressable onPress={() => call(phone)} accessibilityRole="link" hitSlop={8}>
                <Row gap={6}><Phone size={14} color={colors.mutedForeground} /><T figures>{phone}</T></Row>
              </Pressable>
            )}
            {email && (
              <Pressable onPress={() => writeTo(email)} accessibilityRole="link" hitSlop={8}>
                <Row gap={6}><Mail size={14} color={colors.mutedForeground} /><T>{email}</T></Row>
              </Pressable>
            )}
          </Row>
        </Col>
        <Col style={{ alignItems: 'flex-end' }}>
          <T weight="medium" figures>{supplier.product_count}</T>
          <T size="xs" color="mutedForeground">{t.suppliers.products}</T>
        </Col>
        {onEdit && (
          <RowMenu label={t.inventory.actionsFor(supplier.name)} actions={[
            { icon: Pencil, label: t.products.edit, onPress: onEdit },
            supplier.active
              ? { icon: Archive, label: t.products.archive, onPress: () => onSetActive(false) }
              : { icon: ArchiveRestore, label: t.products.restore, onPress: () => onSetActive(true) },
          ]} />
        )}
      </Row>
    </Pressable>
  )
}

function AddSupplierButton() {
  const [open, setOpen] = useState(false)
  const t = useT()
  return (
    <>
      <Button icon={Plus} onPress={() => setOpen(true)}>{t.suppliers.add}</Button>
      <SupplierFormDialog open={open} onOpenChange={setOpen} />
    </>
  )
}
