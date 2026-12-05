export type ScoreTone = 'red' | 'amber' | 'emerald'

export interface ModelDescriptor {
  title: string
  shortLabel: string
  entityLabel: 'Student' | 'School' | 'Entity'
  higherIsBetter: boolean
  scoreUnitLabel: string
  scaleHint: string
  bands: {
    high: string
    medium: string
    low: string
  }
}

export const MODEL_DESCRIPTORS: Record<string, ModelDescriptor> = {
  dropout_indicator: {
    title: 'Dropout Risk Indicator',
    shortLabel: 'Dropout Risk',
    entityLabel: 'Student',
    higherIsBetter: false,
    scoreUnitLabel: 'Estimated dropout risk (0–100%)',
    scaleHint: 'Higher score = higher risk of student dropout (70+ high risk, <50 low risk).',
    bands: { high: 'High Risk', medium: 'Moderate Risk', low: 'Low Risk' },
  },
  school_performance: {
    title: 'School Performance Forecast',
    shortLabel: 'School Performance',
    entityLabel: 'School',
    higherIsBetter: true,
    scoreUnitLabel: 'Predicted pass rate / performance (0–100)',
    scaleHint: 'Higher score = stronger expected school performance (70+ strong, <50 needs support).',
    bands: { high: 'Strong Performance', medium: 'Moderate Performance', low: 'Needs Support' },
  },
  equity_gap_analyzer: {
    title: 'Equity Gap Indicator',
    shortLabel: 'Equity Gap',
    entityLabel: 'Student',
    higherIsBetter: false,
    scoreUnitLabel: 'Equity disadvantage likelihood (0–100%)',
    scaleHint: 'Not an academic score — higher means greater likelihood the student is underserved (distance, attendance, utilities, gender).',
    bands: { high: 'High Disadvantage', medium: 'Moderate Disadvantage', low: 'Low Disadvantage' },
  },
  teacher_demand_forecast: {
    title: 'Teacher Demand Forecast',
    shortLabel: 'Teacher Demand',
    entityLabel: 'School',
    higherIsBetter: false,
    scoreUnitLabel: 'Teacher shortage severity index (0–100)',
    scaleHint: 'Staffing shortage index (not % teachers present): 100 = severe teacher shortage, 0 = adequately staffed.',
    bands: { high: 'Severe Shortage', medium: 'Tight Staffing', low: 'Adequately Staffed' },
  },
  resource_allocation: {
    title: 'Resource Allocation Priority',
    shortLabel: 'Resource Allocation',
    entityLabel: 'School',
    higherIsBetter: false,
    scoreUnitLabel: 'Resource urgency index (0–100)',
    scaleHint: 'Resource urgency index (not % supplied): 100 = urgent textbook, staffing, or utility deficits, 0 = well resourced.',
    bands: { high: 'Urgent Need', medium: 'Moderate Need', low: 'Well Resourced' },
  },
}

const FALLBACK_DESCRIPTOR: ModelDescriptor = {
  title: 'AI Decision Support Insight',
  shortLabel: 'AI Insight',
  entityLabel: 'Entity',
  higherIsBetter: false,
  scoreUnitLabel: 'Advisory score (0–100)',
  scaleHint: 'Advisory 0–100 score generated for authorized human review.',
  bands: { high: 'High Priority', medium: 'Moderate', low: 'Low Priority' },
}

const TONE_STYLES: Record<
  ScoreTone,
  { textClass: string; bgClass: string; badgeClass: string; ringHex: string }
> = {
  red: {
    textClass: 'text-red-400',
    bgClass: 'bg-red-500/10 border-red-500/20',
    badgeClass: 'bg-red-500/10 border-red-500/20 text-red-400',
    ringHex: '#ef4444',
  },
  amber: {
    textClass: 'text-amber-400',
    bgClass: 'bg-amber-500/10 border-amber-500/20',
    badgeClass: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
    ringHex: '#f59e0b',
  },
  emerald: {
    textClass: 'text-emerald-400',
    bgClass: 'bg-emerald-500/10 border-emerald-500/20',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
    ringHex: '#22c55e',
  },
}

export function getModelDescriptor(modelName: string | null | undefined): ModelDescriptor {
  if (!modelName) return FALLBACK_DESCRIPTOR
  return MODEL_DESCRIPTORS[modelName] ?? FALLBACK_DESCRIPTOR
}

export function getScoreTone(score: number, higherIsBetter = false): ScoreTone {
  if (higherIsBetter) {
    if (score >= 70) return 'emerald'
    if (score >= 50) return 'amber'
    return 'red'
  }
  if (score >= 70) return 'red'
  if (score >= 50) return 'amber'
  return 'emerald'
}

export function getModelScoreMeta(
  modelName: string | null | undefined,
  score: number
) {
  const descriptor = getModelDescriptor(modelName)
  const tone = getScoreTone(score, descriptor.higherIsBetter)
  const bandLabel =
    score >= 70
      ? descriptor.bands.high
      : score >= 50
        ? descriptor.bands.medium
        : descriptor.bands.low

  return {
    ...descriptor,
    tone,
    bandLabel,
    ...TONE_STYLES[tone],
  }
}
