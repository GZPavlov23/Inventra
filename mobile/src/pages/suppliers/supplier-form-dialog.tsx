import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'
import { FormField, Input } from '@/components/ui/field'
import { Alert } from '@/components/ui/small'
import { toast } from '@/components/ui/toast'
import { useT } from '@/i18n/language-context'
import { toApiError } from '@/lib/api'
import { type Supplier, suppliersApi, type SupplierInput } from '@/lib/suppliers-api'

const EMPTY_SUPPLIER: SupplierInput = { name: '', contact_name: '', phone: '', email: '', notes: '' }

function toFormValues(supplier: Supplier): SupplierInput {
  return {
    name: supplier.name,
    contact_name: supplier.contact_name ?? '',
    phone: supplier.phone ?? '',
    email: supplier.email ?? '',
    notes: supplier.notes ?? '',
  }
}

type Props = {
  // With a supplier it edits that supplier; without one it creates a new supplier.
  supplier?: Supplier
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SupplierFormDialog({ supplier, open, onOpenChange }: Props) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={supplier ? t.suppliers.editTitle : t.suppliers.add}
      description={supplier ? t.suppliers.editText : t.suppliers.addText}>
      <SupplierForm key={supplier?.id} supplier={supplier} onClose={() => onOpenChange(false)} />
    </Dialog>
  )
}

function SupplierForm({ supplier, onClose }: { supplier?: Supplier; onClose: () => void }) {
  const queryClient = useQueryClient()
  const t = useT()
  const initialValues = supplier ? toFormValues(supplier) : EMPTY_SUPPLIER
  const [form, setForm] = useState<SupplierInput>(initialValues)

  const save = useMutation({
    mutationFn: (values: SupplierInput) => (supplier ? suppliersApi.update(supplier.id, values) : suppliersApi.create(values)),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['suppliers'] })
      // Products show their supplier's name.
      void queryClient.invalidateQueries({ queryKey: ['products'] })
      toast.success(supplier ? t.products.saved(saved.name) : t.products.added(saved.name))
      onClose()
    },
  })

  const update = (field: keyof SupplierInput) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    if (save.isError) save.reset()
  }

  const error = save.error ? toApiError(save.error) : null
  // The server's only conflict is a name that is already taken.
  const fieldErrors: Record<string, string> = error?.code === 'conflict' ? { name: error.message } : (error?.fieldErrors ?? {})
  const hasChanges = JSON.stringify(form) !== JSON.stringify(initialValues)

  return (
    <>
      {error && Object.keys(fieldErrors).length === 0 && <Alert destructive>{error.message}</Alert>}
      <FormField label={t.suppliers.companyName} required error={fieldErrors.name}>
        <Input maxLength={200} invalid={Boolean(fieldErrors.name)} accessibilityLabel={t.suppliers.companyName} value={form.name} onChangeText={update('name')} />
      </FormField>
      <FormField label={t.suppliers.contactPerson} error={fieldErrors.contact_name}>
        <Input maxLength={120} invalid={Boolean(fieldErrors.contact_name)} accessibilityLabel={t.suppliers.contactPerson}
          value={form.contact_name} onChangeText={update('contact_name')} />
      </FormField>
      <FormField label={t.suppliers.phone} error={fieldErrors.phone}>
        <Input keyboardType="phone-pad" maxLength={32} invalid={Boolean(fieldErrors.phone)} accessibilityLabel={t.suppliers.phone}
          value={form.phone} onChangeText={update('phone')} />
      </FormField>
      <FormField label={t.suppliers.email} error={fieldErrors.email}>
        <Input keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={254} invalid={Boolean(fieldErrors.email)}
          accessibilityLabel={t.suppliers.email} value={form.email} onChangeText={update('email')} />
      </FormField>
      <FormField label={t.suppliers.notes} error={fieldErrors.notes} hint={t.suppliers.notesHint}>
        <Input multiline maxLength={500} invalid={Boolean(fieldErrors.notes)} accessibilityLabel={t.suppliers.notes}
          value={form.notes} onChangeText={update('notes')} />
      </FormField>
      <DialogFooter>
        <Button variant="outline" onPress={onClose}>{t.common.cancel}</Button>
        <Button loading={save.isPending} disabled={form.name.trim() === '' || (Boolean(supplier) && !hasChanges)} onPress={() => save.mutate(form)}>
          {supplier ? t.products.saveChanges : t.suppliers.add}
        </Button>
      </DialogFooter>
    </>
  )
}
