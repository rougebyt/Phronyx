import { describe, expect, it } from 'vitest'
import { runSimulation, type InterventionParams, type SimulationInput } from './engine'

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
}

const noInterventions: InterventionParams = {
  additional_teachers: 0,
  additional_textbooks: 0,
  attendance_intervention: false,
  electricity_intervention: false,
  water_intervention: false,
}

describe('runSimulation', () => {
  it('returns a bounded result when no intervention is selected', () => {
    const result = runSimulation(baseInput, noInterventions)

    expect(result.interventions).toHaveLength(0)
    expect(result.projected_performance_score).toBe(65)
    expect(result.projected_resource_score).toBe(50)
  })

  it('improves projected performance and reduces resource urgency', () => {
    const result = runSimulation(baseInput, {
      additional_teachers: 3,
      additional_textbooks: 100,
      attendance_intervention: true,
      electricity_intervention: true,
      water_intervention: true,
    })

    expect(result.interventions).toHaveLength(5)
    expect(result.projected_performance_score).toBeGreaterThan(baseInput.current_performance_score)
    expect(result.projected_resource_score).toBeLessThan(baseInput.current_resource_priority_score)
  })

  it('clamps projected scores to the 0-100 range', () => {
    const result = runSimulation(
      {
        ...baseInput,
        current_performance_score: 99,
        current_resource_priority_score: 1,
      },
      {
        additional_teachers: 20,
        additional_textbooks: 2000,
        attendance_intervention: true,
        electricity_intervention: true,
        water_intervention: true,
      }
    )

    expect(result.projected_performance_score).toBeLessThanOrEqual(100)
    expect(result.projected_resource_score).toBeGreaterThanOrEqual(0)
  })
})
