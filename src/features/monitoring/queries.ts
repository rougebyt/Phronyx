import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'

export interface ModelHealthRow {
  id: string
  model_name: string
  model_version: string
  algorithm: string
  training_date: string
  accuracy_score: number | null
  f1_score: number | null
  roc_auc: number | null
  is_active: boolean
  training_source: string
  training_rows: number | null
}

export async function getModelHealth(): Promise<ModelHealthRow[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('model_registry')
    .select('id, model_name, model_version, algorithm, training_date, accuracy_score, f1_score, roc_auc, is_active, training_source, training_rows')
    .eq('data_mode', DATA_MODE)
    .order('training_date', { ascending: false })

  if (error) throw new Error(error.message)
  return (data ?? []) as ModelHealthRow[]
}

export async function getDriftLogs() {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('model_drift_logs')
    .select('*, model_registry!inner(model_name)')
    .eq('data_mode', DATA_MODE)
    .order('detected_at', { ascending: false })
    .limit(50)

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getModelMetrics() {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('model_metrics')
    .select('*, model_registry!inner(model_name, is_active)')
    .order('recorded_at', { ascending: false })
    .limit(100)

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getBiasSnapshot() {
  const supabase = await createClient()

  // Get equity gap scores disaggregated by gender
  const { data: equityModels } = await supabase
    .from('model_registry')
    .select('id')
    .eq('model_name', 'equity_gap_analyzer')
    .eq('data_mode', DATA_MODE)
    .limit(1)

  const modelId = equityModels?.[0]?.id
  const { data: recos } = modelId
    ? await supabase
        .from('ai_recommendations')
        .select('score, entity_id')
        .eq('data_mode', DATA_MODE)
        .eq('model_id', modelId)
        .limit(2000)
    : { data: null }

  if (!recos || recos.length === 0) {
    return { female_avg: null, male_avg: null, gap: null, total_analyzed: 0 }
  }

  // Pull student genders for these entity IDs
  const entityIds = recos.map((r) => r.entity_id)
  const { data: students } = await supabase
    .from('students')
    .select('id, gender')
    .in('id', entityIds)

  const genderMap = Object.fromEntries((students ?? []).map((s) => [s.id, s.gender]))

  const femaleScores = recos
    .filter((r) => genderMap[r.entity_id] === 'female')
    .map((r) => r.score)

  const maleScores = recos
    .filter((r) => genderMap[r.entity_id] === 'male')
    .map((r) => r.score)

  const avg = (arr: number[]) => arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : null

  const female_avg = avg(femaleScores)
  const male_avg   = avg(maleScores)
  const gap        = female_avg !== null && male_avg !== null ? female_avg - male_avg : null

  return {
    female_avg: female_avg ? Math.round(female_avg * 10) / 10 : null,
    male_avg:   male_avg   ? Math.round(male_avg   * 10) / 10 : null,
    gap:        gap        ? Math.round(gap         * 10) / 10 : null,
    total_analyzed: recos.length,
    female_count: femaleScores.length,
    male_count:   maleScores.length,
  }
}