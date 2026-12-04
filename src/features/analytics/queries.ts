import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'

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

export async function getAnalyticsReportData() {
  const supabase = await createClient()

  const [schoolsRes, teachersRes, levelsRes, unitsRes, aggRes] = await Promise.all([
    supabase
      .from('schools')
      .select('id, unit_id, school_type, operational_status')
      .eq('data_mode', DATA_MODE),
    supabase
      .from('teachers')
      .select('id, gender, qualification_level, is_active')
      .eq('data_mode', DATA_MODE),
    supabase
      .from('organizational_levels')
      .select('id, name, label, sort_order')
      .order('sort_order', { ascending: true }),
    supabase
      .from('organizational_units')
      .select('id, parent_unit_id, level_id, name')
      .eq('is_active', true),
    supabase
      .from('mv_school_aggregate_features')
      .select('school_id, total_enrolled, enrolled_female, total_teachers, school_attendance_rate_30d, gender_parity_index')
      .eq('data_mode', DATA_MODE),
  ])

  const [students, outcomeRows, recommendationRows] = await Promise.all([
    fetchPaged<{ gender: string; grade_level: number; enrollment_status: string }>((from, to) =>
      supabase
        .from('students')
        .select('gender, grade_level, enrollment_status')
        .eq('data_mode', DATA_MODE)
        .range(from, to)
    ),
    fetchPaged<{ subject_id: string; score: number | null; is_absent: boolean }>((from, to) =>
      supabase
        .from('academic_outcome_events')
        .select('subject_id, score, is_absent')
        .eq('data_mode', DATA_MODE)
        .range(from, to)
    ),
    fetchPaged<{ status: string }>((from, to) =>
      supabase
        .from('ai_recommendations')
        .select('status')
        .eq('data_mode', DATA_MODE)
        .range(from, to)
    ),
  ])

  // Grade-by-gender enrollment breakdown (Grades 1-12)
  const gradeMap = new Map<number, { female: number; male: number; other: number }>()
  for (let g = 1; g <= 12; g++) {
    gradeMap.set(g, { female: 0, male: 0, other: 0 })
  }
  for (const s of students) {
    if (s.enrollment_status !== 'enrolled' && s.enrollment_status !== 'transferred_in') continue
    const bucket = gradeMap.get(s.grade_level) ?? { female: 0, male: 0, other: 0 }
    if (s.gender === 'female') bucket.female++
    else if (s.gender === 'male') bucket.male++
    else bucket.other++
    gradeMap.set(s.grade_level, bucket)
  }
  const enrollmentByGrade: GradeGenderPoint[] = [...gradeMap.entries()].map(([g, counts]) => ({
    grade: `G${g}`,
    ...counts,
  }))

  // Subject academic performance
  const subjectStats = new Map<string, { sum: number; count: number; passed: number }>()
  for (const o of outcomeRows) {
    if (o.is_absent || o.score === null) continue
    const curr = subjectStats.get(o.subject_id) ?? { sum: 0, count: 0, passed: 0 }
    curr.sum += o.score
    curr.count += 1
    if (o.score >= 50) curr.passed += 1
    subjectStats.set(o.subject_id, curr)
  }
  const subjectPerformance: SubjectPerformancePoint[] = [...subjectStats.entries()]
    .map(([subject, stats]) => ({
      subject: subject.charAt(0).toUpperCase() + subject.slice(1),
      avg_score: stats.count > 0 ? Math.round((stats.sum / stats.count) * 10) / 10 : 0,
      pass_rate: stats.count > 0 ? Math.round((stats.passed / stats.count) * 1000) / 10 : 0,
      exams: stats.count,
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject))

  // Hierarchical unit rollup: map each school's unit up to the intermediate level (sort_order === 1 if available, else root/self)
  const levels = levelsRes.data ?? []
  const units = unitsRes.data ?? []
  const unitMap = new Map(units.map((u) => [u.id, u]))
  const levelMap = new Map(levels.map((l) => [l.id, l]))

  const targetSortOrder = levels.length >= 2 ? levels[1]!.sort_order : (levels[0]?.sort_order ?? 0)
  function resolveRollupUnit(unitId: string): { id: string; name: string; level_label: string } | null {
    let cursor = unitMap.get(unitId)
    let safety = 0
    while (cursor && safety < 16) {
      const lvl = levelMap.get(cursor.level_id)
      if (!cursor.parent_unit_id || (lvl && lvl.sort_order <= targetSortOrder)) {
        return {
          id: cursor.id,
          name: cursor.name,
          level_label: lvl?.label ?? 'Unit',
        }
      }
      cursor = unitMap.get(cursor.parent_unit_id)
      safety++
    }
    return null
  }

  const aggBySchool = new Map((aggRes.data ?? []).map((a) => [String(a.school_id), a]))
  const unitAgg = new Map<
    string,
    {
      unit_name: string
      level_label: string
      school_count: number
      total_enrolled: number
      enrolled_female: number
      total_teachers: number
      att_sum: number
      att_count: number
    }
  >()

  for (const school of schoolsRes.data ?? []) {
    const rollup = resolveRollupUnit(school.unit_id)
    if (!rollup) continue
    const agg = aggBySchool.get(school.id)
    const entry = unitAgg.get(rollup.id) ?? {
      unit_name: rollup.name,
      level_label: rollup.level_label,
      school_count: 0,
      total_enrolled: 0,
      enrolled_female: 0,
      total_teachers: 0,
      att_sum: 0,
      att_count: 0,
    }
    entry.school_count += 1
    entry.total_enrolled += Number(agg?.total_enrolled ?? 0)
    entry.enrolled_female += Number(agg?.enrolled_female ?? 0)
    entry.total_teachers += Number(agg?.total_teachers ?? 0)
    if (agg?.school_attendance_rate_30d != null) {
      entry.att_sum += Number(agg.school_attendance_rate_30d)
      entry.att_count += 1
    }
    unitAgg.set(rollup.id, entry)
  }

  const unitRollups: UnitRollupRow[] = [...unitAgg.entries()]
    .map(([unit_id, entry]) => {
      const enrolledMaleEst = Math.max(0, entry.total_enrolled - entry.enrolled_female)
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
          enrolledMaleEst > 0 ? Math.round((entry.enrolled_female / enrolledMaleEst) * 100) / 100 : null,
      }
    })
    .sort((a, b) => b.total_enrolled - a.total_enrolled)

  const genderCounts = (rows: Array<{ gender: string }>) => ({
    female: rows.filter((row) => row.gender === 'female').length,
    male: rows.filter((row) => row.gender === 'male').length,
    notSpecified: rows.filter((row) => row.gender === 'not_specified').length,
  })

  return {
    totals: {
      schools: schoolsRes.data?.length ?? 0,
      teachers: teachersRes.data?.length ?? 0,
      students: students.length,
      recommendations: recommendationRows.length,
    },
    studentGender: genderCounts(students),
    teacherGender: genderCounts((teachersRes.data ?? []) as Array<{ gender: string }>),
    recommendationStatuses: ['pending_review', 'approved', 'overridden', 'dismissed', 'expired'].map(
      (status) => ({
        status,
        count: recommendationRows.filter((r) => r.status === status).length,
      })
    ),
    enrollmentByGrade,
    subjectPerformance,
    unitRollups,
  }
}
