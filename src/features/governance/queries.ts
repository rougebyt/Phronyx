import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { sanitizeSearchTerm } from '@/lib/search-filter'
import {
  getRecommendationTier,
  getUrgencyScore,
  type GovernanceSort,
  type TriageTier,
} from './triage'

export interface DecisionLogRow {
  id: string
  recommendation_id: string
  decided_by: string
  decision: 'approved' | 'overridden' | 'dismissed'
  justification: string
  override_reason: string | null
  decided_at: string
  recommender_score?: number
  recommender_model?: string
  recommender_entity_type?: string
  recommender_entity_id?: string
  decider_name?: string
  decider_role?: string
}

export interface PendingGovernanceFilter {
  page?: number
  page_size?: number
  model?: string
  tier?: TriageTier
  school_id?: string
  search?: string
  sort?: GovernanceSort
}

export interface AuditLogFilter {
  page?: number
  page_size?: number
  decision?: 'approved' | 'overridden' | 'dismissed'
  model?: string
  search?: string
}

export interface PendingRecommendationRow {
  id: string
  entity_type: string
  entity_id: string
  score: number
  confidence: number | null
  completeness_at_inference: number | null
  data_sufficiency_note: string | null
  generated_at: string
  expires_at: string | null
  model_name: string | undefined
  entity_name: string
  entity_grade: number | null
  tier: TriageTier
}

async function getModelPartitions() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('model_registry')
    .select('id, model_name')

  const rows = data ?? []
  const byId = new Map<string, string>()
  const byName = new Map<string, string[]>()
  const perfIds: string[] = []
  const riskIds: string[] = []

  for (const row of rows) {
    byId.set(row.id, row.model_name)
    const list = byName.get(row.model_name) ?? []
    list.push(row.id)
    byName.set(row.model_name, list)
    if (row.model_name === 'school_performance') {
      perfIds.push(row.id)
    } else {
      riskIds.push(row.id)
    }
  }

  return { byId, byName, perfIds, riskIds }
}

export async function getGovernanceSummary() {
  const supabase = await createClient()
  const { perfIds, riskIds } = await getModelPartitions()

  const countTier = async (tier: TriageTier): Promise<number> => {
    if (tier === 'watch') {
      const { count } = await supabase
        .from('ai_recommendations')
        .select('id', { count: 'exact', head: true })
        .eq('data_mode', DATA_MODE)
        .eq('status', 'pending_review')
        .gte('score', 50)
        .lt('score', 70)
      return count ?? 0
    }

    const [perfRes, riskRes] = await Promise.all([
      perfIds.length > 0
        ? (tier === 'urgent'
            ? supabase
                .from('ai_recommendations')
                .select('id', { count: 'exact', head: true })
                .eq('data_mode', DATA_MODE)
                .eq('status', 'pending_review')
                .in('model_id', perfIds)
                .lt('score', 50)
            : supabase
                .from('ai_recommendations')
                .select('id', { count: 'exact', head: true })
                .eq('data_mode', DATA_MODE)
                .eq('status', 'pending_review')
                .in('model_id', perfIds)
                .gte('score', 70))
        : Promise.resolve({ count: 0 }),
      riskIds.length > 0
        ? (tier === 'urgent'
            ? supabase
                .from('ai_recommendations')
                .select('id', { count: 'exact', head: true })
                .eq('data_mode', DATA_MODE)
                .eq('status', 'pending_review')
                .in('model_id', riskIds)
                .gte('score', 70)
            : supabase
                .from('ai_recommendations')
                .select('id', { count: 'exact', head: true })
                .eq('data_mode', DATA_MODE)
                .eq('status', 'pending_review')
                .in('model_id', riskIds)
                .lt('score', 50))
        : Promise.resolve({ count: 0 }),
    ])

    return (perfRes.count ?? 0) + (riskRes.count ?? 0)
  }

  const [pending, decisions, urgent, watch, routine] = await Promise.all([
    supabase
      .from('ai_recommendations')
      .select('id', { count: 'exact', head: true })
      .eq('data_mode', DATA_MODE)
      .eq('status', 'pending_review'),
    supabase
      .from('ai_decision_logs')
      .select('decision, ai_recommendations!inner(data_mode)')
      .eq('ai_recommendations.data_mode', DATA_MODE),
    countTier('urgent'),
    countTier('watch'),
    countTier('routine'),
  ])

  const logs = decisions.data ?? []
  return {
    pending: pending.count ?? 0,
    urgent,
    watch,
    routine,
    approved: logs.filter((d) => d.decision === 'approved').length,
    overridden: logs.filter((d) => d.decision === 'overridden').length,
    dismissed: logs.filter((d) => d.decision === 'dismissed').length,
    total: logs.length,
  }
}

async function resolveEntityFilterClause(params: {
  school_id?: string
  search?: string
}): Promise<{ empty: boolean; clause: string | null }> {
  const supabase = await createClient()
  const cleanSearch = sanitizeSearchTerm(params.search)
  const schoolId = params.school_id?.trim() || ''

  if (!cleanSearch && !schoolId) {
    return { empty: false, clause: null }
  }

  let matchedSchoolIds: string[] | null = null
  let matchedStudentIds: string[] | null = null

  if (schoolId && !cleanSearch) {
    matchedSchoolIds = [schoolId]
    const { data: schoolStudents } = await supabase
      .from('students')
      .select('id')
      .eq('data_mode', DATA_MODE)
      .eq('school_id', schoolId)
      .limit(100)
    matchedStudentIds = (schoolStudents ?? []).map((s) => s.id)
  } else if (cleanSearch) {
    const pattern = `%${cleanSearch}%`
    let studentQuery = supabase
      .from('students')
      .select('id')
      .eq('data_mode', DATA_MODE)
      .ilike('full_name', pattern)
      .limit(100)
    if (schoolId) {
      studentQuery = studentQuery.eq('school_id', schoolId)
    }

    let schoolQuery = supabase
      .from('schools')
      .select('id')
      .eq('data_mode', DATA_MODE)
      .or(`name.ilike.${pattern},alternate_name.ilike.${pattern},emis_code.ilike.${pattern}`)
      .limit(50)
    if (schoolId) {
      schoolQuery = schoolQuery.eq('id', schoolId)
    }

    const [stRes, scRes] = await Promise.all([studentQuery, schoolQuery])
    matchedStudentIds = (stRes.data ?? []).map((s) => s.id)
    matchedSchoolIds = (scRes.data ?? []).map((s) => s.id)
  }

  const parts: string[] = []
  if (matchedStudentIds && matchedStudentIds.length > 0) {
    parts.push(`and(entity_type.eq.student,entity_id.in.(${matchedStudentIds.join(',')}))`)
  }
  if (matchedSchoolIds && matchedSchoolIds.length > 0) {
    parts.push(`and(entity_type.eq.school,entity_id.in.(${matchedSchoolIds.join(',')}))`)
  }

  if (parts.length === 0) {
    return { empty: true, clause: null }
  }

  return { empty: false, clause: parts.join(',') }
}

type RawRecoRow = {
  id: string
  entity_type: string
  entity_id: string
  score: number
  confidence: number | null
  completeness_at_inference: number | null
  data_sufficiency_note: string | null
  generated_at: string
  expires_at: string | null
  model_registry: { model_name?: string; model_version?: string } | { model_name?: string; model_version?: string }[] | null
}

function getModelNameFromRow(row: RawRecoRow): string | undefined {
  if (Array.isArray(row.model_registry)) {
    return row.model_registry[0]?.model_name
  }
  return row.model_registry?.model_name
}

export async function getPendingRecommendations(
  filterOrPage: PendingGovernanceFilter | number = {},
  pageSizeArg = 20
): Promise<{
  data: PendingRecommendationRow[]
  count: number
  page: number
  page_size: number
}> {
  const filter: PendingGovernanceFilter =
    typeof filterOrPage === 'number'
      ? { page: filterOrPage, page_size: pageSizeArg }
      : filterOrPage

  const page = Math.max(1, filter.page ?? 1)
  const page_size = Math.min(50, Math.max(5, filter.page_size ?? pageSizeArg))
  const sort: GovernanceSort = filter.sort ?? 'urgency'
  const from = (page - 1) * page_size
  const to = from + page_size - 1

  const supabase = await createClient()
  const [{ byName, perfIds, riskIds }, entityFilter] = await Promise.all([
    getModelPartitions(),
    resolveEntityFilterClause({
      school_id: filter.school_id,
      search: filter.search,
    }),
  ])

  if (entityFilter.empty) {
    return { data: [], count: 0, page, page_size }
  }

  const selectedModelIds = filter.model ? (byName.get(filter.model) ?? []) : null
  if (filter.model && (!selectedModelIds || selectedModelIds.length === 0)) {
    return { data: [], count: 0, page, page_size }
  }

  const applyCommonFilters = (
    modelIds: string[] | null,
    tier: TriageTier | undefined,
    isPerfBranch: boolean | null
  ) => {
    let q = supabase
      .from('ai_recommendations')
      .select(
        `
        id, entity_type, entity_id, score, confidence,
        completeness_at_inference, data_sufficiency_note, generated_at, expires_at,
        model_registry!inner (model_name, model_version)
      `,
        { count: 'exact' }
      )
      .eq('data_mode', DATA_MODE)
      .eq('status', 'pending_review')

    if (modelIds && modelIds.length > 0) {
      q = q.in('model_id', modelIds)
    }

    if (entityFilter.clause) {
      q = q.or(entityFilter.clause)
    }

    if (tier === 'watch') {
      q = q.gte('score', 50).lt('score', 70)
    } else if (tier === 'urgent') {
      if (isPerfBranch === true) {
        q = q.lt('score', 50)
      } else if (isPerfBranch === false) {
        q = q.gte('score', 70)
      } else if (perfIds.length > 0 && riskIds.length > 0) {
        q = q.or(
          `and(model_id.in.(${perfIds.join(',')}),score.lt.50),and(model_id.in.(${riskIds.join(',')}),score.gte.70)`
        )
      }
    } else if (tier === 'routine') {
      if (isPerfBranch === true) {
        q = q.gte('score', 70)
      } else if (isPerfBranch === false) {
        q = q.lt('score', 50)
      } else if (perfIds.length > 0 && riskIds.length > 0) {
        q = q.or(
          `and(model_id.in.(${perfIds.join(',')}),score.gte.70),and(model_id.in.(${riskIds.join(',')}),score.lt.50)`
        )
      }
    }

    return q
  }

  let rawRows: RawRecoRow[] = []
  let totalCount = 0

  // For cross-model urgency sorting, k-way merge risk DESC + school_performance ASC cleanly.
  if (sort === 'urgency' && !filter.model) {
    const fetchLimit = Math.min(to + 1, 500)
    const [riskRes, perfRes] = await Promise.all([
      riskIds.length > 0
        ? applyCommonFilters(riskIds, filter.tier, false)
            .order('score', { ascending: false })
            .range(0, fetchLimit - 1)
        : Promise.resolve({ data: [], error: null, count: 0 }),
      perfIds.length > 0
        ? applyCommonFilters(perfIds, filter.tier, true)
            .order('score', { ascending: true })
            .range(0, fetchLimit - 1)
        : Promise.resolve({ data: [], error: null, count: 0 }),
    ])

    if (riskRes.error) throw new Error(riskRes.error.message)
    if (perfRes.error) throw new Error(perfRes.error.message)

    totalCount = (riskRes.count ?? 0) + (perfRes.count ?? 0)
    const combined = [
      ...((riskRes.data ?? []) as RawRecoRow[]),
      ...((perfRes.data ?? []) as RawRecoRow[]),
    ].sort((a, b) => {
      const uDiff =
        getUrgencyScore(getModelNameFromRow(b), b.score) -
        getUrgencyScore(getModelNameFromRow(a), a.score)
      if (uDiff !== 0) return uDiff
      return new Date(b.generated_at).getTime() - new Date(a.generated_at).getTime()
    })

    rawRows = combined.slice(from, to + 1)
  } else {
    const isPerfOnly = filter.model === 'school_performance'
    let query = applyCommonFilters(
      selectedModelIds,
      filter.tier,
      filter.model ? isPerfOnly : null
    )

    if (sort === 'newest') {
      query = query.order('generated_at', { ascending: false })
    } else if (sort === 'score_asc') {
      query = query.order('score', { ascending: true })
    } else if (sort === 'urgency' && isPerfOnly) {
      query = query.order('score', { ascending: true })
    } else {
      query = query.order('score', { ascending: false })
    }

    const { data, error, count } = await query.range(from, to)
    if (error) throw new Error(error.message)
    rawRows = (data ?? []) as RawRecoRow[]
    totalCount = count ?? 0
  }

  // Enrich entity names
  const studentIds = rawRows
    .filter((r) => r.entity_type === 'student')
    .map((r) => r.entity_id)
  const schoolIds = rawRows
    .filter((r) => r.entity_type === 'school')
    .map((r) => r.entity_id)

  const [students, schools] = await Promise.all([
    studentIds.length > 0
      ? supabase.from('students').select('id, full_name, grade_level').in('id', studentIds)
      : { data: [] },
    schoolIds.length > 0
      ? supabase.from('schools').select('id, name').in('id', schoolIds)
      : { data: [] },
  ])

  const studentMap = Object.fromEntries(
    (students.data ?? []).map((student) => [student.id, student])
  )
  const schoolMap = Object.fromEntries(
    (schools.data ?? []).map((school) => [school.id, school])
  )

  const enriched: PendingRecommendationRow[] = rawRows.map((row) => {
    const modelName = getModelNameFromRow(row)
    return {
      id: row.id,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      score: row.score,
      confidence: row.confidence,
      completeness_at_inference: row.completeness_at_inference,
      data_sufficiency_note: row.data_sufficiency_note,
      generated_at: row.generated_at,
      expires_at: row.expires_at,
      model_name: modelName,
      entity_name:
        row.entity_type === 'student'
          ? (studentMap[row.entity_id]?.full_name ?? 'N/A')
          : (schoolMap[row.entity_id]?.name ?? 'N/A'),
      entity_grade: studentMap[row.entity_id]?.grade_level ?? null,
      tier: getRecommendationTier(modelName, row.score),
    }
  })

  return { data: enriched, count: totalCount, page, page_size }
}

export async function getAuditLog(
  filterOrPage: AuditLogFilter | number = {},
  pageSizeArg = 20
) {
  const filter: AuditLogFilter =
    typeof filterOrPage === 'number'
      ? { page: filterOrPage, page_size: pageSizeArg }
      : filterOrPage

  const page = Math.max(1, filter.page ?? 1)
  const page_size = Math.min(50, Math.max(5, filter.page_size ?? pageSizeArg))
  const from = (page - 1) * page_size
  const to = from + page_size - 1

  const supabase = await createClient()
  const { byName } = await getModelPartitions()

  let query = supabase
    .from('ai_decision_logs')
    .select(
      `
      *,
      user_profiles!decided_by (full_name, role),
      ai_recommendations!inner (
        entity_type, entity_id, score, data_mode, model_id,
        model_registry (model_name)
      )
    `,
      { count: 'exact' }
    )
    .eq('ai_recommendations.data_mode', DATA_MODE)
    .order('decided_at', { ascending: false })

  if (filter.decision) {
    query = query.eq('decision', filter.decision)
  }

  if (filter.model) {
    const modelIds = byName.get(filter.model) ?? []
    if (modelIds.length === 0) {
      return { data: [], count: 0, page, page_size }
    }
    query = query.in('ai_recommendations.model_id', modelIds)
  }

  const cleanSearch = sanitizeSearchTerm(filter.search)
  if (cleanSearch) {
    const pattern = `%${cleanSearch}%`
    const entityFilter = await resolveEntityFilterClause({ search: cleanSearch })
    if (!entityFilter.empty && entityFilter.clause) {
      const { data: recMatches } = await supabase
        .from('ai_recommendations')
        .select('id')
        .eq('data_mode', DATA_MODE)
        .or(entityFilter.clause)
        .limit(100)
      const matchedRecoIds = (recMatches ?? []).map((r) => r.id)
      if (matchedRecoIds.length > 0) {
        query = query.or(
          `justification.ilike.${pattern},recommendation_id.in.(${matchedRecoIds.join(',')})`
        )
      } else {
        query = query.ilike('justification', pattern)
      }
    } else {
      query = query.ilike('justification', pattern)
    }
  }

  const { data, error, count } = await query.range(from, to)
  if (error) throw new Error(error.message)

  const rows = data ?? []
  const studentIds = rows
    .filter((row) => {
      const recommendation = row.ai_recommendations as {
        entity_type?: string
        entity_id?: string
      } | null
      return recommendation?.entity_type === 'student'
    })
    .map((row) => {
      const recommendation = row.ai_recommendations as {
        entity_type?: string
        entity_id?: string
      } | null
      return recommendation?.entity_id
    })
    .filter(Boolean)

  const schoolIds = rows
    .filter((row) => {
      const recommendation = row.ai_recommendations as {
        entity_type?: string
        entity_id?: string
      } | null
      return recommendation?.entity_type === 'school'
    })
    .map((row) => {
      const recommendation = row.ai_recommendations as {
        entity_type?: string
        entity_id?: string
      } | null
      return recommendation?.entity_id
    })
    .filter(Boolean)

  const [students, schools] = await Promise.all([
    studentIds.length > 0
      ? supabase.from('students').select('id, full_name').in('id', studentIds)
      : { data: [] },
    schoolIds.length > 0
      ? supabase.from('schools').select('id, name').in('id', schoolIds)
      : { data: [] },
  ])

  const studentMap = Object.fromEntries(
    (students.data ?? []).map((student) => [student.id, student.full_name])
  )
  const schoolMap = Object.fromEntries(
    (schools.data ?? []).map((school) => [school.id, school.name])
  )

  const enriched = rows.map((r) => ({
    ...r,
    decider_name: r.user_profiles?.full_name ?? 'N/A',
    decider_role: r.user_profiles?.role ?? 'N/A',
    model_name: r.ai_recommendations?.model_registry?.model_name ?? 'N/A',
    entity_type: r.ai_recommendations?.entity_type ?? 'N/A',
    entity_name:
      r.ai_recommendations?.entity_type === 'student'
        ? (studentMap[r.ai_recommendations?.entity_id] ?? 'N/A')
        : (schoolMap[r.ai_recommendations?.entity_id] ?? 'N/A'),
    score: r.ai_recommendations?.score ?? null,
  }))

  return { data: enriched, count: count ?? 0, page, page_size }
}
