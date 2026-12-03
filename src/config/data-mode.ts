import type { DataMode } from '@/types'

// ============================================================
// Education Platform — Data Mode Configuration
// This enforces the Demo / Operational mode invariant.
// ============================================================

export const DATA_MODE: DataMode =
  (process.env.NEXT_PUBLIC_DATA_MODE as DataMode) ?? 'demo'

export const IS_DEMO_MODE = DATA_MODE === 'demo'
export const IS_OPERATIONAL_MODE = DATA_MODE === 'operational'

// Applied to every Supabase query that touches operational tables
// Usage: .eq('data_mode', DATA_MODE_FILTER)
export const DATA_MODE_FILTER = DATA_MODE

// Human-readable label for UI display
export const DATA_MODE_LABEL: Record<DataMode, string> = {
  demo: 'Demo Mode — Synthetic Data',
  operational: 'Operational Mode — Live Data',
}

export const AI_ADVISORY_DISCLAIMER =
  'AI provides advisory insights only. Final decisions remain with authorized human reviewers.'

// Validate mode consistency — call on app startup
export function assertDataModeConsistency(): void {
  if (!['demo', 'operational'].includes(DATA_MODE)) {
    throw new Error(
      `Invalid NEXT_PUBLIC_DATA_MODE: "${DATA_MODE}". Must be "demo" or "operational".`
    )
  }
  if (IS_OPERATIONAL_MODE) {
    console.warn(
      'OPERATIONAL MODE ACTIVE — Queries consume live data and synthetic datasets are locked.'
    )
  }
}