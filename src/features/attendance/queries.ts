import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'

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

export async function getSchoolsForAttendance() {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('schools')
    .select('id, name, school_type')
    .eq('data_mode', DATA_MODE)
    .eq('operational_status', 'active')
    .order('name', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getStudentsForAttendance(school_id: string, grade_level: number) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('students')
    .select('id, full_name, gender, grade_level, distance_to_school_km')
    .eq('school_id', school_id)
    .eq('grade_level', grade_level)
    .eq('enrollment_status', 'enrolled')
    .eq('data_mode', DATA_MODE)
    .order('full_name', { ascending: true })

  if (error) throw new Error(error.message)
  return (data ?? []) as AttendanceStudent[]
}

export async function getExistingAttendance(
  school_id: string,
  grade_level: number,
  event_date: string
) {
  const supabase = await createClient()

  // Get student IDs for this grade
  const { data: students } = await supabase
    .from('students')
    .select('id')
    .eq('school_id', school_id)
    .eq('grade_level', grade_level)
    .eq('enrollment_status', 'enrolled')
    .eq('data_mode', DATA_MODE)

  if (!students || students.length === 0) return {}

  const studentIds = students.map((s) => s.id)

  const { data, error } = await supabase
    .from('attendance_events')
    .select('student_id, status, notes')
    .in('student_id', studentIds)
    .eq('event_date', event_date)
    .eq('data_mode', DATA_MODE)

  if (error) throw new Error(error.message)

  // Return as map: student_id → status
  return Object.fromEntries(
    (data ?? []).map((r) => [r.student_id, { status: r.status, notes: r.notes }])
  ) as Record<string, { status: string; notes: string | null }>
}

export async function getAttendanceHistory(school_id: string, days: number = 30) {
  const supabase = await createClient()

  const since = new Date()
  since.setDate(since.getDate() - days)

  const { data, error } = await supabase
    .from('attendance_events')
    .select('event_date, status, student_id')
    .eq('school_id', school_id)
    .eq('data_mode', DATA_MODE)
    .gte('event_date', since.toISOString().split('T')[0]!)
    .order('event_date', { ascending: false })

  if (error) throw new Error(error.message)

  // Group by date
  const byDate: Record<string, { total: number; present: number; absent: number; late: number; excused: number }> = {}

  for (const event of data ?? []) {
    if (!byDate[event.event_date]) {
      byDate[event.event_date] = { total: 0, present: 0, absent: 0, late: 0, excused: 0 }
    }
    byDate[event.event_date]!.total++
    byDate[event.event_date]![event.status as 'present' | 'absent' | 'late' | 'excused']++
  }

  return Object.entries(byDate)
    .map(([date, counts]) => ({
      event_date: date,
      school_id,
      ...counts,
      attendance_rate: counts.total > 0 ? counts.present / counts.total : 0,
    }))
    .sort((a, b) => b.event_date.localeCompare(a.event_date)) as DailyAttendanceSummary[]
}

export async function getGradeLevelsForSchool(school_id: string): Promise<number[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('students')
    .select('grade_level')
    .eq('school_id', school_id)
    .eq('enrollment_status', 'enrolled')
    .eq('data_mode', DATA_MODE)

  if (error) throw new Error(error.message)

  const grades = [...new Set((data ?? []).map((s) => s.grade_level))].sort((a, b) => a - b)
  return grades
}
