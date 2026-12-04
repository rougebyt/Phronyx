import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import type { SimulationInput } from './engine'

export async function getSchoolsForSimulation() {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('schools')
    .select('id, name, school_type')
    .eq('data_mode', DATA_MODE)
    .eq('operational_status', 'active')
    .order('name', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function getSchoolSimulationInput(school_id: string): Promise<SimulationInput | null> {
  const supabase = await createClient()

  const [schoolResult, aggResult, performanceModelResult, resourceModelResult] = await Promise.all([
    supabase
      .from('schools')
      .select('id, name, has_electricity, has_water')
      .eq('id', school_id)
      .eq('data_mode', DATA_MODE)
      .single(),
    supabase
      .from('mv_school_aggregate_features')
      .select('*')
      .eq('school_id', school_id)
      .eq('data_mode', DATA_MODE)
      .maybeSingle(),
    getLatestSchoolModelScore(supabase, school_id, 'school_performance'),
    getLatestSchoolModelScore(supabase, school_id, 'resource_allocation'),
  ])

  if (schoolResult.error || !schoolResult.data) return null

  const school = schoolResult.data
  const agg    = aggResult.data

  // Convert all values to string first to handle mixed number/string types
  // from the materialized view before parsing
  const toFloat = (val: unknown, fallback: number): number =>
    Number.isFinite(Number(val)) ? Number(val) : fallback

  const toInt = (val: unknown, fallback: number): number =>
    Number.isFinite(Number(val)) ? Math.trunc(Number(val)) : fallback

  return {
    school_id:                       school.id,
    school_name:                     school.name,
    current_student_teacher_ratio:   toFloat(agg?.student_teacher_ratio, 40),
    current_textbook_stock:          toFloat(agg?.textbook_stock_estimate, 50),
    current_attendance_rate:         toFloat(agg?.school_attendance_rate_30d, 0.75),
    current_performance_score:       performanceModelResult ?? 65,
    current_resource_priority_score: resourceModelResult ?? 50,
    total_enrolled:                  toInt(agg?.total_enrolled, 100),
    total_teachers:                  toInt(agg?.total_teachers, 5),
    has_electricity:                 school.has_electricity,
    has_water:                       school.has_water,
  }
}

async function getLatestSchoolModelScore(
  supabase: Awaited<ReturnType<typeof createClient>>,
  school_id: string,
  model_name: 'school_performance' | 'resource_allocation'
): Promise<number | null> {
  const { data: model, error: modelError } = await supabase
    .from('model_registry')
    .select('id')
    .eq('model_name', model_name)
    .eq('data_mode', DATA_MODE)
    .eq('is_active', true)
    .maybeSingle()

  if (modelError) throw new Error(modelError.message)
  if (!model) return null

  const { data, error } = await supabase
    .from('ai_recommendations')
    .select('score')
    .eq('model_id', model.id)
    .eq('entity_id', school_id)
    .eq('entity_type', 'school')
    .eq('data_mode', DATA_MODE)
    .order('generated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data?.score ?? null
}