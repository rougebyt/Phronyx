import { describe, expect, it } from 'vitest'
import {
  getRecommendationTier,
  getUrgencyScore,
  isBatchTriageAllowed,
} from './triage'

describe('governance triage and batch guardrails', () => {
  it('inverts school_performance urgency so low-performing schools rank urgent', () => {
    expect(getUrgencyScore('school_performance', 35)).toBe(65)
    expect(getUrgencyScore('school_performance', 90)).toBe(10)

    expect(getRecommendationTier('school_performance', 42)).toBe('urgent')
    expect(getRecommendationTier('school_performance', 62)).toBe('watch')
    expect(getRecommendationTier('school_performance', 88)).toBe('routine')
  })

  it('buckets risk, shortage, and equity models consistently', () => {
    expect(getRecommendationTier('dropout_indicator', 75)).toBe('urgent')
    expect(getRecommendationTier('dropout_indicator', 55)).toBe('watch')
    expect(getRecommendationTier('dropout_indicator', 30)).toBe('routine')

    expect(getRecommendationTier('teacher_demand_forecast', 70)).toBe('urgent')
    expect(getRecommendationTier('resource_allocation', 49.9)).toBe('routine')
  })

  it('blocks batch decisions on urgent rows while permitting watch/routine triage', () => {
    expect(isBatchTriageAllowed('dropout_indicator', 82, 'dismissed')).toBe(false)
    expect(isBatchTriageAllowed('school_performance', 40, 'approved')).toBe(false)
    expect(isBatchTriageAllowed('dropout_indicator', 55, 'dismissed')).toBe(true)
    expect(isBatchTriageAllowed('school_performance', 88, 'approved')).toBe(true)
    expect(isBatchTriageAllowed('equity_gap_analyzer', 25, 'dismissed')).toBe(true)
  })
})
