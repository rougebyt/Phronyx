import type { ShapDriver } from '@/features/ai-core/queries'

interface ShapChartProps {
  drivers: ShapDriver[]
  maxDrivers?: number
}

export function ShapChart({ drivers, maxDrivers = 5 }: ShapChartProps) {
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
        return (
          <div key={driver.feature} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 truncate max-w-[200px]">{driver.display_label}</span>
              <span className={`font-medium ml-2 ${isPositive ? 'text-red-400' : 'text-blue-400'}`}>
                {isPositive ? '+' : ''}{driver.value.toFixed(3)}
              </span>
            </div>
            <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${isPositive ? 'bg-red-500' : 'bg-blue-500'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      })}
      <p className="text-slate-700 text-[10px] pt-1">
        Red = increases risk · Blue = decreases risk
      </p>
    </div>
  )
}