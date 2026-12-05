import { describe, expect, it } from 'vitest'
import { getModelScoreMeta, getScoreTone } from './model-meta'

describe('AI model score polarity and semantics', () => {
  it('marks high school_performance scores emerald and low scores red', () => {
    const strong = getModelScoreMeta('school_performance', 84)
    expect(strong.higherIsBetter).toBe(true)
    expect(strong.tone).toBe('emerald')
    expect(strong.bandLabel).toBe('Strong Performance')

    const watch = getModelScoreMeta('school_performance', 62)
    expect(watch.tone).toBe('amber')

    const weak = getModelScoreMeta('school_performance', 38)
    expect(weak.tone).toBe('red')
    expect(weak.bandLabel).toBe('Needs Support')
  })

  it('marks high risk/shortage/need scores red and low scores emerald', () => {
    expect(getScoreTone(82, false)).toBe('red')
    expect(getScoreTone(58, false)).toBe('amber')
    expect(getScoreTone(32, false)).toBe('emerald')

    expect(getModelScoreMeta('teacher_demand_forecast', 78).bandLabel).toBe('Severe Shortage')
    expect(getModelScoreMeta('resource_allocation', 78).bandLabel).toBe('Urgent Need')
    expect(getModelScoreMeta('equity_gap_analyzer', 90).bandLabel).toBe('High Disadvantage')
  })
})
