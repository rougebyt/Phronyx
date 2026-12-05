import type { ShapDriver } from '@/features/ai-core/queries'

interface ShapChartProps {
  drivers: ShapDriver[]
  maxDrivers?: number
  higherIsBetter?: boolean
}

export function ShapChart({ drivers, maxDrivers = 5, higherIsBetter = false }: ShapChartProps) {
  const top = drivers.slice(0, maxDrivers)
  const maxAbs = Math.max(...top.map((d) => Math.abs(d.value)), 0.001)

  return (
    <div className="space-y-2">
      <p className="text-slate-500 text-xs font-medium uppercase tracking-wider mb-3">
        Top Decision Factors
      </p>
      {top.map((driver) => {
        const pct = Math.abs(driver.value) / maxAbs * 100
        const isPositive = driver.impact === 'positive'
        const textTone = higherIsBetter
          ? (isPositive ? 'text-emerald-400' : 'text-red-400')
          : (isPositive ? 'text-red-400' : 'text-blue-400')
        const barTone = higherIsBetter
          ? (isPositive ? 'bg-emerald-500' : 'bg-red-500')
          : (isPositive ? 'bg-red-500' : 'bg-blue-500')
        return (
          <div key={driver.feature} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 truncate max-w-[200px]">{driver.display_label}</span>
              <span className={`font-medium ml-2 ${textTone}`}>
                {isPositive ? '+' : ''}{driver.value.toFixed(3)}
              </span>
            </div>
            <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${barTone}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      })}
      <p className="text-slate-700 text-[10px] pt-1">
        {higherIsBetter
          ? 'Green = improves forecast · Red = lowers forecast'
          : 'Red = increases risk/need · Blue = decreases risk/need'}
      </p>
    </div>
  )
}