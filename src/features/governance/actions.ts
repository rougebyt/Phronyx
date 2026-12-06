'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireAuthorizedCapability } from '@/lib/auth/permissions'
import { DATA_MODE } from '@/config/data-mode'
import { isBatchTriageAllowed } from './triage'

const BatchDecisionSchema = z.object({
  recommendation_ids: z
    .array(z.string().uuid())
    .min(1, 'Select at least one recommendation')
    .max(50, 'Maximum 50 recommendations per batch'),
  decision: z.enum(['approved', 'dismissed']),
  justification: z
    .string()
    .trim()
    .min(10, 'Batch justification must be at least 10 characters'),
})

export type BatchDecisionState = {
  error: string | null
  success: boolean
  processedCount: number
}

export async function submitBatchDecisionAction(
  _prev: BatchDecisionState,
  formData: FormData
): Promise<BatchDecisionState> {
  const rawIds = formData.get('recommendation_ids')
  let parsedIds: string[] = []
  if (typeof rawIds === 'string' && rawIds.trim()) {
    try {
      const json = JSON.parse(rawIds)
      if (Array.isArray(json)) parsedIds = json.map(String)
    } catch {
      parsedIds = rawIds
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    }
  }

  const parsed = BatchDecisionSchema.safeParse({
    recommendation_ids: Array.from(new Set(parsedIds)),
    decision: formData.get('decision'),
    justification: formData.get('justification'),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Invalid batch input',
      success: false,
      processedCount: 0,
    }
  }

  const auth = await requireAuthorizedCapability('governance:decide')
  if (auth.error !== null) {
    return { error: auth.error, success: false, processedCount: 0 }
  }
  const supabase = auth.supabase
  const user = { id: auth.userId }

  const { data: rows, error: fetchError } = await supabase
    .from('ai_recommendations')
    .select('id, status, score, model_registry(model_name)')
    .in('id', parsed.data.recommendation_ids)
    .eq('data_mode', DATA_MODE)

  if (fetchError) {
    return {
      error: `Failed to verify recommendations: ${fetchError.message}`,
      success: false,
      processedCount: 0,
    }
  }

  const fetched = rows ?? []
  if (fetched.length === 0) {
    return {
      error: 'No matching recommendations found in your scope',
      success: false,
      processedCount: 0,
    }
  }

  const pendingRows = fetched.filter((r) => r.status === 'pending_review')
  if (pendingRows.length !== parsed.data.recommendation_ids.length) {
    return {
      error: 'Some selected items are already resolved or outside your scope',
      success: false,
      processedCount: 0,
    }
  }

  const blocked = pendingRows.find((r) => {
    const mr = r.model_registry as { model_name?: string } | { model_name?: string }[] | null
    const modelName = Array.isArray(mr) ? mr[0]?.model_name : mr?.model_name
    return !isBatchTriageAllowed(modelName, r.score, parsed.data.decision)
  })

  if (blocked) {
    return {
      error:
        'Urgent items (70+ risk/shortage/equity or <50 school performance) require individual review with SHAP inspection.',
      success: false,
      processedCount: 0,
    }
  }

  const logRows = pendingRows.map((r) => ({
    recommendation_id: r.id,
    decided_by: user.id,
    decision: parsed.data.decision,
    justification: `[Batch triage: ${pendingRows.length} items] ${parsed.data.justification}`,
    override_reason: null,
  }))

  const { error: logError } = await supabase
    .from('ai_decision_logs')
    .insert(logRows)

  if (logError) {
    return {
      error: `Failed to log batch decisions: ${logError.message}`,
      success: false,
      processedCount: 0,
    }
  }

  const { error: updateError } = await supabase
    .from('ai_recommendations')
    .update({ status: parsed.data.decision })
    .in(
      'id',
      pendingRows.map((r) => r.id)
    )

  if (updateError) {
    return {
      error: `Failed to update recommendation statuses: ${updateError.message}`,
      success: false,
      processedCount: 0,
    }
  }

  revalidatePath('/ai')
  revalidatePath('/governance')
  revalidatePath('/dashboard')

  return {
    error: null,
    success: true,
    processedCount: pendingRows.length,
  }
}
