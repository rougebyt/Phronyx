import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'

export interface AttendanceTrendPoint {
  date: string
  label: string
  rate: number
  present: number
  total: number
}

export interface RiskBucketPoint {
  bucket: string
  count: number
  color: string
}

export interface FacilityMetric {
  label: string
  available: number
  total: number
  pct: number
}

export interface SchoolSnapshotRow {
  school_id: string
  school_name: string
  total_enrolled: number
  total_teachers: number
  student_teacher_ratio: number | null
  attendance_rate: number | null
}

async function fetchPaged<T>(
  queryFactory: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await queryFactory(from, from + pageSize - 1)
    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) return rows
  }
}

export async function getDashboardOverviewData() {
  const supabase = await createClient()

  const sinceDate = new Date()
  sinceDate.setDate(sinceDate.getDate() - 30)
  const sinceIso = sinceDate.toISOString().split('T')[0]!

  const [
    schoolsRes,
    teachersCountRes,
    studentsCountRes,
    pendingCountRes,
    aggRes,
    qualityRes,
    dropoutModelRes,
    decisionsRes,
  ] = await Promise.all([
    supabase
      .from('schools')
      .select('id, name, has_electricity, has_water, has_latrine')
      .eq('data_mode', DATA_MODE)
      .eq('operational_status', 'active'),
    supabase
      .from('teachers')
      .select('id', { count: 'exact', head: true })
      .eq('data_mode', DATA_MODE)
      .eq('is_active', true),
    supabase
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('data_mode', DATA_MODE)
      .eq('enrollment_status', 'enrolled'),
    supabase
      .from('ai_recommendations')
      .select('id', { count: 'exact', head: true })
      .eq('data_mode', DATA_MODE)
      .eq('status', 'pending_review'),
    supabase
      .from('mv_school_aggregate_features')
      .select('school_id, total_enrolled, total_teachers, student_teacher_ratio, school_attendance_rate_30d')
      .eq('data_mode', DATA_MODE),
    supabase
      .from('data_quality_scores')
      .select('composite_score')
      .eq('data_mode', DATA_MODE)
      .eq('entity_type', 'school'),
    supabase
      .from('model_registry')
      .select('id')
      .eq('model_name', 'dropout_indicator')
      .eq('data_mode', DATA_MODE)
      .eq('is_active', true)
      .maybeSingle(),
    supabase
      .from('ai_decision_logs')
      .select(`
        id, decision, decided_at,
        user_profiles!decided_by (full_name),
        ai_recommendations!inner (entity_type, score, data_mode)
      `)
      .eq('ai_recommendations.data_mode', DATA_MODE)
      .order('decided_at', { ascending: false })
      .limit(5),
  ])

  const attendanceRows = await fetchPaged<{ event_date: string; status: string }>((from, to) =>
    supabase
      .from('attendance_events')
      .select('event_date, status')
      .eq('data_mode', DATA_MODE)
      .gte('event_date', sinceIso)
      .order('event_date', { ascending: true })
      .range(from, to)
  )

  const dropoutScores = dropoutModelRes.data?.id
    ? await fetchPaged<{ score: number }>((from, to) =>
        supabase
          .from('ai_recommendations')
          .select('score')
          .eq('model_id', dropoutModelRes.data!.id)
          .eq('data_mode', DATA_MODE)
          .eq('status', 'pending_review')
          .range(from, to)
      )
    : []

  // Attendance trend grouped by date
  const attByDate = new Map<string, { present: number; total: number }>()
  for (const row of attendanceRows) {
    if (row.status === 'excused') continue
    const entry = attByDate.get(row.event_date) ?? { present: 0, total: 0 }
    entry.total += 1
    if (row.status === 'present' || row.status === 'late') {
      entry.present += 1
    }
    attByDate.set(row.event_date, entry)
  }

  const attendanceTrend: AttendanceTrendPoint[] = [...attByDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateStr, counts]) => ({
      date: dateStr,
      label: new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      rate: counts.total > 0 ? Math.round((counts.present / counts.total) * 1000) / 10 : 0,
      present: counts.present,
      total: counts.total,
    }))

  // Dropout risk distribution
  let low = 0
  let medium = 0
  let high = 0
  for (const r of dropoutScores) {
    if (r.score >= 70) high++
    else if (r.score >= 45) medium++
    else low++
  }

  const riskDistribution: RiskBucketPoint[] = [
    { bucket: 'Low (<45)', count: low, color: '#10b981' },
    { bucket: 'Moderate (45-69)', count: medium, color: '#f59e0b' },
    { bucket: 'High (70+)', count: high, color: '#ef4444' },
  ]

  // School facility coverage
  const schools = schoolsRes.data ?? []
  const totalSchools = schools.length
  const facilities: FacilityMetric[] = [
    {
      label: 'Electricity',
      available: schools.filter((s) => s.has_electricity).length,
      total: totalSchools,
      pct: totalSchools > 0 ? Math.round((schools.filter((s) => s.has_electricity).length / totalSchools) * 100) : 0,
    },
    {
      label: 'Water Supply',
      available: schools.filter((s) => s.has_water).length,
      total: totalSchools,
      pct: totalSchools > 0 ? Math.round((schools.filter((s) => s.has_water).length / totalSchools) * 100) : 0,
    },
    {
      label: 'Latrine',
      available: schools.filter((s) => s.has_latrine).length,
      total: totalSchools,
      pct: totalSchools > 0 ? Math.round((schools.filter((s) => s.has_latrine).length / totalSchools) * 100) : 0,
    },
  ]

  const schoolNameMap = new Map(schools.map((s) => [s.id, s.name]))
  const schoolSnapshots: SchoolSnapshotRow[] = (aggRes.data ?? [])
    .map((row) => ({
      school_id: String(row.school_id),
      school_name: schoolNameMap.get(String(row.school_id)) ?? 'School',
      total_enrolled: Number(row.total_enrolled ?? 0),
      total_teachers: Number(row.total_teachers ?? 0),
      student_teacher_ratio: row.student_teacher_ratio != null ? Number(row.student_teacher_ratio) : null,
      attendance_rate: row.school_attendance_rate_30d != null ? Number(row.school_attendance_rate_30d) : null,
    }))
    .sort((a, b) => (b.student_teacher_ratio ?? 0) - (a.student_teacher_ratio ?? 0))
    .slice(0, 6)

  const qualityScores = (qualityRes.data ?? [])
    .map((q) => q.composite_score)
    .filter((v): v is number => v !== null)
  const avgDataQuality =
    qualityScores.length > 0
      ? Math.round((qualityScores.reduce((a, b) => a + b, 0) / qualityScores.length) * 100)
      : null

  const avgAttendance =
    attendanceTrend.length > 0
      ? Math.round((attendanceTrend.reduce((acc, p) => acc + p.rate, 0) / attendanceTrend.length) * 10) / 10
      : null

  const recentDecisions = (decisionsRes.data ?? []).map((d) => ({
    id: d.id,
    decision: d.decision,
    decided_at: d.decided_at,
    decider_name: (d.user_profiles as { full_name?: string } | null)?.full_name ?? 'Reviewer',
    score: (d.ai_recommendations as { score?: number } | null)?.score ?? null,
  }))

  return {
    stats: {
      schools: totalSchools,
      teachers: teachersCountRes.count ?? 0,
      students: studentsCountRes.count ?? 0,
      pendingRecommendations: pendingCountRes.count ?? 0,
      avgAttendance,
      avgDataQuality,
    },
    attendanceTrend,
    riskDistribution,
    facilities,
    schoolSnapshots,
    recentDecisions,
  }
}
