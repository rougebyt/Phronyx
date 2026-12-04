import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'

export interface DecisionLogRow {
  id: string
  recommendation_id: string
  decided_by: string
  decision: 'approved' | 'overridden' | 'dismissed'
  justification: string
  override_reason: string | null
  decided_at: string
  // joined
  recommender_score?: number
  recommender_model?: string
  recommender_entity_type?: string
  recommender_entity_id?: string
  decider_name?: string
  decider_role?: string
}

export async function getGovernanceSummary() {
  const supabase = await createClient()

  const [pending, decisions] = await Promise.all([
    supabase
      .from('ai_recommendations')
      .select('id', { count: 'exact', head: true })
      .eq('data_mode', DATA_MODE)
      .eq('status', 'pending_review'),
    supabase
      .from('ai_decision_logs')
      .select('decision, ai_recommendations!inner(data_mode)')
      .eq('ai_recommendations.data_mode', DATA_MODE),
  ])

  const logs = decisions.data ?? []
  return {
    pending:    pending.count ?? 0,
    approved:   logs.filter((d) => d.decision === 'approved').length,
    overridden: logs.filter((d) => d.decision === 'overridden').length,
    dismissed:  logs.filter((d) => d.decision === 'dismissed').length,
    total:      logs.length,
  }
}

export async function getPendingRecommendations(page = 1, page_size = 20) {
  const supabase = await createClient()
  const from = (page - 1) * page_size
  const to   = from + page_size - 1

  const { data, error, count } = await supabase
    .from('ai_recommendations')
    .select(`
      id, entity_type, entity_id, score, confidence,
      data_sufficiency_note, generated_at, expires_at,
      model_registry!inner (model_name, model_version)
    `, { count: 'exact' })
    .eq('data_mode', DATA_MODE)
    .eq('status', 'pending_review')
    .order('score', { ascending: false })
    .range(from, to)

  if (error) throw new Error(error.message)

  // Enrich entity names
  const studentIds = (data ?? []).filter((r) => r.entity_type === 'student').map((r) => r.entity_id)
  const schoolIds  = (data ?? []).filter((r) => r.entity_type === 'school').map((r) => r.entity_id)

  const [students, schools] = await Promise.all([
    studentIds.length > 0
      ? supabase.from('students').select('id, full_name, grade_level').in('id', studentIds)
      : { data: [] },
    schoolIds.length > 0
      ? supabase.from('schools').select('id, name').in('id', schoolIds)
      : { data: [] },
  ])

  const studentMap = Object.fromEntries((students.data ?? []).map((student) => [student.id, student]))
  const schoolMap = Object.fromEntries((schools.data ?? []).map((school) => [school.id, school]))

  const enriched = (data ?? []).map((recommendation) => {
    const r = recommendation as typeof recommendation & {
      model_registry?: { model_name?: string } | null
    }
    return {
    ...r,
    model_name:   r.model_registry?.model_name,
    entity_name:  r.entity_type === 'student'
      ? (studentMap[r.entity_id]?.full_name ?? 'N/A')
      : (schoolMap[r.entity_id]?.name ?? 'N/A'),
    entity_grade: studentMap[r.entity_id]?.grade_level ?? null,
    }
  })

  return { data: enriched, count: count ?? 0, page, page_size }
}

export async function getAuditLog(page = 1, page_size = 20) {
  const supabase = await createClient()
  const from = (page - 1) * page_size
  const to   = from + page_size - 1

  const { data, error, count } = await supabase
    .from('ai_decision_logs')
    .select(`
      *,
      user_profiles!decided_by (full_name, role),
      ai_recommendations!inner (
        entity_type, entity_id, score, data_mode,
        model_registry (model_name)
      )
    `, { count: 'exact' })
    .eq('ai_recommendations.data_mode', DATA_MODE)
    .order('decided_at', { ascending: false })
    .range(from, to)

  if (error) throw new Error(error.message)

  // Enrich entity names
  const rows = data ?? []
  const studentIds = rows
    .filter((row) => {
      const recommendation = row.ai_recommendations as { entity_type?: string; entity_id?: string } | null
      return recommendation?.entity_type === 'student'
    })
    .map((row) => {
      const recommendation = row.ai_recommendations as { entity_type?: string; entity_id?: string } | null
      return recommendation?.entity_id
    })
    .filter(Boolean)

  const schoolIds = rows
    .filter((row) => {
      const recommendation = row.ai_recommendations as { entity_type?: string; entity_id?: string } | null
      return recommendation?.entity_type === 'school'
    })
    .map((row) => {
      const recommendation = row.ai_recommendations as { entity_type?: string; entity_id?: string } | null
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

  const studentMap = Object.fromEntries((students.data ?? []).map((student) => [student.id, student.full_name]))
  const schoolMap = Object.fromEntries((schools.data ?? []).map((school) => [school.id, school.name]))

  const enriched = rows.map((r) => ({
    ...r,
    decider_name:  r.user_profiles?.full_name ?? 'N/A',
    decider_role:  r.user_profiles?.role ?? 'N/A',
    model_name:    r.ai_recommendations?.model_registry?.model_name ?? 'N/A',
    entity_type:   r.ai_recommendations?.entity_type ?? 'N/A',
    entity_name:   r.ai_recommendations?.entity_type === 'student'
      ? (studentMap[r.ai_recommendations?.entity_id] ?? 'N/A')
      : (schoolMap[r.ai_recommendations?.entity_id] ?? 'N/A'),
    score:         r.ai_recommendations?.score ?? null,
  }))

  return { data: enriched, count: count ?? 0, page, page_size }
}