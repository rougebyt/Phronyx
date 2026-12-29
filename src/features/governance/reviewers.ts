import type { createClient } from '@/lib/supabase/server'

export async function getDecisionReviewers(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ids: string[]
) {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return new Map<string, { full_name: string; role: string }>()
  const { data, error } = await supabase.rpc('get_decision_reviewers', { p_ids: unique })
  if (error) throw new Error(error.message)
  return new Map<string, { full_name: string; role: string }>((data ?? []).map((r) => [r.id, r]))
}
