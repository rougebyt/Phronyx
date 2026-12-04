'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { DATA_MODE } from '@/config/data-mode'
import { getCurrentAuthorizedContext } from '@/lib/auth/permissions'

const CreateTeacherSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required'),
  assigned_school_id: z.string().uuid('Select a school'),
  gender: z.enum(['male', 'female', 'not_specified']),
  birth_year: z.number().int().min(1940).max(2010).nullable(),
  qualification_level: z.enum(['certificate', 'diploma', 'degree', 'masters', 'phd']),
  subject_specialization: z.string().trim().min(2, 'Subject specialization is required'),
  secondary_subjects: z.array(z.string()).nullable(),
  employment_status: z.enum(['permanent', 'contract', 'volunteer', 'on_leave', 'terminated']),
  years_of_experience: z.number().int().min(0).max(60).nullable(),
})

export type CreateTeacherState = {
  error: string | null
  success: boolean
}

function parseOptionalInt(value: FormDataEntryValue | null): number | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return null
  const num = Number(raw)
  return Number.isFinite(num) ? Math.trunc(num) : NaN
}

export async function createTeacherAction(
  _prev: CreateTeacherState,
  formData: FormData
): Promise<CreateTeacherState> {
  const rawSecondary = String(formData.get('secondary_subjects') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const parsed = CreateTeacherSchema.safeParse({
    full_name: formData.get('full_name'),
    assigned_school_id: formData.get('assigned_school_id'),
    gender: formData.get('gender'),
    birth_year: parseOptionalInt(formData.get('birth_year')),
    qualification_level: formData.get('qualification_level'),
    subject_specialization: formData.get('subject_specialization'),
    secondary_subjects: rawSecondary.length > 0 ? rawSecondary : null,
    employment_status: formData.get('employment_status'),
    years_of_experience: parseOptionalInt(formData.get('years_of_experience')),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Invalid teacher details',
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
    .from('teachers')
    .insert({
      ...parsed.data,
      is_active: parsed.data.employment_status !== 'terminated',
      data_mode: DATA_MODE,
    })
    .select('id')
    .single()

  if (error || !created) {
    return { error: `Failed to add teacher: ${error?.message ?? 'Unknown error'}`, success: false }
  }

  await auth.supabase.from('teacher_assignment_events').insert({
    teacher_id: created.id,
    school_id: parsed.data.assigned_school_id,
    effective_date: new Date().toISOString().split('T')[0]!,
    assignment_type: 'primary_assignment',
    data_mode: DATA_MODE,
  })

  revalidatePath('/teachers')
  revalidatePath('/dashboard')
  revalidatePath(`/schools/${parsed.data.assigned_school_id}`)

  return { error: null, success: true }
}

const UpdateTeacherSchema = z.object({
  id: z.string().uuid(),
  assigned_school_id: z.string().uuid('Select a school'),
  qualification_level: z.enum(['certificate', 'diploma', 'degree', 'masters', 'phd']),
  subject_specialization: z.string().trim().min(2, 'Subject specialization is required'),
  employment_status: z.enum(['permanent', 'contract', 'volunteer', 'on_leave', 'terminated']),
  years_of_experience: z.number().int().min(0).max(60).nullable(),
})

export async function updateTeacherAction(
  _prev: CreateTeacherState,
  formData: FormData
): Promise<CreateTeacherState> {
  const parsed = UpdateTeacherSchema.safeParse({
    id: formData.get('id'),
    assigned_school_id: formData.get('assigned_school_id'),
    qualification_level: formData.get('qualification_level'),
    subject_specialization: formData.get('subject_specialization'),
    employment_status: formData.get('employment_status'),
    years_of_experience: parseOptionalInt(formData.get('years_of_experience')),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid teacher update', success: false }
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

  const { data: current } = await auth.supabase
    .from('teachers')
    .select('assigned_school_id, employment_status')
    .eq('id', parsed.data.id)
    .eq('data_mode', DATA_MODE)
    .single()

  if (!current) {
    return { error: 'Teacher not found', success: false }
  }

  const isActive = parsed.data.employment_status !== 'terminated'
  const { error } = await auth.supabase
    .from('teachers')
    .update({
      assigned_school_id: parsed.data.assigned_school_id,
      qualification_level: parsed.data.qualification_level,
      subject_specialization: parsed.data.subject_specialization,
      employment_status: parsed.data.employment_status,
      years_of_experience: parsed.data.years_of_experience,
      is_active: isActive,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.data.id)
    .eq('data_mode', DATA_MODE)

  if (error) {
    return { error: `Failed to update teacher: ${error.message}`, success: false }
  }

  const today = new Date().toISOString().split('T')[0]!
  if (current.assigned_school_id !== parsed.data.assigned_school_id) {
    await auth.supabase
      .from('teacher_assignment_events')
      .update({ end_date: today })
      .eq('teacher_id', parsed.data.id)
      .is('end_date', null)

    await auth.supabase.from('teacher_assignment_events').insert({
      teacher_id: parsed.data.id,
      school_id: parsed.data.assigned_school_id,
      effective_date: today,
      assignment_type: 'transfer',
      data_mode: DATA_MODE,
    })
  } else if (parsed.data.employment_status === 'terminated' && current.employment_status !== 'terminated') {
    await auth.supabase
      .from('teacher_assignment_events')
      .update({ end_date: today })
      .eq('teacher_id', parsed.data.id)
      .is('end_date', null)
  }

  revalidatePath('/teachers')
  revalidatePath(`/teachers/${parsed.data.id}`)
  revalidatePath(`/schools/${current.assigned_school_id}`)
  revalidatePath(`/schools/${parsed.data.assigned_school_id}`)
  revalidatePath('/dashboard')

  return { error: null, success: true }
}
