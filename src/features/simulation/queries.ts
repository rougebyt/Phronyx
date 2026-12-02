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

  const [schoolResult, aggResult, performanceResult, resourceResult] = await Promise.all([
    supabase
      .from('schools')
      .select('id, name, has_electricity, has_water')
      .eq('id', school_id)
      .single(),
    supabase
      .from('mv_school_aggregate_features')
      .select('*')
      .eq('school_id', school_id)
      .single(),
    supabase
      .from('ai_recommendations')
      .select('score')
      .eq('entity_id', school_id)
      .eq('entity_type', 'school')
      .eq('data_mode', DATA_MODE)
      .order('generated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('ai_recommendations')
      .select('score')
      .eq('entity_id', school_id)
      .eq('entity_type', 'school')
      .eq('data_mode', DATA_MODE)
      .order('generated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  if (schoolResult.error || !schoolResult.data) return null

  const school = schoolResult.data
  const agg    = aggResult.data

  // Convert all values to string first to handle mixed number/string types
  // from the materialized view before parsing
  const toFloat = (val: unknown, fallback: number): number =>
    parseFloat(String(val ?? fallback)) || fallback

  const toInt = (val: unknown, fallback: number): number =>
    parseInt(String(val ?? fallback)) || fallback

  return {
    school_id:                       school.id,
    school_name:                     school.name,
    current_student_teacher_ratio:   toFloat(agg?.student_teacher_ratio, 40),
    current_textbook_stock:          toFloat(agg?.textbook_stock_estimate, 50),
    current_attendance_rate:         toFloat(agg?.school_attendance_rate_30d, 0.75),
    current_performance_score:       performanceResult.data?.score ?? 65,
    current_resource_priority_score: resourceResult.data?.score ?? 50,
    total_enrolled:                  toInt(agg?.total_enrolled, 100),
    total_teachers:                  toInt(agg?.total_teachers, 5),
    has_electricity:                 school.has_electricity,
    has_water:                       school.has_water,
  }
}