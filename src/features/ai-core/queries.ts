import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { sanitizeSearchTerm } from '@/lib/search-filter'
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

interface AiSummaryRow {
  entity_type: 'student' | 'school' | 'zone' | 'teacher'
  score: number
  status: string
  model_id: string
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

export async function getAiInsightsSummary(): Promise<AiInsightsSummary> {
  const supabase = await createClient()

  const rows: AiSummaryRow[] = []
  const pageSize = 500
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('ai_recommendations')
      .select('entity_type, score, status, model_id')
      .eq('data_mode', DATA_MODE)
      .eq('status', 'pending_review')
      .order('generated_at', { ascending: false })
      .range(from, from + pageSize - 1)

    if (error) throw new Error(error.message)
    rows.push(...((data ?? []) as AiSummaryRow[]))
    if (!data || data.length < pageSize) break
  }

  const modelIds = [...new Set(rows.map((row) => row.model_id))]
  const { data: models, error: modelError } = modelIds.length > 0
    ? await supabase
        .from('model_registry')
        .select('id, model_name')
        .in('id', modelIds)
        .eq('data_mode', DATA_MODE)
    : { data: [], error: null }

  if (modelError) throw new Error(modelError.message)

  const modelNames = new Map((models ?? []).map((model) => [model.id, model.model_name]))
  const rowsForModel = (modelName: string) => rows.filter((row) => modelNames.get(row.model_id) === modelName)
  const dropout = rowsForModel('dropout_indicator')
  const equity = rowsForModel('equity_gap_analyzer')
  const resource = rowsForModel('resource_allocation')
  const performance = rowsForModel('school_performance')

  return {
    total_pending: rows.length,
    high_risk_students: dropout.filter((row) => row.score >= 70).length,
    underserved_students: equity.filter((row) => row.score >= 70).length,
    high_priority_schools: resource.filter((row) => row.score >= 70).length,
    low_performing_schools: performance.filter((row) => row.score < 50).length,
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

  // Get model id first
  const { data: model } = await supabase
    .from('model_registry')
    .select('id, model_name, model_version')
    .eq('model_name', model_name)
    .eq('data_mode', DATA_MODE)
    .eq('is_active', true)
    .maybeSingle()

  if (!model) return { data: [], count: 0, page, page_size }

  const descriptor = getModelDescriptor(model_name)
  const cleanSearch = sanitizeSearchTerm(search)
  const cleanSchoolId = school_id?.trim() || ''

  let matchedEntityIds: string[] | null = null
  if (descriptor.entityLabel === 'School') {
    if (cleanSchoolId && !cleanSearch) {
      matchedEntityIds = [cleanSchoolId]
    } else if (cleanSearch) {
      const pattern = `%${cleanSearch}%`
      let q = supabase
        .from('schools')
        .select('id')
        .eq('data_mode', DATA_MODE)
        .or(`name.ilike.${pattern},alternate_name.ilike.${pattern},emis_code.ilike.${pattern}`)
        .limit(50)
      if (cleanSchoolId) {
        q = q.eq('id', cleanSchoolId)
      }
      const { data: scRows } = await q
      matchedEntityIds = (scRows ?? []).map((s) => s.id)
    }
  } else if (descriptor.entityLabel === 'Student' && (cleanSchoolId || cleanSearch)) {
    let q = supabase
      .from('students')
      .select('id')
      .eq('data_mode', DATA_MODE)
      .limit(100)
    if (cleanSchoolId) {
      q = q.eq('school_id', cleanSchoolId)
    }
    if (cleanSearch) {
      q = q.ilike('full_name', `%${cleanSearch}%`)
    }
    const { data: stRows } = await q
    matchedEntityIds = (stRows ?? []).map((s) => s.id)
  }

  if (matchedEntityIds !== null && matchedEntityIds.length === 0) {
    return { data: [], count: 0, page, page_size }
  }

  let query = supabase
    .from('ai_recommendations')
    .select('*', { count: 'exact' })
    .eq('model_id', model.id)
    .eq('data_mode', DATA_MODE)
    .gte('score', min_score)

  if (status !== 'all') {
    query = query.eq('status', status)
  }

  if (matchedEntityIds !== null) {
    query = query.in('entity_id', matchedEntityIds)
  }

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

  const { data, error, count } = await query.range(from, to)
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
            grade_level: studentMap[r.entity_id].grade_level,
            gender: studentMap[r.entity_id].gender,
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
        ? { school_type: schoolMap[r.entity_id].school_type }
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
      model_registry (model_name, model_version, description, algorithm)
    `)
    .eq('id', id)
    .eq('data_mode', DATA_MODE)
    .single()

  if (error) throw new Error(error.message)
  return data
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