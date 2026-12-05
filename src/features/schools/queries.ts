import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { sanitizeSearchTerm } from '@/lib/search-filter'
import { buildScopedUnitOptions, type HierarchyLevelNode, type HierarchyUnitNode } from '@/lib/hierarchy/tree'
import type { School, SchoolType, OperationalStatus } from '@/types'

export interface SchoolWithUnit extends School {
  organizational_units: {
    id: string
    name: string
    parent_unit_id: string | null
  } | null
}

export interface SchoolsFilter {
  search?: string
  school_type?: string
  operational_status?: string
  unit_id?: string
  page?: number
  page_size?: number
}

const VALID_SCHOOL_TYPES: SchoolType[] = ['primary', 'secondary', 'preparatory', 'tvet', 'special_needs', 'informal']
const VALID_STATUSES: OperationalStatus[] = ['active', 'inactive', 'under_construction', 'merged', 'closed']

export async function getSchools(filter: SchoolsFilter = {}) {
  const supabase = await createClient()
  const { page = 1, page_size = 25 } = filter
  const from = (page - 1) * page_size
  const to = from + page_size - 1

  let query = supabase
    .from('schools')
    .select(`
      *,
      organizational_units (
        id, name, parent_unit_id
      )
    `, { count: 'exact' })
    .eq('data_mode', DATA_MODE)
    .order('name', { ascending: true })
    .range(from, to)

  const schoolType = filter.school_type as SchoolType | undefined
  const opStatus = filter.operational_status as OperationalStatus | undefined

  if (schoolType && VALID_SCHOOL_TYPES.includes(schoolType)) {
    query = query.eq('school_type', schoolType)
  }
  if (opStatus && VALID_STATUSES.includes(opStatus)) {
    query = query.eq('operational_status', opStatus)
  }
  const cleanSearch = sanitizeSearchTerm(filter.search)
  if (cleanSearch) {
    const pattern = `%${cleanSearch}%`
    query = query.or(
      `name.ilike.${pattern},alternate_name.ilike.${pattern},emis_code.ilike.${pattern}`
    )
  }

  const { data, error, count } = await query
  if (error) throw new Error(error.message)

  return {
    data: (data ?? []) as SchoolWithUnit[],
    count: count ?? 0,
    page,
    page_size,
  }
}

export async function getSchoolById(id: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('schools')
    .select(`
      *,
      organizational_units (
        id, name, parent_unit_id
      )
    `)
    .eq('id', id)
    .eq('data_mode', DATA_MODE)
    .single()

  if (error) throw new Error(error.message)
  return data as SchoolWithUnit
}

export async function getSchoolStats(id: string) {
  const supabase = await createClient()

  const [teachers, students, quality] = await Promise.all([
    supabase
      .from('teachers')
      .select('id, qualification_level, employment_status', { count: 'exact' })
      .eq('assigned_school_id', id)
      .eq('data_mode', DATA_MODE)
      .eq('is_active', true),
    supabase
      .from('students')
      .select('id, gender, grade_level, enrollment_status', { count: 'exact' })
      .eq('school_id', id)
      .eq('data_mode', DATA_MODE)
      .eq('enrollment_status', 'enrolled'),
    supabase
      .from('data_quality_scores')
      .select('completeness_score, freshness_score, consistency_score, composite_score, missing_fields, scored_at')
      .eq('entity_type', 'school')
      .eq('entity_id', id)
      .order('scored_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const studentData = students.data ?? []
  const femaleCount = studentData.filter((s) => s.gender === 'female').length
  const maleCount = studentData.filter((s) => s.gender === 'male').length

  return {
    total_teachers: teachers.count ?? 0,
    total_students: students.count ?? 0,
    female_students: femaleCount,
    male_students: maleCount,
    gender_parity: maleCount > 0 ? (femaleCount / maleCount) : null,
    student_teacher_ratio: (teachers.count ?? 0) > 0
      ? Math.round((students.count ?? 0) / (teachers.count ?? 1))
      : null,
    quality_score: quality.data ?? null,
  }
}

export async function getOrganizationalUnitsForSelect() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [profileRes, unitsRes, levelsRes] = await Promise.all([
    user
      ? supabase
          .from('user_profiles')
          .select('role, organization_id, unit_id')
          .eq('id', user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('organizational_units')
      .select('id, organization_id, parent_unit_id, level_id, name, code, is_active')
      .eq('is_active', true)
      .order('name', { ascending: true }),
    supabase
      .from('organizational_levels')
      .select('id, organization_id, name, label, sort_order')
      .eq('is_active', true),
  ])

  if (unitsRes.error) throw new Error(unitsRes.error.message)
  if (levelsRes.error) throw new Error(levelsRes.error.message)

  const profile = profileRes.data
  const scoped = buildScopedUnitOptions(
    (unitsRes.data ?? []) as HierarchyUnitNode[],
    (levelsRes.data ?? []) as HierarchyLevelNode[],
    {
      organizationId: profile?.role === 'super_admin' ? null : (profile?.organization_id ?? null),
      rootUnitId: profile?.role === 'super_admin' ? null : (profile?.unit_id ?? null),
      includeRoot: true,
    }
  )

  return scoped.map((u) => ({
    id: u.id,
    name: u.name,
    code: u.code,
    path: u.path,
  }))
}