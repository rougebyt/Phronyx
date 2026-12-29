import { describe, expect, it } from 'vitest'
import { interpolate, runSimulation, type InterventionParams, type SensitivityCurves, type SimulationInput } from './engine'

const performance: SensitivityCurves = {
  teachers: [[0, 0], [10, 5], [20, 8]],
  textbooks: [[0, 0], [500, 4]],
  attendance: 3,
  electricity: 2,
  water: 1,
}
const resource: SensitivityCurves = {
  teachers: [[0, 0], [20, -20]],
  textbooks: [[0, 0], [500, -30]],
  attendance: -2,
  electricity: -10,
  water: -10,
}

const baseInput: SimulationInput = {
  school_id: 'school-1',
  school_name: 'Synthetic School',
  current_student_teacher_ratio: 40,
  current_textbook_stock: 50,
  current_attendance_rate: 0.75,
  current_performance_score: 65,
  current_resource_priority_score: 50,
  total_enrolled: 200,
  total_teachers: 5,
  has_electricity: false,
  has_water: false,
  performance_curves: performance,
  resource_curves: resource,
  performance_confidence: 0.9,
  performance_error: 0.05,
}

const noInterventions: InterventionParams = {
  additional_teachers: 0,
  additional_textbooks: 0,
  attendance_intervention: false,
  electricity_intervention: false,
  water_intervention: false,
}

const allInterventions: InterventionParams = {
  additional_teachers: 5,
  additional_textbooks: 250,
  attendance_intervention: true,
  electricity_intervention: true,
  water_intervention: true,
}

describe('runSimulation', () => {
  it('keeps current scores when no intervention is selected', () => {
    const result = runSimulation(baseInput, noInterventions)
    expect(result.interventions).toHaveLength(0)
    expect(result.projected_performance_score).toBe(65)
    expect(result.projected_resource_score).toBe(50)
  })

  it('adds the precomputed effects', () => {
    const result = runSimulation(baseInput, allInterventions)
    expect(result.interventions).toHaveLength(5)
    expect(result.projected_performance_score).toBe(75.5)
    expect(result.projected_resource_score).toBe(8)
  })

  it('clamps projected scores to the 0-100 range', () => {
    const result = runSimulation(
      { ...baseInput, current_performance_score: 99, current_resource_priority_score: 1 },
      allInterventions,
    )
    expect(result.projected_performance_score).toBe(100)
    expect(result.overall_performance_delta).toBe(1)
    expect(result.projected_resource_score).toBe(0)
  })

  it('does not invent effects without stored projections', () => {
    const result = runSimulation({ ...baseInput, performance_curves: null, resource_curves: null }, allInterventions)
    expect(result.interventions).toHaveLength(0)
    expect(result.projected_performance_score).toBe(65)
  })

  it('skips interventions whose current state is unknown', () => {
    const result = runSimulation(
      { ...baseInput, current_attendance_rate: null, has_water: null, has_electricity: true },
      { ...noInterventions, attendance_intervention: true, water_intervention: true, electricity_intervention: true },
    )
    expect(result.interventions).toHaveLength(0)
  })
})

describe('interpolate', () => {
  it('interpolates and clamps to the curve', () => {
    expect(interpolate(performance.teachers, 15)).toBe(6.5)
    expect(interpolate(performance.teachers, 50)).toBe(8)
    expect(interpolate([], 3)).toBe(0)
  })
})
