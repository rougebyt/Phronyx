import { getScoreTone } from './model-meta'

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