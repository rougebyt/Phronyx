interface BadgeProps {
  label: string
  variant?: 'green' | 'red' | 'amber' | 'blue' | 'violet' | 'slate'
}

const variantStyles: Record<NonNullable<BadgeProps['variant']>, string> = {
  green:  'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  red:    'bg-red-500/10 text-red-400 border-red-500/20',
  amber:  'bg-amber-500/10 text-amber-400 border-amber-500/20',
  blue:   'bg-blue-500/10 text-blue-400 border-blue-500/20',
  violet: 'bg-violet-500/10 text-violet-400 border-violet-500/20',
  slate:  'bg-white/5 text-slate-400 border-white/10',
}

export function Badge({ label, variant = 'slate' }: BadgeProps) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-medium ${variantStyles[variant]}`}>
      {label}
    </span>
  )
}

// Shared status badge helpers
export function SchoolStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: BadgeProps['variant'] }> = {
    active:             { label: 'Active',            variant: 'green' },
    inactive:           { label: 'Inactive',          variant: 'red' },
    under_construction: { label: 'Under Construction',variant: 'amber' },
    merged:             { label: 'Merged',            variant: 'violet' },
    closed:             { label: 'Closed',            variant: 'slate' },
  }
  const cfg = map[status] ?? { label: status, variant: 'slate' as const }
  return <Badge label={cfg.label} variant={cfg.variant} />
}

export function SchoolTypeBadge({ type }: { type: string }) {
  const map: Record<string, { label: string; variant: BadgeProps['variant'] }> = {
    primary:      { label: 'Primary',      variant: 'blue' },
    secondary:    { label: 'Secondary',    variant: 'violet' },
    preparatory:  { label: 'Preparatory',  variant: 'amber' },
    tvet:         { label: 'TVET',         variant: 'green' },
    special_needs:{ label: 'Special Needs',variant: 'slate' },
    informal:     { label: 'Informal',     variant: 'slate' },
  }
  const cfg = map[type] ?? { label: type, variant: 'slate' as const }
  return <Badge label={cfg.label} variant={cfg.variant} />
}

export function QualityBadge({ score }: { score: number | null }) {
  if (!score) return <Badge label="No data" variant="slate" />
  if (score >= 0.75) return <Badge label={`${Math.round(score * 100)}%`} variant="green" />
  if (score >= 0.5)  return <Badge label={`${Math.round(score * 100)}%`} variant="amber" />
  return <Badge label={`${Math.round(score * 100)}%`} variant="red" />
}