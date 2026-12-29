import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'

/** Reference date for rolling windows. Demo snapshots use their latest attendance day. */
export const getAnchorDate = cache(async (): Promise<string> => {
  const today = new Date().toISOString().split('T')[0]!
  if (DATA_MODE !== 'demo') return today
  const supabase = await createClient()
  const { data } = await supabase
    .from('feature_anchor_dates')
    .select('anchor_date')
    .eq('data_mode', DATA_MODE)
    .maybeSingle()
  return data?.anchor_date ?? today
})

export async function getDaysBeforeAnchor(days: number): Promise<string> {
  const anchor = new Date(`${await getAnchorDate()}T00:00:00Z`)
  anchor.setUTCDate(anchor.getUTCDate() - days)
  return anchor.toISOString().split('T')[0]!
}
