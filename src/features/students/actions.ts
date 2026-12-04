'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { DATA_MODE } from '@/config/data-mode'
import { getCurrentAuthorizedContext } from '@/lib/auth/permissions'

const CreateStudentSchema = z.object({
  full_name: z.string().trim().min(2, 'Student full name is required'),
  school_id: z.string().uuid('Select a school'),
  gender: z.enum(['male', 'female', 'not_specified']),
  birth_year: z.number().int().min(1995).max(2025).nullable(),
  grade_level: z.number().int().min(1).max(12),
  enrollment_status: z.enum(['enrolled', 'transferred_in']),
  enrollment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid enrollment date'),
  distance_to_school_km: z.number().min(0).max(200).nullable(),
})

export type CreateStudentState = {
  error: string | null
  success: boolean
}

function parseOptionalNumber(value: FormDataEntryValue | null, integer: boolean): number | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return null
  const num = Number(raw)
  if (!Number.isFinite(num)) return NaN
  return integer ? Math.trunc(num) : num
}

export async function createStudentAction(
  _prev: CreateStudentState,
  formData: FormData
): Promise<CreateStudentState> {
  const parsed = CreateStudentSchema.safeParse({
    full_name: formData.get('full_name'),
    school_id: formData.get('school_id'),
    gender: formData.get('gender'),
    birth_year: parseOptionalNumber(formData.get('birth_year'), true),
    grade_level: Number(formData.get('grade_level')),
    enrollment_status: formData.get('enrollment_status'),
    enrollment_date: formData.get('enrollment_date'),
    distance_to_school_km: parseOptionalNumber(formData.get('distance_to_school_km'), false),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Invalid student details',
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

  const { data: created, error } = await auth.supabase
    .from('students')
    .insert({
      ...parsed.data,
      data_mode: DATA_MODE,
    })
    .select('id')
    .single()

  if (error || !created) {
    return { error: `Failed to enroll student: ${error?.message ?? 'Unknown error'}`, success: false }
  }

  await auth.supabase.from('enrollment_events').insert({
    student_id: created.id,
    school_id: parsed.data.school_id,
    event_type: parsed.data.enrollment_status === 'transferred_in' ? 'transfer_in' : 'initial_enrollment',
    event_date: parsed.data.enrollment_date,
    grade_level: parsed.data.grade_level,
    recorded_by: auth.userId,
    data_mode: DATA_MODE,
  })

  revalidatePath('/students')
  revalidatePath('/dashboard')
  revalidatePath('/attendance')
  revalidatePath(`/schools/${parsed.data.school_id}`)

  return { error: null, success: true }
}
