import { getDaysBeforeAnchor } from '@/lib/data-anchor'
import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { sanitizeSearchTerm } from '@/lib/search-filter'
import type { Student, Gender, EnrollmentStatus } from '@/types'

export interface StudentWithSchool extends Student {
  schools: {
    id: string
    name: string
    school_type: string
  } | null
}

export interface StudentsFilter {
  search?: string
  gender?: string
  enrollment_status?: string
  grade_level?: string
  school_id?: string
  page?: number
  page_size?: number
}

const VALID_GENDERS: Gender[] = ['male', 'female', 'not_specified']
const VALID_STATUSES: EnrollmentStatus[] = [
  'enrolled', 'transferred_in', 'transferred_out',
  'dropped_out', 'graduated', 'deceased',
]

export async function getStudents(filter: StudentsFilter = {}) {
  const supabase = await createClient()
  const { page = 1, page_size = 25 } = filter
  const from = (page - 1) * page_size
  const to = from + page_size - 1

  let query = supabase
    .from('students')
    .select(`
      *,
      schools:school_id (
        id, name, school_type
      )
    `, { count: 'exact' })
    .eq('data_mode', DATA_MODE)
    .order('full_name', { ascending: true })
    .range(from, to)

  const gender = filter.gender as Gender | undefined
  const status = filter.enrollment_status as EnrollmentStatus | undefined

  if (gender && VALID_GENDERS.includes(gender)) {
    query = query.eq('gender', gender)
  }
  if (status && VALID_STATUSES.includes(status)) {
    query = query.eq('enrollment_status', status)
  } else {
    // Default to enrolled only
    query = query.eq('enrollment_status', 'enrolled')
  }
  if (filter.grade_level) {
    query = query.eq('grade_level', parseInt(filter.grade_level))
  }
  if (filter.school_id) {
    query = query.eq('school_id', filter.school_id)
  }
  const cleanSearch = sanitizeSearchTerm(filter.search)
  if (cleanSearch) {
    query = query.ilike('full_name', `%${cleanSearch}%`)
  }

  const { data, error, count } = await query
  if (error) throw new Error(error.message)

  return {
    data: (data ?? []) as StudentWithSchool[],
    count: count ?? 0,
    page,
    page_size,
  }
}

export async function getStudentById(id: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('students')
    .select(`
      *,
      schools:school_id (
        id, name, school_type
      )
    `)
    .eq('id', id)
    .eq('data_mode', DATA_MODE)
    .single()

  if (error) throw new Error(error.message)
  return data as StudentWithSchool
}

export async function getStudentAttendanceSummary(student_id: string) {
  const supabase = await createClient()

  const since = await getDaysBeforeAnchor(30)

  const { data, error } = await supabase
    .from('attendance_events')
    .select('status, event_date')
    .eq('student_id', student_id)
    .eq('data_mode', DATA_MODE)
    .gte('event_date', since)
    .order('event_date', { ascending: false })

  if (error) throw new Error(error.message)

  const events = data ?? []
  const total = events.length
  const present = events.filter((e) => e.status === 'present').length
  const absent = events.filter((e) => e.status === 'absent').length
  const late = events.filter((e) => e.status === 'late').length
  const counted = present + absent + late
  const rate = counted > 0 ? (present + late) / counted : null

  // Consecutive absences from most recent
  let consecutiveAbsences = 0
  for (const event of events) {
    if (event.status === 'absent') consecutiveAbsences++
    else break
  }

  return {
    total_records: total,
    present,
    absent,
    late,
    attendance_rate: rate,
    consecutive_absences: consecutiveAbsences,
    recent_events: events.slice(0, 14), // last 14 days for mini calendar
  }
}

export async function getStudentAcademicSummary(student_id: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('academic_outcome_events')
    .select('id, term_id, subject_id, grade, score, is_absent, created_at')
    .eq('student_id', student_id)
    .eq('data_mode', DATA_MODE)
    .order('term_id', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  const outcomes = data ?? []
  const scores = outcomes.filter((o) => o.score !== null).map((o) => o.score as number)
  const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null
  const failing = outcomes.filter((o) => o.score !== null && (o.score as number) < 50).length

  return {
    outcomes,
    average_score: avg !== null ? Math.round(avg * 10) / 10 : null,
    failing_subjects: failing,
    total_exams: outcomes.length,
  }
}

export async function getStudentEnrollmentHistory(student_id: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('enrollment_events')
    .select(`
      *,
      schools:school_id (id, name)
    `)
    .eq('student_id', student_id)
    .eq('data_mode', DATA_MODE)
    .order('event_date', { ascending: false })

  if (error) throw new Error(error.message)
  return data ?? []
}