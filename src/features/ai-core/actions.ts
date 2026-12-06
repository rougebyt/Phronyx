'use server'

import { requireAuthorizedCapability } from '@/lib/auth/permissions'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

const DecisionSchema = z.object({
  recommendation_id: z.string().uuid(),
  decision:          z.enum(['approved', 'overridden', 'dismissed']),
  justification:     z.string().min(10, 'Justification must be at least 10 characters'),
  override_reason:   z.string().optional(),
})

export type DecisionState = {
  error: string | null
  success: boolean
}

export async function submitDecisionAction(
  _prev: DecisionState,
  formData: FormData
): Promise<DecisionState> {
  const parsed = DecisionSchema.safeParse({
    recommendation_id: formData.get('recommendation_id'),
    decision:          formData.get('decision'),
    justification:     formData.get('justification'),
    override_reason:   formData.get('override_reason') ?? undefined,
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Invalid input',
      success: false,
    }
  }

  const { recommendation_id, decision, justification, override_reason } = parsed.data

  if (decision === 'overridden' && !override_reason) {
    return { error: 'Override reason is required when overriding a recommendation', success: false }
  }

  const auth = await requireAuthorizedCapability('governance:decide')
  if (auth.error !== null) return { error: auth.error, success: false }
  const supabase = auth.supabase
  const user = { id: auth.userId }

  // Check recommendation exists and is pending
  const { data: reco } = await supabase
    .from('ai_recommendations')
    .select('id, status')
    .eq('id', recommendation_id)
    .single()

  if (!reco) return { error: 'Recommendation not found', success: false }
  if (reco.status !== 'pending_review') {
    return { error: 'This recommendation has already been resolved', success: false }
  }

  // Write immutable decision log
  const { error: logError } = await supabase
    .from('ai_decision_logs')
    .insert({
      recommendation_id,
      decided_by:     user.id,
      decision,
      justification,
      override_reason: override_reason ?? null,
    })

  if (logError) return { error: `Failed to log decision: ${logError.message}`, success: false }

  // Update recommendation status
  const { error: updateError } = await supabase
    .from('ai_recommendations')
    .update({ status: decision })
    .eq('id', recommendation_id)

  if (updateError) return { error: `Failed to update status: ${updateError.message}`, success: false }

  revalidatePath('/ai')
  revalidatePath(`/ai/${recommendation_id}`)
  revalidatePath('/governance')
  revalidatePath('/dashboard')

  return { error: null, success: true }
}