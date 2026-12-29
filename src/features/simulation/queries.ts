import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { isUuid } from '@/lib/route-id'
import { DATA_MODE } from '@/config/data-mode'
import type { SensitivityCurves, SimulationInput } from './engine'

export async function getSchoolsForSimulation() {
  const supabase = await createClient()
  return fetchAllRows((from, to) =>
    supabase
      .from('schools')
      .select('id, name, school_type')
      .eq('data_mode', DATA_MODE)
      .eq('operational_status', 'active')
      .order('name', { ascending: true })
      .order('id')
      .range(from, to)
  )
}

function readCurves(raw: unknown): SensitivityCurves | null {
  const curves = (raw as { sensitivity?: SensitivityCurves } | null)?.sensitivity
  if (!curves || !Array.isArray(curves.teachers) || !Array.isArray(curves.textbooks)) return null
  return curves
}

export async function getSchoolSimulationInput(school_id: string): Promise<SimulationInput | null> {
  if (!isUuid(school_id)) return null
  const supabase = await createClient()

  const [schoolResult, aggResult, performance, resource] = await Promise.all([
    supabase
      .from('schools')
      .select('id, name, has_electricity, has_water')
      .eq('id', school_id)
      .eq('data_mode', DATA_MODE)
      .maybeSingle(),
    supabase
      .from('mv_school_aggregate_features')
      .select('*')
      .eq('school_id', school_id)
      .eq('data_mode', DATA_MODE)
      .maybeSingle(),
    getLatestSchoolRecommendation(supabase, school_id, 'school_performance'),
    getLatestSchoolRecommendation(supabase, school_id, 'resource_allocation'),
  ])

  if (schoolResult.error) throw new Error(schoolResult.error.message)
  if (aggResult.error) throw new Error(aggResult.error.message)
  const school = schoolResult.data
  const agg = aggResult.data
  if (!school || !agg || !performance || !resource) return null

  return {
    school_id: school.id,
    school_name: school.name,
    current_student_teacher_ratio: agg.student_teacher_ratio,
    current_textbook_stock: Math.max(0, agg.textbook_stock_estimate ?? 0),
    current_attendance_rate: agg.school_attendance_rate_30d,
    current_performance_score: performance.score,
    current_resource_priority_score: resource.score,
    total_enrolled: agg.total_enrolled ?? 0,
    total_teachers: agg.total_teachers ?? 0,
    has_electricity: school.has_electricity,
    has_water: school.has_water,
    performance_curves: readCurves(performance.raw_output),
    resource_curves: readCurves(resource.raw_output),
    performance_confidence: performance.confidence,
    performance_error: performance.mae,
  }
}

async function getLatestSchoolRecommendation(
  supabase: Awaited<ReturnType<typeof createClient>>,
  school_id: string,
  model_name: 'school_performance' | 'resource_allocation'
) {
  const { data: model, error: modelError } = await supabase
    .from('model_registry')
    .select('id, metrics')
    .eq('model_name', model_name)
    .eq('data_mode', DATA_MODE)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (modelError) throw new Error(modelError.message)
  if (!model) return null

  const { data, error } = await supabase
    .from('ai_recommendations')
    .select('score, confidence, raw_output')
    .eq('model_id', model.id)
    .eq('entity_id', school_id)
    .eq('entity_type', 'school')
    .eq('data_mode', DATA_MODE)
    .order('generated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) return null
  const mae = (model.metrics as { mae?: unknown } | null)?.mae
  return { ...data, mae: typeof mae === 'number' ? mae : null }
}
