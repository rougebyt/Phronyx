import type { DataMode } from '@/types'

// ============================================================
// Education Platform - Data Mode Configuration
// This enforces the Demo / Operational mode invariant.
// ============================================================

export const DATA_MODE: DataMode =
  (process.env.NEXT_PUBLIC_DATA_MODE as DataMode) ?? 'demo'

export const IS_DEMO_MODE = DATA_MODE === 'demo'
export const IS_OPERATIONAL_MODE = DATA_MODE === 'operational'

// Human-readable label for UI display
export const DATA_MODE_LABEL: Record<DataMode, string> = {
  demo: 'Demo Mode - Synthetic Data',
  operational: 'Operational Mode - Live Data',
}

export const AI_ADVISORY_DISCLAIMER =
  'AI provides advisory insights only. Final decisions remain with authorized human reviewers.'

export function isValidDataMode(mode: string): mode is DataMode {
  return mode === 'demo' || mode === 'operational'
}
