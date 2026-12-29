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
  metrics: Record<string, unknown>
}

export async function getModelHealth(): Promise<ModelHealthRow[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('model_registry')
    .select('id, model_name, model_version, algorithm, training_date, accuracy_score, f1_score, roc_auc, is_active, training_source, training_rows, metrics')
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
    .eq('data_mode', DATA_MODE)
    .order('measured_at', { ascending: false })
    .limit(100)

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getBiasSnapshot() {
  const supabase = await createClient()
  const empty = { female_avg: null, male_avg: null, gap: null, total_analyzed: 0, female_count: 0, male_count: 0 }

  const { data: model, error: modelError } = await supabase
    .from('model_registry')
    .select('id')
    .eq('model_name', 'dropout_indicator')
    .eq('data_mode', DATA_MODE)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (modelError) throw new Error(modelError.message)
  if (!model) return empty

  const { data, error } = await supabase.rpc('get_model_gender_breakdown', { p_model_id: model.id })
  if (error) throw new Error(error.message)
  const rows = data ?? []
  const female = rows.find((r) => r.gender === 'female')
  const male = rows.find((r) => r.gender === 'male')
  const round = (v: number) => Math.round(v * 10) / 10

  return {
    female_avg: female ? round(female.avg_score) : null,
    male_avg: male ? round(male.avg_score) : null,
    gap: female && male ? round(female.avg_score - male.avg_score) : null,
    total_analyzed: rows.reduce((acc, r) => acc + Number(r.total), 0),
    female_count: Number(female?.total ?? 0),
    male_count: Number(male?.total ?? 0),
  }
}
