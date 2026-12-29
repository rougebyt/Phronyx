import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { ACTIVE_ENROLLMENT_STATUSES, fetchAllRows } from '@/lib/supabase/paginate'
import { getDaysBeforeAnchor } from '@/lib/data-anchor'
import { getDecisionReviewers } from '@/features/governance/reviewers'
import { hasCapability, type Capability } from '@/lib/auth/capabilities'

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

export async function getDashboardOverviewData(capabilities: readonly Capability[]) {
  const supabase = await createClient()
  const can = (cap: Capability) => hasCapability(capabilities, cap)
  const canGovernance = can('governance:view')
  const canAi = can('ai:view') || canGovernance
  const canSchools = can('schools:view')
  const sinceIso = await getDaysBeforeAnchor(30)
  const none = Promise.resolve({ count: 0 })

  const [schools, teachersCountRes, studentsCountRes, summaryRes, aggRows, qualityRes, decisionsRes, trendRpcRes] =
    await Promise.all([
      canSchools
        ? fetchAllRows((from, to) =>
            supabase
              .from('schools')
              .select('id, name, has_electricity, has_water, has_latrine')
              .eq('data_mode', DATA_MODE)
              .eq('operational_status', 'active')
              .order('id')
              .range(from, to)
          )
        : Promise.resolve([]),
      can('teachers:view')
        ? supabase.from('teachers').select('id', { count: 'exact', head: true }).eq('data_mode', DATA_MODE).eq('is_active', true)
        : none,
      can('students:view')
        ? supabase.from('students').select('id', { count: 'exact', head: true }).eq('data_mode', DATA_MODE)
            .in('enrollment_status', ACTIVE_ENROLLMENT_STATUSES)
        : none,
      canAi ? supabase.rpc('get_recommendation_summary') : Promise.resolve({ data: [], error: null }),
      canSchools
        ? supabase
            .from('mv_school_aggregate_features')
            .select('school_id, total_enrolled, total_teachers, student_teacher_ratio, school_attendance_rate_30d')
            .eq('data_mode', DATA_MODE)
            .not('student_teacher_ratio', 'is', null)
            .order('student_teacher_ratio', { ascending: false })
            .limit(6)
        : Promise.resolve({ data: [], error: null }),
      canSchools ? supabase.rpc('get_average_data_quality') : Promise.resolve({ data: null, error: null }),
      canGovernance
        ? supabase
            .from('ai_decision_logs')
            .select('id, decision, decided_at, decided_by, ai_recommendations!inner (score, data_mode)')
            .eq('ai_recommendations.data_mode', DATA_MODE)
            .order('decided_at', { ascending: false })
            .limit(5)
        : Promise.resolve({ data: [], error: null }),
      can('attendance:view') || can('analytics:view') || canSchools
        ? supabase.rpc('get_dashboard_attendance_trend', { p_data_mode: DATA_MODE, p_since_date: sinceIso })
        : Promise.resolve({ data: [], error: null }),
    ])

  for (const res of [summaryRes, aggRows, qualityRes, decisionsRes, trendRpcRes]) {
    if (res.error) throw new Error(res.error.message)
  }

  const attendanceTrend: AttendanceTrendPoint[] = (trendRpcRes.data ?? []).map((row) => {
    const total = Number(row.total_count ?? 0)
    const present = Number(row.present_count ?? 0)
    const dateStr = String(row.event_date)
    return {
      date: dateStr,
      label: new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      rate: total > 0 ? Math.round((present / total) * 1000) / 10 : 0,
      present,
      total,
    }
  })

  const summary = summaryRes.data ?? []
  const dropout = summary.find((row) => row.model_name === 'dropout_indicator')
  const riskDistribution: RiskBucketPoint[] = canAi
    ? [
        { bucket: 'Low (<50)', count: Number(dropout?.routine ?? 0), color: '#10b981' },
        { bucket: 'Moderate (50-69)', count: Number(dropout?.watch ?? 0), color: '#f59e0b' },
        { bucket: 'High (70+)', count: Number(dropout?.urgent ?? 0), color: '#ef4444' },
      ]
    : []

  const totalSchools = schools.length
  const facility = (label: string, key: 'has_electricity' | 'has_water' | 'has_latrine'): FacilityMetric => {
    const available = schools.filter((s) => s[key]).length
    return { label, available, total: totalSchools, pct: totalSchools > 0 ? Math.round((available / totalSchools) * 100) : 0 }
  }
  const facilities = [facility('Electricity', 'has_electricity'), facility('Water Supply', 'has_water'), facility('Latrine', 'has_latrine')]

  const schoolNameMap = new Map(schools.map((s) => [s.id, s.name]))
  const schoolSnapshots: SchoolSnapshotRow[] = (aggRows.data ?? [])
    .filter((row) => schoolNameMap.has(String(row.school_id)))
    .map((row) => ({
      school_id: String(row.school_id),
      school_name: schoolNameMap.get(String(row.school_id)) ?? 'School',
      total_enrolled: Number(row.total_enrolled ?? 0),
      total_teachers: Number(row.total_teachers ?? 0),
      student_teacher_ratio: row.student_teacher_ratio != null ? Number(row.student_teacher_ratio) : null,
      attendance_rate: row.school_attendance_rate_30d != null ? Number(row.school_attendance_rate_30d) : null,
    }))

  const avgDataQuality = qualityRes.data != null ? Math.round(Number(qualityRes.data) * 100) : null
  const avgAttendance =
    attendanceTrend.length > 0
      ? Math.round((attendanceTrend.reduce((acc, p) => acc + p.rate, 0) / attendanceTrend.length) * 10) / 10
      : null

  const decisions = decisionsRes.data ?? []
  const reviewers = await getDecisionReviewers(supabase, decisions.map((d) => d.decided_by))
  const recentDecisions = decisions.map((d) => ({
    id: d.id,
    decision: d.decision,
    decided_at: d.decided_at,
    decider_name: reviewers.get(d.decided_by)?.full_name ?? 'Reviewer',
    score: d.ai_recommendations?.score ?? null,
  }))

  return {
    stats: {
      schools: totalSchools,
      teachers: teachersCountRes.count ?? 0,
      students: studentsCountRes.count ?? 0,
      pendingRecommendations: summary.reduce((acc, row) => acc + Number(row.review_pending), 0),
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
