import { getModelDescriptor } from '@/features/ai-core/model-meta'

export type TriageTier = 'urgent' | 'watch' | 'routine'
export type GovernanceSort = 'urgency' | 'score_desc' | 'score_asc' | 'newest'
export type BatchDecisionChoice = 'approved' | 'dismissed'

/**
 * Normalize recommendation score onto a 0-100 urgency scale where 100 always means most urgent.
 */
export function getUrgencyScore(
  modelName: string | null | undefined,
  score: number
): number {
  const { higherIsBetter } = getModelDescriptor(modelName)
  const clamped = Math.max(0, Math.min(100, score))
  return higherIsBetter ? 100 - clamped : clamped
}

/**
 * Bucket a recommendation into Urgent / Watch / Routine while respecting model polarity.
 */
export function getRecommendationTier(
  modelName: string | null | undefined,
  score: number
): TriageTier {
  const urgency = getUrgencyScore(modelName, score)
  if (urgency > 50 && getModelDescriptor(modelName).higherIsBetter) {
    return 'urgent'
  }
  if (!getModelDescriptor(modelName).higherIsBetter && score >= 70) {
    return 'urgent'
  }
  if (score >= 50 && score < 70) {
    return 'watch'
  }
  return 'routine'
}

/**
 * Guardrail: urgent high-risk or critical-shortage items require individual human review.
 * Batch Acknowledge or No Action Needed is permitted only on Watch and Routine rows.
 */
export function isBatchTriageAllowed(
  modelName: string | null | undefined,
  score: number,
  decision: BatchDecisionChoice
): boolean {
  if (decision !== 'approved' && decision !== 'dismissed') {
    return false
  }
  return getRecommendationTier(modelName, score) !== 'urgent'
}
