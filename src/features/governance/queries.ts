import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { sanitizeSearchTerm } from '@/lib/search-filter'
import { isUuid } from '@/lib/route-id'
import {
  getRecommendationTier,
  type GovernanceSort,
  type TriageTier,
} from './triage'
import { getDecisionReviewers } from './reviewers'
import { activeRecommendationFilter } from '@/features/ai-core/queries'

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
  const { data, error } = await supabase.from('model_registry').select('id, model_name').eq('data_mode', DATA_MODE)
  if (error) throw new Error(error.message)
  const byName = new Map<string, string[]>()
  const perfIds: string[] = []
  for (const row of data ?? []) {
    byName.set(row.model_name, [...(byName.get(row.model_name) ?? []), row.id])
    if (row.model_name === 'school_performance') perfIds.push(row.id)
  }
  return { byName, perfIds }
}

export async function getGovernanceSummary() {
  const supabase = await createClient()
  const [summaryRes, decisionRes] = await Promise.all([
    supabase.rpc('get_recommendation_summary'),
    supabase.rpc('get_decision_summary'),
  ])
  if (summaryRes.error) throw new Error(summaryRes.error.message)
  if (decisionRes.error) throw new Error(decisionRes.error.message)

  const summary = summaryRes.data ?? []
  const total = (key: 'review_pending' | 'urgent' | 'watch') => summary.reduce((acc, r) => acc + Number(r[key]), 0)
  const decided = (d: string) => Number(decisionRes.data?.find((r) => r.decision === d)?.total ?? 0)
  const approved = decided('approved')
  const overridden = decided('overridden')
  const dismissed = decided('dismissed')

  return {
    pending: total('review_pending'),
    urgent: total('urgent'),
    watch: total('watch'),
    approved,
    overridden,
    dismissed,
    total: approved + overridden + dismissed,
  }
}

async function resolveEntityFilterClause(search: string, schoolId?: string): Promise<{ empty: boolean; clause: string | null }> {
  const cleanSearch = sanitizeSearchTerm(search)
  if (!cleanSearch) return { empty: false, clause: null }
  const supabase = await createClient()
  const pattern = `%${cleanSearch}%`

  let studentQuery = supabase.from('students').select('id').eq('data_mode', DATA_MODE).ilike('full_name', pattern).limit(150)
  let schoolQuery = supabase.from('schools').select('id').eq('data_mode', DATA_MODE)
    .or(`name.ilike.${pattern},alternate_name.ilike.${pattern},emis_code.ilike.${pattern}`).limit(50)
  if (schoolId) {
    studentQuery = studentQuery.eq('school_id', schoolId)
    schoolQuery = schoolQuery.eq('id', schoolId)
  }
  const [stRes, scRes] = await Promise.all([studentQuery, schoolQuery])
  if (stRes.error) throw new Error(stRes.error.message)
  if (scRes.error) throw new Error(scRes.error.message)
  const ids = [...(stRes.data ?? []), ...(scRes.data ?? [])].map((r) => r.id)
  if (ids.length === 0) return { empty: true, clause: null }
  return { empty: false, clause: `entity_id.in.(${ids.join(',')})` }
}

export async function getPendingRecommendations(
  filterOrPage: PendingGovernanceFilter | number = {},
  pageSizeArg = 20
): Promise<{ data: PendingRecommendationRow[]; count: number; page: number; page_size: number }> {
  const filter: PendingGovernanceFilter =
    typeof filterOrPage === 'number' ? { page: filterOrPage, page_size: pageSizeArg } : filterOrPage

  const page = Math.max(1, filter.page ?? 1)
  const page_size = Math.min(50, Math.max(5, filter.page_size ?? pageSizeArg))
  const sort: GovernanceSort = filter.sort ?? 'urgency'
  const from = (page - 1) * page_size
  const to = from + page_size - 1
  const schoolId = filter.school_id && isUuid(filter.school_id.trim()) ? filter.school_id.trim() : undefined

  const supabase = await createClient()
  const [{ byName, perfIds }, entityFilter] = await Promise.all([
    getModelPartitions(),
    resolveEntityFilterClause(filter.search ?? '', schoolId),
  ])
  if (entityFilter.empty || filter.tier === 'routine') return { data: [], count: 0, page, page_size }

  let query = supabase
    .from('ai_recommendations')
    .select(
      `id, entity_type, entity_id, score, confidence, completeness_at_inference,
       data_sufficiency_note, generated_at, expires_at,
       model_registry!inner (model_name, model_version)`,
      { count: 'exact' }
    )
    .eq('data_mode', DATA_MODE)
    .eq('status', 'pending_review')
    .eq('requires_review', true)
    .or(activeRecommendationFilter())

  if (filter.model) {
    const ids = byName.get(filter.model) ?? []
    if (ids.length === 0) return { data: [], count: 0, page, page_size }
    query = query.in('model_id', ids)
  }
  if (schoolId) query = query.eq('school_id', schoolId)
  if (entityFilter.clause) query = query.or(entityFilter.clause)

  if (filter.tier === 'watch') {
    query = query.gte('score', 50).lt('score', 70)
  } else if (filter.tier === 'urgent') {
    query = perfIds.length > 0
      ? query.or(`and(model_id.in.(${perfIds.join(',')}),score.lt.50),and(model_id.not.in.(${perfIds.join(',')}),score.gte.70)`)
      : query.gte('score', 70)
  }

  if (sort === 'newest') query = query.order('generated_at', { ascending: false })
  else if (sort === 'score_asc') query = query.order('score', { ascending: true })
  else if (sort === 'score_desc') query = query.order('score', { ascending: false })
  else query = query.order('urgency_score', { ascending: false }).order('generated_at', { ascending: false })

  const { data, error, count } = await query.order('id').range(from, to)
  if (error) throw new Error(error.message)
  const rawRows = data ?? []

  const studentIds = rawRows.filter((r) => r.entity_type === 'student').map((r) => r.entity_id)
  const schoolIds = rawRows.filter((r) => r.entity_type === 'school').map((r) => r.entity_id)
  const [students, schools] = await Promise.all([
    studentIds.length > 0 ? supabase.from('students').select('id, full_name, grade_level').in('id', studentIds) : { data: [] },
    schoolIds.length > 0 ? supabase.from('schools').select('id, name').in('id', schoolIds) : { data: [] },
  ])
  const studentMap = new Map((students.data ?? []).map((s) => [s.id, s]))
  const schoolMap = new Map((schools.data ?? []).map((s) => [s.id, s.name]))

  const enriched: PendingRecommendationRow[] = rawRows.map((row) => {
    const modelName = row.model_registry?.model_name
    const student = studentMap.get(row.entity_id)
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
      entity_name: row.entity_type === 'student' ? (student?.full_name ?? 'N/A') : (schoolMap.get(row.entity_id) ?? 'N/A'),
      entity_grade: student?.grade_level ?? null,
      tier: getRecommendationTier(modelName, row.score),
    }
  })

  return { data: enriched, count: count ?? 0, page, page_size }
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
    const entityFilter = await resolveEntityFilterClause(cleanSearch)
    if (!entityFilter.empty && entityFilter.clause) {
      const { data: recMatches } = await supabase
        .from('ai_recommendations')
        .select('id')
        .eq('data_mode', DATA_MODE)
        .or(entityFilter.clause)
        .in('status', ['approved', 'overridden', 'dismissed'])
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
  const idsFor = (type: string) =>
    rows.filter((row) => row.ai_recommendations?.entity_type === type).map((row) => row.ai_recommendations!.entity_id)
  const studentIds = idsFor('student')
  const schoolIds = idsFor('school')

  const [students, schools, reviewers] = await Promise.all([
    studentIds.length > 0
      ? supabase.from('students').select('id, full_name').in('id', studentIds)
      : { data: [] },
    schoolIds.length > 0
      ? supabase.from('schools').select('id, name').in('id', schoolIds)
      : { data: [] },
    getDecisionReviewers(supabase, rows.map((row) => row.decided_by)),
  ])

  const names = new Map<string, string>([
    ...(students.data ?? []).map((s) => [s.id, s.full_name] as [string, string]),
    ...(schools.data ?? []).map((s) => [s.id, s.name] as [string, string]),
  ])

  const enriched = rows.map((r) => ({
    ...r,
    decider_name: reviewers.get(r.decided_by)?.full_name ?? 'N/A',
    decider_role: reviewers.get(r.decided_by)?.role ?? 'N/A',
    model_name: r.ai_recommendations?.model_registry?.model_name ?? 'N/A',
    entity_type: r.ai_recommendations?.entity_type ?? 'N/A',
    entity_name: names.get(r.ai_recommendations?.entity_id ?? '') ?? 'N/A',
    score: r.ai_recommendations?.score ?? null,
  }))

  return { data: enriched, count: count ?? 0, page, page_size }
}
