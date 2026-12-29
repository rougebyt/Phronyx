import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { ACTIVE_ENROLLMENT_STATUSES, fetchAllRows } from '@/lib/supabase/paginate'

export interface AttendanceStudent {
  id: string
  full_name: string
  gender: string
  grade_level: number
  distance_to_school_km: number | null
}

export interface AttendanceRecord {
  student_id: string
  status: 'present' | 'absent' | 'late' | 'excused'
  notes?: string
}

export interface DailyAttendanceSummary {
  event_date: string
  school_id: string
  total: number
  present: number
  absent: number
  late: number
  excused: number
  attendance_rate: number
}

export async function getStudentsForAttendance(school_id: string, grade_level: number) {
  const supabase = await createClient()
  const rows = await fetchAllRows((from, to) =>
    supabase
      .from('students')
      .select('id, full_name, gender, grade_level, distance_to_school_km')
      .eq('school_id', school_id)
      .eq('grade_level', grade_level)
      .in('enrollment_status', ACTIVE_ENROLLMENT_STATUSES)
      .eq('data_mode', DATA_MODE)
      .order('full_name', { ascending: true })
      .order('id')
      .range(from, to)
  )
  return rows as AttendanceStudent[]
}

export async function getExistingAttendance(
  school_id: string,
  grade_level: number,
  event_date: string
) {
  const supabase = await createClient()
  const rows = await fetchAllRows((from, to) =>
    supabase
      .from('attendance_events')
      .select('id, student_id, status, notes, students!inner(grade_level)')
      .eq('school_id', school_id)
      .eq('students.grade_level', grade_level)
      .eq('event_date', event_date)
      .eq('data_mode', DATA_MODE)
      .order('id')
      .range(from, to)
  )
  return Object.fromEntries(
    rows.map((r) => [r.student_id, { status: r.status, notes: r.notes }])
  ) as Record<string, { status: string; notes: string | null }>
}

export async function getAttendanceHistory(school_id: string, days: number = 30) {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_school_attendance_history', {
    p_school_id: school_id,
    p_days: days,
  })
  if (error) throw new Error(error.message)

  return (data ?? []).map((row): DailyAttendanceSummary => {
    const counted = row.total - row.excused
    return {
      ...row,
      school_id,
      attendance_rate: counted > 0 ? (row.present + row.late) / counted : 0,
    }
  })
}

export async function getGradeLevelsForSchool(school_id: string): Promise<number[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_school_grade_levels', { p_school_id: school_id })
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => row.grade_level)
}
