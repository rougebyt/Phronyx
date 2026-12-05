'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { DATA_MODE } from '@/config/data-mode'
import { getCurrentAuthorizedContext } from '@/lib/auth/permissions'
import { parseCsvObjects } from '@/lib/csv'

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

const UpdateStudentSchema = z.object({
  id: z.string().uuid(),
  school_id: z.string().uuid('Select a school'),
  grade_level: z.number().int().min(1).max(12),
  enrollment_status: z.enum([
    'enrolled',
    'transferred_in',
    'transferred_out',
    'dropped_out',
    'graduated',
    'deceased',
  ]),
  distance_to_school_km: z.number().min(0).max(200).nullable(),
})

export async function updateStudentAction(
  _prev: CreateStudentState,
  formData: FormData
): Promise<CreateStudentState> {
  const parsed = UpdateStudentSchema.safeParse({
    id: formData.get('id'),
    school_id: formData.get('school_id'),
    grade_level: Number(formData.get('grade_level')),
    enrollment_status: formData.get('enrollment_status'),
    distance_to_school_km: parseOptionalNumber(formData.get('distance_to_school_km'), false),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid student update', success: false }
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
    .from('students')
    .select('school_id, grade_level, enrollment_status')
    .eq('id', parsed.data.id)
    .eq('data_mode', DATA_MODE)
    .single()

  if (!current) {
    return { error: 'Student not found', success: false }
  }

  const { error } = await auth.supabase
    .from('students')
    .update({
      school_id: parsed.data.school_id,
      grade_level: parsed.data.grade_level,
      enrollment_status: parsed.data.enrollment_status,
      distance_to_school_km: parsed.data.distance_to_school_km,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.data.id)
    .eq('data_mode', DATA_MODE)

  if (error) {
    return { error: `Failed to update student: ${error.message}`, success: false }
  }

  const today = new Date().toISOString().split('T')[0]!
  const events: Array<Record<string, unknown>> = []

  if (current.school_id !== parsed.data.school_id) {
    events.push({
      student_id: parsed.data.id,
      school_id: parsed.data.school_id,
      event_type: 'transfer_in',
      event_date: today,
      previous_school_id: current.school_id,
      new_school_id: parsed.data.school_id,
      grade_level: parsed.data.grade_level,
      recorded_by: auth.userId,
      data_mode: DATA_MODE,
    })
  } else if (current.enrollment_status !== parsed.data.enrollment_status) {
    const mappedType =
      parsed.data.enrollment_status === 'dropped_out' ? 'dropout' :
      parsed.data.enrollment_status === 'graduated' ? 'graduation' :
      parsed.data.enrollment_status === 'transferred_out' ? 'transfer_out' :
      parsed.data.enrollment_status === 'enrolled' ? 'readmission' :
      parsed.data.enrollment_status
    events.push({
      student_id: parsed.data.id,
      school_id: parsed.data.school_id,
      event_type: mappedType,
      event_date: today,
      grade_level: parsed.data.grade_level,
      recorded_by: auth.userId,
      data_mode: DATA_MODE,
    })
  } else if (current.grade_level !== parsed.data.grade_level) {
    events.push({
      student_id: parsed.data.id,
      school_id: parsed.data.school_id,
      event_type: parsed.data.grade_level > current.grade_level ? 'grade_promotion' : 'grade_repetition',
      event_date: today,
      grade_level: parsed.data.grade_level,
      recorded_by: auth.userId,
      data_mode: DATA_MODE,
    })
  }

  if (events.length > 0) {
    await auth.supabase.from('enrollment_events').insert(events)
  }

  revalidatePath('/students')
  revalidatePath(`/students/${parsed.data.id}`)
  revalidatePath(`/schools/${current.school_id}`)
  revalidatePath(`/schools/${parsed.data.school_id}`)
  revalidatePath('/dashboard')
  revalidatePath('/analytics')

  return { error: null, success: true }
}

const RecordOutcomeSchema = z.object({
  student_id: z.string().uuid(),
  school_id: z.string().uuid(),
  term_id: z.string().trim().min(2, 'Term is required'),
  subject_id: z.string().trim().min(2, 'Subject is required'),
  is_absent: z.boolean(),
  score: z.number().min(0).max(100).nullable(),
})

export async function recordAcademicOutcomeAction(
  _prev: CreateStudentState,
  formData: FormData
): Promise<CreateStudentState> {
  const isAbsent = formData.get('is_absent') === 'on'
  const rawScore = parseOptionalNumber(formData.get('score'), false)

  const parsed = RecordOutcomeSchema.safeParse({
    student_id: formData.get('student_id'),
    school_id: formData.get('school_id'),
    term_id: formData.get('term_id'),
    subject_id: formData.get('subject_id'),
    is_absent: isAbsent,
    score: isAbsent ? null : rawScore,
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid academic outcome', success: false }
  }
  if (!parsed.data.is_absent && parsed.data.score === null) {
    return { error: 'Enter a score or mark student as absent.', success: false }
  }

  const auth = await getCurrentAuthorizedContext([
    'super_admin',
    'organization_admin',
    'unit_admin',
    'institution_admin',
    'teacher',
  ])
  if (auth.error !== null) {
    return { error: auth.error, success: false }
  }

  const score = parsed.data.score
  const grade =
    score === null
      ? null
      : score >= 80
      ? 'A'
      : score >= 70
      ? 'B'
      : score >= 60
      ? 'C'
      : score >= 50
      ? 'D'
      : 'F'

  const { error } = await auth.supabase.from('academic_outcome_events').insert({
    student_id: parsed.data.student_id,
    school_id: parsed.data.school_id,
    term_id: parsed.data.term_id,
    subject_id: parsed.data.subject_id,
    score,
    grade,
    is_absent: parsed.data.is_absent,
    recorded_by: auth.userId,
    data_mode: DATA_MODE,
  })

  if (error) {
    return { error: `Failed to record outcome: ${error.message}`, success: false }
  }

  revalidatePath(`/students/${parsed.data.student_id}`)
  revalidatePath('/analytics')
  revalidatePath('/dashboard')

  return { error: null, success: true }
}

const BulkImportRowSchema = z.object({
  full_name: z.string().trim().min(2),
  grade_level: z.number().int().min(1).max(12),
  gender: z.enum(['male', 'female', 'not_specified']).default('not_specified'),
  birth_year: z.number().int().min(1995).max(2025).nullable(),
  distance_to_school_km: z.number().min(0).max(200).nullable(),
})

export type BulkImportState = {
  error: string | null
  success: boolean
  imported_count: number
}

export async function bulkImportStudentsAction(
  _prev: BulkImportState,
  formData: FormData
): Promise<BulkImportState> {
  const schoolId = String(formData.get('school_id') ?? '').trim()
  const csvText = String(formData.get('csv_text') ?? '')
  const enrollmentDate = String(formData.get('enrollment_date') ?? new Date().toISOString().split('T')[0]!)

  if (!z.string().uuid().safeParse(schoolId).success) {
    return { error: 'Select a valid school.', success: false, imported_count: 0 }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(enrollmentDate)) {
    return { error: 'Enter a valid enrollment date.', success: false, imported_count: 0 }
  }

  const rawRows = parseCsvObjects(csvText)
  if (rawRows.length === 0) {
    return { error: 'No CSV rows found. Include a header row and at least one student row.', success: false, imported_count: 0 }
  }
  if (rawRows.length > 500) {
    return { error: 'Maximum 500 students per CSV import.', success: false, imported_count: 0 }
  }

  const validRows: Array<z.infer<typeof BulkImportRowSchema>> = []
  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i]!
    const parsedRow = BulkImportRowSchema.safeParse({
      full_name: r['full_name'] ?? r['name'] ?? '',
      grade_level: Number(r['grade_level'] ?? r['grade'] ?? ''),
      gender: (r['gender'] || 'not_specified').toLowerCase(),
      birth_year: r['birth_year'] ? Math.trunc(Number(r['birth_year'])) : null,
      distance_to_school_km: r['distance_to_school_km'] ? Number(r['distance_to_school_km']) : null,
    })
    if (!parsedRow.success) {
      return {
        error: `Row ${i + 2}: ${parsedRow.error.issues[0]?.message ?? 'Invalid student fields'}`,
        success: false,
        imported_count: 0,
      }
    }
    validRows.push(parsedRow.data)
  }

  const auth = await getCurrentAuthorizedContext([
    'super_admin',
    'organization_admin',
    'unit_admin',
    'institution_admin',
  ])
  if (auth.error !== null) {
    return { error: auth.error, success: false, imported_count: 0 }
  }

  const insertRows = validRows.map((row) => ({
    school_id: schoolId,
    full_name: row.full_name,
    grade_level: row.grade_level,
    gender: row.gender,
    birth_year: row.birth_year,
    distance_to_school_km: row.distance_to_school_km,
    enrollment_status: 'enrolled' as const,
    enrollment_date: enrollmentDate,
    data_mode: DATA_MODE,
  }))

  const { data: created, error } = await auth.supabase
    .from('students')
    .insert(insertRows)
    .select('id, grade_level')

  if (error || !created) {
    return {
      error: `Failed to import students: ${error?.message ?? 'Unknown error'}`,
      success: false,
      imported_count: 0,
    }
  }

  const enrollmentEvents = created.map((st) => ({
    student_id: st.id,
    school_id: schoolId,
    event_type: 'initial_enrollment',
    event_date: enrollmentDate,
    grade_level: st.grade_level,
    recorded_by: auth.userId,
    data_mode: DATA_MODE,
  }))
  await auth.supabase.from('enrollment_events').insert(enrollmentEvents)

  revalidatePath('/students')
  revalidatePath('/dashboard')
  revalidatePath('/attendance')
  revalidatePath(`/schools/${schoolId}`)

  return { error: null, success: true, imported_count: created.length }
}
