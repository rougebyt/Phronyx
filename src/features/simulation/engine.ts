/**
 * Education Platform - Policy Simulation Engine
 *
 * Reads sensitivity curves that the offline inference job precomputes for each
 * school. The web app only looks up and combines those stored results.
 */

export type Curve = Array<[number, number]>

export interface SensitivityCurves {
  teachers: Curve
  textbooks: Curve
  attendance: number
  electricity: number
  water: number
}

export interface SimulationInput {
  school_id: string
  school_name: string
  current_student_teacher_ratio: number | null
  current_textbook_stock: number
  current_attendance_rate: number | null
  current_performance_score: number
  current_resource_priority_score: number
  total_enrolled: number
  total_teachers: number
  has_electricity: boolean | null
  has_water: boolean | null
  performance_curves: SensitivityCurves | null
  resource_curves: SensitivityCurves | null
  performance_confidence: number
  performance_error: number | null
}

export interface InterventionParams {
  additional_teachers: number
  additional_textbooks: number
  attendance_intervention: boolean
  electricity_intervention: boolean
  water_intervention: boolean
}

export interface SimulationResult {
  intervention_type: string
  parameter_changed: string
  current_value: string
  projected_value: string
  delta_description: string
  performance_delta: number
  resource_delta: number
  confidence: 'high' | 'medium' | 'low'
  reasoning: string
}

export interface SimulationOutput {
  school_id: string
  school_name: string
  interventions: SimulationResult[]
  overall_performance_delta: number
  overall_resource_delta: number
  projected_performance_score: number
  projected_resource_score: number
  summary: string
  uncertainty_note: string
}

export const ATTENDANCE_GAIN = 0.1

export function interpolate(curve: Curve, x: number): number {
  const first = curve[0]
  if (!first) return 0
  if (x <= first[0]) return first[1]
  let [x0, y0] = first
  for (const [x1, y1] of curve.slice(1)) {
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
    x0 = x1
    y0 = y1
  }
  return y0
}

const round1 = (v: number) => Math.round(v * 10) / 10
const clamp = (v: number) => Math.min(100, Math.max(0, v))

export function runSimulation(input: SimulationInput, params: InterventionParams): SimulationOutput {
  const perf = input.performance_curves
  const res = input.resource_curves
  const results: SimulationResult[] = []
  const confidence: SimulationResult['confidence'] =
    !perf ? 'low' : input.performance_confidence >= 0.85 ? 'medium' : 'low'

  const add = (
    pick: (c: SensitivityCurves) => number,
    item: Omit<SimulationResult, 'performance_delta' | 'resource_delta' | 'confidence' | 'reasoning'>,
    assumption: string,
  ) => {
    const p = perf ? pick(perf) : 0
    const r = res ? pick(res) : 0
    results.push({
      ...item,
      performance_delta: round1(p),
      resource_delta: round1(r),
      confidence,
      reasoning: `${assumption} Resource need changes by ${round1(r).toFixed(1)} points.`,
    })
  }

  if (perf || res) {
    if (params.additional_teachers > 0 && input.total_enrolled > 0) {
      const n = params.additional_teachers
      const newRatio = input.total_enrolled / (input.total_teachers + n)
      add((c) => interpolate(c.teachers, n), {
        intervention_type: 'Additional Teachers',
        parameter_changed: 'Student/Teacher Ratio',
        current_value: input.current_student_teacher_ratio != null ? `${input.current_student_teacher_ratio.toFixed(1)}:1` : 'No teachers',
        projected_value: `${newRatio.toFixed(1)}:1`,
        delta_description: `+${n} teacher${n > 1 ? 's' : ''}`,
      }, 'Assumes the new teachers are qualified.')
    }

    if (params.additional_textbooks > 0 && input.total_enrolled > 0) {
      const n = params.additional_textbooks
      add((c) => interpolate(c.textbooks, n), {
        intervention_type: 'Textbook Supply',
        parameter_changed: 'Textbooks per Student',
        current_value: `${(input.current_textbook_stock / input.total_enrolled).toFixed(2)} per student`,
        projected_value: `${((input.current_textbook_stock + n) / input.total_enrolled).toFixed(2)} per student`,
        delta_description: `+${n} textbooks`,
      }, 'Assumes the added textbooks stay in stock.')
    }

    if (params.attendance_intervention && input.current_attendance_rate != null) {
      const current = input.current_attendance_rate
      const next = Math.max(current, Math.min(current + ATTENDANCE_GAIN, 0.98))
      add((c) => c.attendance, {
        intervention_type: 'Attendance Outreach',
        parameter_changed: 'School Attendance Rate',
        current_value: `${(current * 100).toFixed(1)}%`,
        projected_value: `${(next * 100).toFixed(1)}%`,
        delta_description: `+${((next - current) * 100).toFixed(1)} attendance points`,
      }, 'Assumes outreach raises attendance by 10 points, up to 98%.')
    }

    if (params.electricity_intervention && input.has_electricity === false) {
      add((c) => c.electricity, {
        intervention_type: 'Infrastructure - Electricity',
        parameter_changed: 'Electricity Access',
        current_value: 'No electricity',
        projected_value: 'Connected',
        delta_description: 'School gains electricity access',
      }, 'Assumes a working connection is installed.')
    }

    if (params.water_intervention && input.has_water === false) {
      add((c) => c.water, {
        intervention_type: 'Infrastructure - Water',
        parameter_changed: 'Water Access',
        current_value: 'No water supply',
        projected_value: 'Connected',
        delta_description: 'School gains water supply access',
      }, 'Assumes a working water supply is installed.')
    }
  }

  const perfTotal = results.reduce((s, r) => s + r.performance_delta, 0)
  const resTotal = results.reduce((s, r) => s + r.resource_delta, 0)
  const projectedPerf = clamp(input.current_performance_score + perfTotal)
  const projectedRes = clamp(input.current_resource_priority_score + resTotal)
  const perfDelta = round1(projectedPerf - input.current_performance_score)
  const resDelta = round1(projectedRes - input.current_resource_priority_score)

  const summary = !perf && !res
    ? 'No precomputed projections are available for this school. Rerun the offline inference job.'
    : results.length === 0
      ? 'No interventions selected. Choose one or more interventions to see projected impact.'
      : `Projected performance moves from ${input.current_performance_score.toFixed(0)} to ${projectedPerf.toFixed(0)}, and resource need from ${input.current_resource_priority_score.toFixed(0)} to ${projectedRes.toFixed(0)}.`

  const errorNote = input.performance_error != null
    ? ` The performance model's average error is about ${(input.performance_error * 100).toFixed(1)} points.`
    : ''

  return {
    school_id: input.school_id,
    school_name: input.school_name,
    interventions: results,
    overall_performance_delta: perfDelta,
    overall_resource_delta: resDelta,
    projected_performance_score: round1(projectedPerf),
    projected_resource_score: round1(projectedRes),
    summary,
    uncertainty_note: `Each effect was computed offline by changing one input of the stored model. Effects are added together and reflect associations in the data.${errorNote}`,
  }
}
