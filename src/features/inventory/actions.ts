'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { DATA_MODE } from '@/config/data-mode'
import { getCurrentAuthorizedContext } from '@/lib/auth/permissions'

const RecordResourceEventSchema = z.object({
  school_id: z.string().uuid('Invalid school ID'),
  resource_type: z.string().trim().min(2, 'Resource type is required'),
  event_type: z.enum(['delivery', 'issue', 'transfer', 'maintenance', 'loss', 'return']),
  quantity: z.number().int().positive('Quantity must be greater than zero'),
  unit: z.string().trim().optional(),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date'),
  notes: z.string().trim().optional(),
})

export type RecordResourceEventState = {
  error: string | null
  success: boolean
}

export async function recordResourceEventAction(
  _prev: RecordResourceEventState,
  formData: FormData
): Promise<RecordResourceEventState> {
  const parsed = RecordResourceEventSchema.safeParse({
    school_id: formData.get('school_id'),
    resource_type: formData.get('resource_type'),
    event_type: formData.get('event_type'),
    quantity: Number(formData.get('quantity')),
    unit: formData.get('unit') || undefined,
    event_date: formData.get('event_date'),
    notes: formData.get('notes') || undefined,
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Invalid resource event details',
      success: false,
    }
  }

  const auth = await getCurrentAuthorizedContext([
    'super_admin',
    'organization_admin',
    'unit_admin',
    'institution_admin',
  ])
  if (auth.error !== null) {
    return { error: auth.error, success: false }
  }

  const { error } = await auth.supabase.from('resource_events').insert({
    school_id: parsed.data.school_id,
    resource_type: parsed.data.resource_type,
    event_type: parsed.data.event_type,
    quantity: parsed.data.quantity,
    unit: parsed.data.unit || null,
    event_date: parsed.data.event_date,
    notes: parsed.data.notes || null,
    recorded_by: auth.userId,
    data_mode: DATA_MODE,
  })

  if (error) {
    return { error: `Failed to record resource event: ${error.message}`, success: false }
  }

  revalidatePath('/inventory')
  revalidatePath(`/inventory/${parsed.data.school_id}`)
  revalidatePath(`/schools/${parsed.data.school_id}`)

  return { error: null, success: true }
}
