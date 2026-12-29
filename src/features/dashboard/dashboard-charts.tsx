'use client'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AttendanceTrendPoint, RiskBucketPoint } from './queries'

interface DashboardChartsProps {
  attendanceTrend: AttendanceTrendPoint[]
  riskDistribution: RiskBucketPoint[]
}

export function DashboardCharts({
  attendanceTrend,
  riskDistribution,
}: DashboardChartsProps) {
  const hasRiskData = riskDistribution.some((item) => item.count > 0)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Attendance trend */}
      <div className={`${riskDistribution.length > 0 ? 'lg:col-span-2' : 'lg:col-span-3'} rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4`}>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-white font-semibold text-sm">30-Day Attendance Trend</h3>
            <p className="text-slate-500 text-xs mt-0.5">Daily attendance rate across active schools</p>
          </div>
          <span className="text-[11px] text-slate-500">
            {attendanceTrend.length} recorded days
          </span>
        </div>

        {attendanceTrend.length === 0 ? (
          <div className="h-60 flex items-center justify-center text-slate-600 text-sm">
            No attendance events recorded in the last 30 days.
          </div>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={attendanceTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="attendanceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0d1117',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                  formatter={(value) => [`${value}%`, 'Attendance Rate']}
                />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fill="url(#attendanceFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Dropout risk distribution */}
      {riskDistribution.length > 0 && (
      <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
        <div>
          <h3 className="text-white font-semibold text-sm">Dropout Risk Bands</h3>
          <p className="text-slate-500 text-xs mt-0.5">Latest advisory student scores</p>
        </div>

        {!hasRiskData ? (
          <div className="h-60 flex items-center justify-center text-slate-600 text-sm text-center">
            Run inference to populate risk distribution.
          </div>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskDistribution} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="bucket"
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0d1117',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                  formatter={(value) => [Number(value).toLocaleString(), 'Students']}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                  {riskDistribution.map((entry) => (
                    <Cell key={entry.bucket} fill={entry.color} fillOpacity={0.85} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      )}
    </div>
  )
}
