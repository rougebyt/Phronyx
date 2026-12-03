import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'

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
  model_registry: { model_name: string } | null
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

  const { data, error } = await supabase
    .from('ai_recommendations')
    .select('entity_type, score, status, model_id, model_registry!inner(model_name)')
    .eq('data_mode', DATA_MODE)
    .eq('status', 'pending_review')

  if (error || !data) {
    return {
      total_pending: 0,
      high_risk_students: 0,
      underserved_students: 0,
      high_priority_schools: 0,
      low_performing_schools: 0,
    }
  }

  const rows = data as unknown as AiSummaryRow[]
  const dropout = rows.filter((row) => row.model_registry?.model_name === 'dropout_indicator')
  const equity = rows.filter((row) => row.model_registry?.model_name === 'equity_gap_analyzer')
  const resource = rows.filter((row) => row.model_registry?.model_name === 'resource_allocation')
  const performance = rows.filter((row) => row.model_registry?.model_name === 'school_performance')

  return {
    total_pending: rows.length,
    high_risk_students: dropout.filter((row) => row.score >= 60).length,
    underserved_students: equity.filter((row) => row.score >= 50).length,
    high_priority_schools: resource.filter((row) => row.score >= 60).length,
    low_performing_schools: performance.filter((row) => row.score < 60).length,
  }
}

export async function getRecommendationsByModel(
  model_name: string,
  options: {
    min_score?: number
    page?: number
    page_size?: number
    status?: string
  } = {}
) {
  const supabase = await createClient()
  const { page = 1, page_size = 20, min_score = 0, status = 'pending_review' } = options
  const from = (page - 1) * page_size
  const to = from + page_size - 1

  // Get model id first
  const { data: model } = await supabase
    .from('model_registry')
    .select('id, model_name, model_version')
    .eq('model_name', model_name)
    .eq('is_active', true)
    .single()

  if (!model) return { data: [], count: 0, page, page_size }

  const query = supabase
    .from('ai_recommendations')
    .select('*', { count: 'exact' })
    .eq('model_id', model.id)
    .eq('data_mode', DATA_MODE)
    .eq('status', status as 'approved' | 'overridden' | 'dismissed' | 'pending_review' | 'expired')
    .gte('score', min_score)
    .order('score', { ascending: false })
    .range(from, to)

  const { data, error, count } = await query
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