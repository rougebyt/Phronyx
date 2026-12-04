import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import type { SimulationInput, SimulationWeights } from './engine'
import type { ShapDriver } from '@/types'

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

function calibrateWeightsFromShap(
  drivers: ShapDriver[] | null,
  defaults: SimulationWeights,
  scaleFactor: number
): Partial<SimulationWeights> {
  if (!drivers || drivers.length === 0) return {}
  const maxAbs = Math.max(...drivers.map((d) => Math.abs(d.value)), 0.0001)
  const overrides: Partial<SimulationWeights> = {}

  for (const key of Object.keys(defaults) as Array<keyof SimulationWeights>) {
    const match = drivers.find((d) => d.feature === key)
    if (match) {
      const normalized = Math.min(1.5, Math.max(0.5, 0.75 + (Math.abs(match.value) / maxAbs) * scaleFactor))
      overrides[key] = Number((defaults[key] * normalized).toFixed(3))
    }
  }
  return overrides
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
    getLatestSchoolRecommendation(supabase, school_id, 'school_performance'),
    getLatestSchoolRecommendation(supabase, school_id, 'resource_allocation'),
  ])

  if (schoolResult.error || !schoolResult.data) return null

  const school = schoolResult.data
  const agg = aggResult.data

  const toFloat = (val: unknown, fallback: number): number =>
    Number.isFinite(Number(val)) ? Number(val) : fallback

  const toInt = (val: unknown, fallback: number): number =>
    Number.isFinite(Number(val)) ? Math.trunc(Number(val)) : fallback

  const perfOverrides = calibrateWeightsFromShap(
    performanceModelResult?.shap_drivers ?? null,
    {
      student_teacher_ratio: -0.35,
      textbook_per_student: 0.28,
      school_attendance_rate_30d: 0.40,
      has_electricity: 0.15,
      has_water: 0.12,
    },
    0.5
  )

  const resOverrides = calibrateWeightsFromShap(
    resourceModelResult?.shap_drivers ?? null,
    {
      student_teacher_ratio: 0.30,
      textbook_per_student: -0.35,
      school_attendance_rate_30d: -0.25,
      has_electricity: -0.20,
      has_water: -0.15,
    },
    0.5
  )

  const hasShap = Object.keys(perfOverrides).length > 0 || Object.keys(resOverrides).length > 0

  return {
    school_id: school.id,
    school_name: school.name,
    current_student_teacher_ratio: toFloat(agg?.student_teacher_ratio, 25),
    current_textbook_stock: toFloat(agg?.textbook_stock_estimate, 50),
    current_attendance_rate: toFloat(agg?.school_attendance_rate_30d, 0.75),
    current_performance_score: performanceModelResult?.score ?? 65,
    current_resource_priority_score: resourceModelResult?.score ?? 50,
    total_enrolled: toInt(agg?.total_enrolled, 100),
    total_teachers: toInt(agg?.total_teachers, 5),
    has_electricity: school.has_electricity,
    has_water: school.has_water,
    performance_weights: perfOverrides,
    resource_weights: resOverrides,
    weights_source: hasShap ? 'model_shap' : 'baseline',
  }
}

async function getLatestSchoolRecommendation(
  supabase: Awaited<ReturnType<typeof createClient>>,
  school_id: string,
  model_name: 'school_performance' | 'resource_allocation'
): Promise<{ score: number; shap_drivers: ShapDriver[] | null } | null> {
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
    .select('score, shap_drivers')
    .eq('model_id', model.id)
    .eq('entity_id', school_id)
    .eq('entity_type', 'school')
    .eq('data_mode', DATA_MODE)
    .order('generated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) return null
  return {
    score: data.score,
    shap_drivers: Array.isArray(data.shap_drivers) ? (data.shap_drivers as ShapDriver[]) : null,
  }
}
