import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { sanitizeSearchTerm } from '@/lib/search-filter'
import type { Teacher, QualificationLevel, EmploymentStatus } from '@/types'

export interface TeacherWithSchool extends Teacher {
  schools: {
    id: string
    name: string
    school_type: string
    unit_id: string
  } | null
}

export interface TeachersFilter {
  search?: string
  qualification_level?: string
  employment_status?: string
  school_id?: string
  page?: number
  page_size?: number
}

const VALID_QUALIFICATIONS: QualificationLevel[] = ['certificate', 'diploma', 'degree', 'masters', 'phd']
const VALID_STATUSES: EmploymentStatus[] = ['permanent', 'contract', 'volunteer', 'on_leave', 'terminated']

export async function getTeachers(filter: TeachersFilter = {}) {
  const supabase = await createClient()
  const { page = 1, page_size = 25 } = filter
  const from = (page - 1) * page_size
  const to = from + page_size - 1

  let query = supabase
    .from('teachers')
    .select(`
      *,
      schools:assigned_school_id (
        id, name, school_type, unit_id
      )
    `, { count: 'exact' })
    .eq('data_mode', DATA_MODE)
    .eq('is_active', true)
    .order('full_name', { ascending: true })
    .range(from, to)

  const qual = filter.qualification_level as QualificationLevel | undefined
  const status = filter.employment_status as EmploymentStatus | undefined

  if (qual && VALID_QUALIFICATIONS.includes(qual)) {
    query = query.eq('qualification_level', qual)
  }
  if (status && VALID_STATUSES.includes(status)) {
    query = query.eq('employment_status', status)
  }
  if (filter.school_id) {
    query = query.eq('assigned_school_id', filter.school_id)
  }
  const cleanSearch = sanitizeSearchTerm(filter.search)
  if (cleanSearch) {
    const pattern = `%${cleanSearch}%`
    query = query.or(`full_name.ilike.${pattern},subject_specialization.ilike.${pattern}`)
  }

  const { data, error, count } = await query
  if (error) throw new Error(error.message)

  return {
    data: (data ?? []) as TeacherWithSchool[],
    count: count ?? 0,
    page,
    page_size,
  }
}

export async function getTeacherById(id: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('teachers')
    .select(`
      *,
      schools:assigned_school_id (
        id, name, school_type, unit_id
      )
    `)
    .eq('id', id)
    .eq('data_mode', DATA_MODE)
    .single()

  if (error) throw new Error(error.message)
  return data as TeacherWithSchool
}

export async function getTeacherAssignmentHistory(teacher_id: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('teacher_assignment_events')
    .select(`
      *,
      schools:school_id (id, name)
    `)
    .eq('teacher_id', teacher_id)
    .eq('data_mode', DATA_MODE)
    .order('effective_date', { ascending: false })

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getSchoolTeacherStats(school_id: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('teachers')
    .select('id, qualification_level, employment_status, gender, subject_specialization')
    .eq('assigned_school_id', school_id)
    .eq('data_mode', DATA_MODE)
    .eq('is_active', true)

  if (error) throw new Error(error.message)

  const teachers = data ?? []
  const byQual: Record<string, number> = {}
  const byStatus: Record<string, number> = {}

  for (const t of teachers) {
    const qualification = t.qualification_level ?? 'unspecified'
    byQual[qualification] = (byQual[qualification] ?? 0) + 1
    byStatus[t.employment_status] = (byStatus[t.employment_status] ?? 0) + 1
  }

  return {
    total: teachers.length,
    female: teachers.filter((t) => t.gender === 'female').length,
    male: teachers.filter((t) => t.gender === 'male').length,
    by_qualification: byQual,
    by_status: byStatus,
  }
}