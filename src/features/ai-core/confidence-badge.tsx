import { getScoreTone } from './model-meta'

interface ConfidenceBadgeProps {
  confidence: number
  note?: string | null
  score: number
  band_low?: number | null
  band_high?: number | null
}

export function ConfidenceBadge({ confidence, note, score, band_low, band_high }: ConfidenceBadgeProps) {
  const level =
    confidence >= 0.75 ? 'high' :
    confidence >= 0.50 ? 'medium' :
    confidence >= 0.30 ? 'low' : 'insufficient'

  const config = {
    high:         { label: 'High Data Completeness', color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
    medium:       { label: 'Medium Data Completeness', color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
    low:          { label: 'Low Data Completeness', color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20' },
    insufficient: { label: 'Insufficient Data',       color: 'text-slate-500',   bg: 'bg-white/5',        border: 'border-white/10'       },
  }[level]

  return (
    <div className={`rounded-xl border ${config.border} ${config.bg} p-3 space-y-2`}>
      <div className="flex items-center justify-between">
        <span className={`text-xs font-medium ${config.color}`}>{config.label}</span>
        <span className={`text-xs tabular-nums ${config.color}`}>{Math.round(confidence * 100)}% complete</span>
      </div>

      {/* Score with band */}
      <div className="flex items-baseline gap-1">
        <span className="text-white text-2xl font-bold tabular-nums">{score.toFixed(0)}</span>
        <span className="text-slate-500 text-xs">/100</span>
        {band_low != null && band_high != null && (
          <span className="text-slate-600 text-xs ml-1">
            [{band_low.toFixed(0)}-{band_high.toFixed(0)}]
          </span>
        )}
      </div>

      {/* Data sufficiency note */}
      {note && (
        <p className="text-slate-500 text-[10px] leading-relaxed">{note}</p>
      )}
    </div>
  )
}

export function ScoreRing({
  score,
  size = 'md',
  higherIsBetter = false,
}: {
  score: number
  size?: 'sm' | 'md' | 'lg'
  higherIsBetter?: boolean
}) {
  const radius = size === 'sm' ? 20 : size === 'lg' ? 40 : 28
  const stroke = size === 'sm' ? 3 : 4
  const circ   = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, score))
  const offset = circ - (clamped / 100) * circ
  const dim    = (radius + stroke) * 2

  const tone = getScoreTone(score, higherIsBetter)
  const color = tone === 'red' ? '#ef4444' : tone === 'amber' ? '#f59e0b' : '#22c55e'

  return (
    <svg width={dim} height={dim} viewBox={`0 0 ${dim} ${dim}`} className="-rotate-90">
      <circle cx={dim/2} cy={dim/2} r={radius} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={stroke} />
      <circle
        cx={dim/2} cy={dim/2} r={radius}
        fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={circ} strokeDashoffset={offset}
        strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 0.5s ease' }}
      />
    </svg>
  )
}