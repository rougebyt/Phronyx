import type { DataMode } from '@/types'

// ============================================================
// OEB Platform — Data Mode Configuration
// This is the application-level enforcement of the
// Demo / Operational mode invariant from the Data Strategy Plan
// ============================================================

export const DATA_MODE: DataMode =
  (process.env.NEXT_PUBLIC_DATA_MODE as DataMode) ?? 'demo'

export const IS_DEMO_MODE = DATA_MODE === 'demo'
export const IS_OPERATIONAL_MODE = DATA_MODE === 'operational'

// Applied to every Supabase query that touches operational tables
// Usage: .eq('data_mode', DATA_MODE_FILTER)
export const DATA_MODE_FILTER = DATA_MODE

// Human-readable label for UI display
export const DATA_MODE_LABEL: Record<DataMode, { en: string; om: string }> = {
  demo: {
    en: 'Demo Mode — Synthetic Data',
    om: 'Haala Agarsiisuuf — Ragaa Uumamaa',
  },
  operational: {
    en: 'Operational Mode — Live OEB Data',
    om: 'Haala Hojii — Ragaa OEB Jirtu',
  },
}

// Disclaimer shown on all AI insight surfaces per plan section 7
export const AI_ADVISORY_DISCLAIMER = {
  en: 'AI provides advisory insights only. Final decisions remain with authorized human officials.',
  om: 'AI gorsa qofa kenna. Murteen xumuraa namoota aangoo qaban harka jira.',
}

// Validate mode consistency — call on app startup
export function assertDataModeConsistency(): void {
  if (!['demo', 'operational'].includes(DATA_MODE)) {
    throw new Error(
      `Invalid NEXT_PUBLIC_DATA_MODE: "${DATA_MODE}". Must be "demo" or "operational".`
    )
  }
  if (IS_OPERATIONAL_MODE) {
    console.warn(
      '[OEB] OPERATIONAL MODE ACTIVE — All queries consuming live OEB data. ' +
        'Synthetic datasets are locked.'
    )
  }
}