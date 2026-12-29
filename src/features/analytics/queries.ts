import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { fetchAllRows } from '@/lib/supabase/paginate'

export interface GradeGenderPoint {
  grade: string
  female: number
  male: number
  other: number
}

export interface SubjectPerformancePoint {
  subject: string
  avg_score: number
  pass_rate: number
  exams: number
}

export interface UnitRollupRow {
  unit_id: string
  unit_name: string
  level_label: string
  school_count: number
  total_enrolled: number
  total_teachers: number
  student_teacher_ratio: number | null
  avg_attendance_pct: number | null
  gender_parity_index: number | null
}

interface Aggregates {
  enrollment: Array<{ grade_level: number; gender: string; count: number }>
  student_gender: Record<string, number>
  teacher_gender: Record<string, number>
  subjects: Array<{ subject_id: string; avg_score: number; pass_rate: number; exams: number }>
  recommendation_status: Record<string, number>
}

export async function getAnalyticsReportData() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [profileRes, schools, levels, units, aggRows, aggregatesRes] = await Promise.all([
    user
      ? supabase.from('user_profiles').select('role, organization_id, unit_id').eq('id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    fetchAllRows((from, to) =>
      supabase.from('schools').select('id, unit_id').eq('data_mode', DATA_MODE).order('id').range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from('organizational_levels').select('id, organization_id, name, label, sort_order')
        .order('sort_order', { ascending: true }).order('id').range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from('organizational_units').select('id, organization_id, parent_unit_id, level_id, name')
        .eq('is_active', true).order('id').range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from('mv_school_aggregate_features')
        .select('school_id, total_enrolled, enrolled_female, enrolled_male, total_teachers, school_attendance_rate_30d')
        .eq('data_mode', DATA_MODE).order('school_id').range(from, to)
    ),
    supabase.rpc('get_analytics_aggregates'),
  ])
  if (aggregatesRes.error) throw new Error(aggregatesRes.error.message)
  const aggregates = aggregatesRes.data as unknown as Aggregates

  const gradeMap = new Map<number, { female: number; male: number; other: number }>()
  for (let g = 1; g <= 12; g++) gradeMap.set(g, { female: 0, male: 0, other: 0 })
  for (const row of aggregates.enrollment) {
    const bucket = gradeMap.get(row.grade_level) ?? { female: 0, male: 0, other: 0 }
    const key = row.gender === 'female' ? 'female' : row.gender === 'male' ? 'male' : 'other'
    bucket[key] += Number(row.count)
    gradeMap.set(row.grade_level, bucket)
  }
  const enrollmentByGrade: GradeGenderPoint[] = [...gradeMap.entries()].map(([g, counts]) => ({
    grade: `G${g}`,
    ...counts,
  }))

  const subjectPerformance: SubjectPerformancePoint[] = aggregates.subjects
    .map((row) => ({
      subject: row.subject_id.charAt(0).toUpperCase() + row.subject_id.slice(1),
      avg_score: Math.round(Number(row.avg_score) * 10) / 10,
      pass_rate: Math.round(Number(row.pass_rate) * 1000) / 10,
      exams: Number(row.exams),
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject))

  // Hierarchical unit rollup:
  // - If scoped to a unit_id, roll up to immediate child units beneath the user's root unit.
  // - Otherwise roll up to the second level (e.g. State/County) when multiple levels exist.
  const unitMap = new Map(units.map((u) => [u.id, u]))
  const levelMap = new Map(levels.map((l) => [l.id, l]))
  const callerUnitId = profileRes.data?.role === 'super_admin' ? null : (profileRes.data?.unit_id ?? null)

  function resolveRollupUnit(unitId: string): { id: string; name: string; level_label: string } | null {
    const chain: Array<{ id: string; parent_unit_id: string | null; level_id: string; name: string }> = []
    let cursor = unitMap.get(unitId)
    const seen = new Set<string>()
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id)
      chain.unshift(cursor)
      cursor = cursor.parent_unit_id ? unitMap.get(cursor.parent_unit_id) : undefined
    }
    if (chain.length === 0) return null

    if (callerUnitId) {
      const rootIdx = chain.findIndex((u) => u.id === callerUnitId)
      const target = rootIdx >= 0 ? (chain[rootIdx + 1] ?? chain[rootIdx]!) : chain[chain.length - 1]!
      const lvl = levelMap.get(target.level_id)
      return { id: target.id, name: target.name, level_label: lvl?.label ?? 'Unit' }
    }

    const orgLevels = levels
      .filter((l) => l.organization_id === unitMap.get(chain[0]!.id)?.organization_id)
      .sort((a, b) => a.sort_order - b.sort_order)
    const targetSortOrder = orgLevels.length >= 2 ? orgLevels[1]!.sort_order : (orgLevels[0]?.sort_order ?? 0)

    let chosen = chain[chain.length - 1]!
    for (const node of chain) {
      const lvl = levelMap.get(node.level_id)
      if (!node.parent_unit_id || (lvl && lvl.sort_order <= targetSortOrder)) {
        chosen = node
      }
    }
    const lvl = levelMap.get(chosen.level_id)
    return {
      id: chosen.id,
      name: chosen.name,
      level_label: lvl?.label ?? 'Unit',
    }
  }

  const aggBySchool = new Map(aggRows.map((a) => [String(a.school_id), a]))
  const unitAgg = new Map<
    string,
    {
      unit_name: string
      level_label: string
      school_count: number
      total_enrolled: number
      enrolled_female: number
      enrolled_male: number
      total_teachers: number
      att_sum: number
      att_count: number
    }
  >()

  for (const school of schools) {
    const rollup = resolveRollupUnit(school.unit_id)
    if (!rollup) continue
    const agg = aggBySchool.get(school.id)
    const entry = unitAgg.get(rollup.id) ?? {
      unit_name: rollup.name,
      level_label: rollup.level_label,
      school_count: 0,
      total_enrolled: 0,
      enrolled_female: 0,
      enrolled_male: 0,
      total_teachers: 0,
      att_sum: 0,
      att_count: 0,
    }
    entry.school_count += 1
    entry.total_enrolled += Number(agg?.total_enrolled ?? 0)
    entry.enrolled_female += Number(agg?.enrolled_female ?? 0)
    entry.enrolled_male += Number(agg?.enrolled_male ?? 0)
    entry.total_teachers += Number(agg?.total_teachers ?? 0)
    if (agg?.school_attendance_rate_30d != null) {
      entry.att_sum += Number(agg.school_attendance_rate_30d)
      entry.att_count += 1
    }
    unitAgg.set(rollup.id, entry)
  }

  const unitRollups: UnitRollupRow[] = [...unitAgg.entries()]
    .map(([unit_id, entry]) => {
      return {
        unit_id,
        unit_name: entry.unit_name,
        level_label: entry.level_label,
        school_count: entry.school_count,
        total_enrolled: entry.total_enrolled,
        total_teachers: entry.total_teachers,
        student_teacher_ratio:
          entry.total_teachers > 0
            ? Math.round((entry.total_enrolled / entry.total_teachers) * 10) / 10
            : null,
        avg_attendance_pct:
          entry.att_count > 0 ? Math.round((entry.att_sum / entry.att_count) * 1000) / 10 : null,
        gender_parity_index:
          entry.enrolled_male > 0 ? Math.round((entry.enrolled_female / entry.enrolled_male) * 100) / 100 : null,
      }
    })
    .sort((a, b) => b.total_enrolled - a.total_enrolled)

  const genderCounts = (counts: Record<string, number>) => ({
    female: Number(counts.female ?? 0),
    male: Number(counts.male ?? 0),
    notSpecified: Number(counts.not_specified ?? 0),
  })
  const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + Number(b), 0)

  return {
    totals: {
      schools: schools.length,
      teachers: sum(aggregates.teacher_gender),
      students: sum(aggregates.student_gender),
      recommendations: sum(aggregates.recommendation_status),
    },
    studentGender: genderCounts(aggregates.student_gender),
    teacherGender: genderCounts(aggregates.teacher_gender),
    recommendationStatuses: ['pending_review', 'approved', 'overridden', 'dismissed', 'expired'].map(
      (status) => ({ status, count: Number(aggregates.recommendation_status[status] ?? 0) })
    ),
    enrollmentByGrade,
    subjectPerformance,
    unitRollups,
  }
}
