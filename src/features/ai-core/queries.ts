import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { sanitizeSearchTerm } from '@/lib/search-filter'
import { isUuid } from '@/lib/route-id'
import { getModelDescriptor } from './model-meta'
import type { GovernanceSort, TriageTier } from '@/features/governance/triage'

export interface ShapDriver {
  feature: string
  value: number
  impact: 'positive' | 'negative'
  display_label: string
}

export interface AiRecommendationRow {
  id: string
  model_id: string
  entity_type: 'student' | 'school' | 'zone' | 'teacher'
  entity_id: string
  score: number
  confidence: number
  confidence_band_low: number | null
  confidence_band_high: number | null
  shap_drivers: ShapDriver[]
  data_sufficiency_note: string | null
  completeness_at_inference: number | null
  status: string
  generated_at: string
  expires_at: string | null
  data_mode: string
  // Joined
  model_name?: string
  model_version?: string
  entity_name?: string
}

interface EnrichedRecommendation {
  id: string
  model_id: string
  entity_type: 'student' | 'school' | 'zone' | 'teacher'
  entity_id: string
  score: number
  confidence: number
  shap_drivers: ShapDriver[]
  generated_at: string
  data_mode: string
  status: string
  confidence_band_low: number | null
  confidence_band_high: number | null
  data_sufficiency_note: string | null
  completeness_at_inference: number | null
  expires_at: string | null
  requires_review: boolean
  entity_name?: string
  entity_meta?: {
    grade_level?: number
    gender?: string
    school_type?: string
  } | null
  model_name?: string
  model_version?: string
}

export interface AiInsightsSummary {
  total_pending: number
  high_risk_students: number
  underserved_students: number
  high_priority_schools: number
  low_performing_schools: number
}

export function activeRecommendationFilter() {
  return `expires_at.is.null,expires_at.gt.${new Date().toISOString()}`
}

export async function getAiInsightsSummary(): Promise<AiInsightsSummary> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_recommendation_summary')
  if (error) throw new Error(error.message)
  const rows = data ?? []
  const urgent = (name: string) => Number(rows.find((r) => r.model_name === name)?.urgent ?? 0)
  return {
    total_pending: rows.reduce((acc, r) => acc + Number(r.review_pending), 0),
    high_risk_students: urgent('dropout_indicator'),
    underserved_students: urgent('equity_gap_analyzer'),
    high_priority_schools: urgent('resource_allocation'),
    low_performing_schools: urgent('school_performance'),
  }
}

export async function getRecommendationsByModel(
  model_name: string,
  options: {
    min_score?: number
    page?: number
    page_size?: number
    status?: 'approved' | 'overridden' | 'dismissed' | 'pending_review' | 'expired' | 'all'
    tier?: TriageTier
    sort?: GovernanceSort
    school_id?: string
    search?: string
  } = {}
) {
  const supabase = await createClient()
  const {
    page = 1,
    page_size = 20,
    min_score = 0,
    status = 'pending_review',
    tier,
    sort = 'urgency',
    school_id,
    search,
  } = options
  const from = (page - 1) * page_size
  const to = from + page_size - 1

  const { data: model, error: modelError } = await supabase
    .from('model_registry')
    .select('id, model_name, model_version')
    .eq('model_name', model_name)
    .eq('data_mode', DATA_MODE)
    .eq('is_active', true)
    .order('training_date', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (modelError) throw new Error(modelError.message)
  if (!model) return { data: [], count: 0, page, page_size }

  const descriptor = getModelDescriptor(model_name)
  const cleanSearch = sanitizeSearchTerm(search)
  const cleanSchoolId = school_id && isUuid(school_id.trim()) ? school_id.trim() : ''

  let matchedEntityIds: string[] | null = null
  if (cleanSearch) {
    const pattern = `%${cleanSearch}%`
    if (descriptor.entityLabel === 'School') {
      let q = supabase
        .from('schools')
        .select('id')
        .eq('data_mode', DATA_MODE)
        .or(`name.ilike.${pattern},alternate_name.ilike.${pattern},emis_code.ilike.${pattern}`)
        .limit(100)
      if (cleanSchoolId) q = q.eq('id', cleanSchoolId)
      const { data: scRows, error: searchError } = await q
      if (searchError) throw new Error(searchError.message)
      matchedEntityIds = (scRows ?? []).map((s) => s.id)
    } else {
      let q = supabase
        .from('students')
        .select('id')
        .eq('data_mode', DATA_MODE)
        .ilike('full_name', pattern)
        .limit(150)
      if (cleanSchoolId) q = q.eq('school_id', cleanSchoolId)
      const { data: stRows, error: searchError } = await q
      if (searchError) throw new Error(searchError.message)
      matchedEntityIds = (stRows ?? []).map((s) => s.id)
    }
    if (matchedEntityIds.length === 0) return { data: [], count: 0, page, page_size }
  }

  let query = supabase
    .from('ai_recommendations')
    .select(
      'id, model_id, entity_type, entity_id, score, confidence, confidence_band_low, confidence_band_high, shap_drivers, data_sufficiency_note, completeness_at_inference, status, generated_at, expires_at, data_mode, requires_review',
      { count: 'exact' }
    )
    .eq('model_id', model.id)
    .eq('data_mode', DATA_MODE)
    .gte('score', min_score)

  if (status === 'expired') {
    query = query.or(`status.eq.expired,and(status.eq.pending_review,expires_at.lte.${new Date().toISOString()})`)
  } else if (status !== 'all') {
    query = query.eq('status', status)
    if (status === 'pending_review') query = query.or(activeRecommendationFilter())
  }

  if (cleanSchoolId) query = query.eq('school_id', cleanSchoolId)
  if (matchedEntityIds !== null) query = query.in('entity_id', matchedEntityIds)

  if (tier === 'watch') {
    query = query.gte('score', 50).lt('score', 70)
  } else if (tier === 'urgent') {
    query = descriptor.higherIsBetter
      ? query.lt('score', 50)
      : query.gte('score', 70)
  } else if (tier === 'routine') {
    query = descriptor.higherIsBetter
      ? query.gte('score', 70)
      : query.lt('score', 50)
  }

  if (sort === 'newest') {
    query = query.order('generated_at', { ascending: false })
  } else if (sort === 'score_asc') {
    query = query.order('score', { ascending: true })
  } else if (sort === 'score_desc') {
    query = query.order('score', { ascending: false })
  } else {
    // 'urgency': lowest school performance first, highest risk/need first
    query = query.order('score', { ascending: descriptor.higherIsBetter })
  }

  const { data, error, count } = await query.order('id').range(from, to)
  if (error) throw new Error(error.message)

  // Enrich with entity names
  const enriched = await enrichWithEntityNames(supabase, (data ?? []) as unknown as EnrichedRecommendation[])

  return {
    data: enriched.map((r) => ({ ...r, model_name: model.model_name, model_version: model.model_version })),
    count: count ?? 0,
    page,
    page_size,
  }
}

async function enrichWithEntityNames(
  supabase: Awaited<ReturnType<typeof createClient>>,
  recommendations: EnrichedRecommendation[]
): Promise<EnrichedRecommendation[]> {
  if (recommendations.length === 0) return []

  const entityType = recommendations[0]?.entity_type
  if (!entityType) return recommendations

  if (entityType === 'student') {
    const ids = recommendations.map((r) => r.entity_id)
    const { data: students } = await supabase
      .from('students')
      .select('id, full_name, grade_level, gender, school_id')
      .in('id', ids)

    const studentMap = Object.fromEntries((students ?? []).map((student) => [student.id, student]))
    return recommendations.map((r) => ({
      ...r,
      entity_name: studentMap[r.entity_id]?.full_name ?? 'Unknown',
      entity_meta: studentMap[r.entity_id]
        ? {
            grade_level: studentMap[r.entity_id]!.grade_level,
            gender: studentMap[r.entity_id]!.gender,
          }
        : null,
    }))
  }

  if (entityType === 'school') {
    const ids = recommendations.map((r) => r.entity_id)
    const { data: schools } = await supabase
      .from('schools')
      .select('id, name, school_type')
      .in('id', ids)

    const schoolMap = Object.fromEntries((schools ?? []).map((school) => [school.id, school]))
    return recommendations.map((r) => ({
      ...r,
      entity_name: schoolMap[r.entity_id]?.name ?? 'Unknown',
      entity_meta: schoolMap[r.entity_id]
        ? { school_type: schoolMap[r.entity_id]!.school_type }
        : null,
    }))
  }

  return recommendations
}

export async function getRecommendationById(id: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('ai_recommendations')
    .select(`
      *,
      model_registry (model_name, model_version, description, algorithm, metrics, training_source)
    `)
    .eq('id', id)
    .eq('data_mode', DATA_MODE)
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) return null
  const expired = data.status === 'pending_review' && data.expires_at !== null && new Date(data.expires_at) <= new Date()
  return {
    ...data,
    status: expired ? ('expired' as const) : data.status,
    shap_drivers: (Array.isArray(data.shap_drivers) ? data.shap_drivers : []) as unknown as ShapDriver[],
  }
}

export async function getModelRegistry() {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('model_registry')
    .select('*')
    .eq('data_mode', DATA_MODE)
    .order('training_date', { ascending: false })

  if (error) throw new Error(error.message)
  return data ?? []
}