'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { DATA_MODE } from '@/config/data-mode'
import { getCurrentAuthorizedContext } from '@/lib/auth/permissions'

const CreateSchoolSchema = z.object({
  name: z.string().trim().min(2, 'School name is required'),
  alternate_name: z.string().trim().optional(),
  unit_id: z.string().uuid('Select an organizational unit'),
  school_type: z.enum(['primary', 'secondary', 'preparatory', 'tvet', 'special_needs', 'informal']),
  operational_status: z.enum(['active', 'inactive', 'under_construction', 'merged', 'closed']),
  emis_code: z.string().trim().optional(),
  established_year: z.number().int().min(1850).max(2100).nullable(),
  total_classrooms: z.number().int().min(0).max(500).nullable(),
  has_electricity: z.boolean(),
  has_water: z.boolean(),
  has_latrine: z.boolean(),
})

export type CreateSchoolState = {
  error: string | null
  success: boolean
}

function parseOptionalInt(value: FormDataEntryValue | null): number | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return null
  const num = Number(raw)
  return Number.isFinite(num) ? Math.trunc(num) : NaN
}

export async function createSchoolAction(
  _prev: CreateSchoolState,
  formData: FormData
): Promise<CreateSchoolState> {
  const parsed = CreateSchoolSchema.safeParse({
    name: formData.get('name'),
    alternate_name: formData.get('alternate_name') || undefined,
    unit_id: formData.get('unit_id'),
    school_type: formData.get('school_type'),
    operational_status: formData.get('operational_status'),
    emis_code: formData.get('emis_code') || undefined,
    established_year: parseOptionalInt(formData.get('established_year')),
    total_classrooms: parseOptionalInt(formData.get('total_classrooms')),
    has_electricity: formData.get('has_electricity') === 'on',
    has_water: formData.get('has_water') === 'on',
    has_latrine: formData.get('has_latrine') === 'on',
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Invalid school details',
      success: false,
    }
  }

  const auth = await getCurrentAuthorizedContext(['super_admin', 'organization_admin', 'unit_admin'])
  if (auth.error !== null) {
    return { error: auth.error, success: false }
  }

  const { error } = await auth.supabase.from('schools').insert({
    name: parsed.data.name,
    alternate_name: parsed.data.alternate_name || null,
    unit_id: parsed.data.unit_id,
    school_type: parsed.data.school_type,
    operational_status: parsed.data.operational_status,
    emis_code: parsed.data.emis_code || null,
    established_year: parsed.data.established_year,
    total_classrooms: parsed.data.total_classrooms,
    has_electricity: parsed.data.has_electricity,
    has_water: parsed.data.has_water,
    has_latrine: parsed.data.has_latrine,
    data_mode: DATA_MODE,
  })

  if (error) {
    return { error: `Failed to create school: ${error.message}`, success: false }
  }

  revalidatePath('/schools')
  revalidatePath('/dashboard')
  revalidatePath('/attendance')
  revalidatePath('/inventory')
  revalidatePath('/documents')
  revalidatePath('/simulation')

  return { error: null, success: true }
}

const UpdateSchoolSchema = z.object({
  id: z.string().uuid(),
  alternate_name: z.string().trim().optional(),
  operational_status: z.enum(['active', 'inactive', 'under_construction', 'merged', 'closed']),
  total_classrooms: z.number().int().min(0).max(500).nullable(),
  has_electricity: z.boolean(),
  has_water: z.boolean(),
  has_latrine: z.boolean(),
})

export async function updateSchoolAction(
  _prev: CreateSchoolState,
  formData: FormData
): Promise<CreateSchoolState> {
  const parsed = UpdateSchoolSchema.safeParse({
    id: formData.get('id'),
    alternate_name: formData.get('alternate_name') || undefined,
    operational_status: formData.get('operational_status'),
    total_classrooms: parseOptionalInt(formData.get('total_classrooms')),
    has_electricity: formData.get('has_electricity') === 'on',
    has_water: formData.get('has_water') === 'on',
    has_latrine: formData.get('has_latrine') === 'on',
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid school update', success: false }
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

  const { error } = await auth.supabase
    .from('schools')
    .update({
      alternate_name: parsed.data.alternate_name || null,
      operational_status: parsed.data.operational_status,
      total_classrooms: parsed.data.total_classrooms,
      has_electricity: parsed.data.has_electricity,
      has_water: parsed.data.has_water,
      has_latrine: parsed.data.has_latrine,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.data.id)
    .eq('data_mode', DATA_MODE)

  if (error) {
    return { error: `Failed to update school: ${error.message}`, success: false }
  }

  revalidatePath('/schools')
  revalidatePath(`/schools/${parsed.data.id}`)
  revalidatePath('/dashboard')
  revalidatePath('/analytics')
  revalidatePath('/simulation')

  return { error: null, success: true }
}
