'use server'

import { getAnchorDate, getDaysBeforeAnchor } from '@/lib/data-anchor'
import { ACTIVE_ENROLLMENT_STATUSES } from '@/lib/supabase/paginate'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { DATA_MODE } from '@/config/data-mode'
import { requireAuthorizedCapability } from '@/lib/auth/permissions'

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

  const auth = await requireAuthorizedCapability('schools:create')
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

  const auth = await requireAuthorizedCapability('schools:edit')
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

export async function recalculateSchoolQualityAction(schoolId: string): Promise<{ error: string | null }> {
  const auth = await requireAuthorizedCapability('quality:recalculate')
  if (auth.error !== null) return { error: auth.error }

  const sinceIso = await getDaysBeforeAnchor(30)
  const anchor = await getAnchorDate()
  const studentCount = () =>
    auth.supabase
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', schoolId)
      .eq('data_mode', DATA_MODE)
      .in('enrollment_status', ACTIVE_ENROLLMENT_STATUSES)

  const [schoolRes, studentsRes, coveredRes, teachersRes, attendanceRes, resourceRes] = await Promise.all([
    auth.supabase
      .from('schools')
      .select('id, emis_code, established_year, total_classrooms, has_electricity, has_water, has_latrine')
      .eq('id', schoolId)
      .eq('data_mode', DATA_MODE)
      .maybeSingle(),
    studentCount(),
    studentCount().not('distance_to_school_km', 'is', null).not('birth_year', 'is', null),
    auth.supabase
      .from('teachers')
      .select('id', { count: 'exact', head: true })
      .eq('assigned_school_id', schoolId)
      .eq('data_mode', DATA_MODE)
      .eq('is_active', true),
    auth.supabase
      .from('attendance_events')
      .select('event_date')
      .eq('school_id', schoolId)
      .eq('data_mode', DATA_MODE)
      .gte('event_date', sinceIso)
      .order('event_date', { ascending: false })
      .limit(1),
    auth.supabase
      .from('resource_events')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', schoolId)
      .eq('data_mode', DATA_MODE),
  ])

  for (const res of [schoolRes, studentsRes, coveredRes, teachersRes, attendanceRes, resourceRes]) {
    if (res.error) return { error: res.error.message }
  }
  const school = schoolRes.data
  if (!school) return { error: 'School not found' }

  const missingFields: string[] = []
  if (!school.emis_code) missingFields.push('emis_code')
  if (school.established_year == null) missingFields.push('established_year')
  if (school.total_classrooms == null) missingFields.push('total_classrooms')
  if (school.has_electricity == null) missingFields.push('has_electricity')
  if (school.has_water == null) missingFields.push('has_water')
  if (school.has_latrine == null) missingFields.push('has_latrine')
  if ((studentsRes.count ?? 0) === 0) missingFields.push('enrolled_students')
  if ((teachersRes.count ?? 0) === 0) missingFields.push('active_teachers')
  if ((resourceRes.count ?? 0) === 0) missingFields.push('resource_events')

  const studentTotal = studentsRes.count ?? 0
  const studentFieldCoverage = studentTotal > 0 ? (coveredRes.count ?? 0) / studentTotal : 0

  const completeness = Number(
    Math.min(1, Math.max(0.1, ((9 - missingFields.length) / 9) * 0.75 + studentFieldCoverage * 0.25)).toFixed(3)
  )

  const latestAttendanceDate = attendanceRes.data?.[0]?.event_date
  let stalenessDays = 30
  if (latestAttendanceDate) {
    const diffMs = new Date(`${anchor}T00:00:00Z`).getTime() - new Date(`${latestAttendanceDate}T00:00:00Z`).getTime()
    stalenessDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
  }
  const freshness = Number(Math.max(0.2, Math.min(1, 1 - stalenessDays / 45)).toFixed(3))

  const hasStudents = studentTotal > 0
  const hasTeachers = (teachersRes.count ?? 0) > 0
  const consistency = hasStudents && hasTeachers ? 0.95 : hasStudents || hasTeachers ? 0.7 : 0.45
  const composite = Number(((completeness + freshness + consistency) / 3).toFixed(3))

  const { error } = await auth.supabase.from('data_quality_scores').insert({
    entity_type: 'school',
    entity_id: schoolId,
    completeness_score: completeness,
    freshness_score: freshness,
    consistency_score: consistency,
    composite_score: composite,
    missing_fields: missingFields,
    staleness_days: stalenessDays,
    trigger: 'manual',
    data_mode: DATA_MODE,
  })
  if (error) return { error: error.message }

  revalidatePath(`/schools/${schoolId}`)
  revalidatePath('/dashboard')
  return { error: null }
}
