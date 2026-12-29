import Link from 'next/link'
import { getCallerAuthSession } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { IS_DEMO_MODE } from '@/config/data-mode'
import { getDashboardOverviewData } from '@/features/dashboard/queries'
import { DashboardCharts } from '@/features/dashboard/dashboard-charts'

export default async function DashboardPage() {
  const session = await getCallerAuthSession()
  const capabilities = session?.capabilities ?? []
  const overview = await getDashboardOverviewData(capabilities)
  const canSeeSchools = hasCapability(capabilities, 'schools:view')
  const canSeeTeachers = hasCapability(capabilities, 'teachers:view')
  const canSeeStudents = hasCapability(capabilities, 'students:view')
  const canSeeGovernance = hasCapability(capabilities, 'governance:view')
  const canSeeAiOrGov =
    hasCapability(capabilities, 'ai:view') || canSeeGovernance

  const {
    stats,
    attendanceTrend,
    riskDistribution,
    facilities,
    schoolSnapshots,
    recentDecisions,
  } = overview

  const statCards = [
    ...(canSeeSchools
      ? [{
          label: 'Active Schools',
          value: stats.schools.toLocaleString(),
          icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-5 h-5">
              <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4"/>
            </svg>
          ),
          color: 'blue',
          sub: stats.avgDataQuality !== null ? `Avg data quality ${stats.avgDataQuality}%` : 'Operational schools',
        }]
      : []),
    ...(canSeeTeachers
      ? [{
          label: 'Active Teachers',
          value: stats.teachers.toLocaleString(),
          icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-5 h-5">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>
            </svg>
          ),
          color: 'violet',
          sub: 'Currently employed',
        }]
      : []),
    ...(canSeeStudents
      ? [{
          label: 'Enrolled Students',
          value: stats.students.toLocaleString(),
          icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-5 h-5">
              <path d="M22 10v6M2 10l10-5 10 5-10 5-10-5z"/>
              <path d="M6 12v5c0 2 2 3 6 3s6-1 6-3v-5"/>
            </svg>
          ),
          color: 'emerald',
          sub: stats.avgAttendance !== null ? `30d avg attendance ${stats.avgAttendance}%` : 'Active enrollment',
        }]
      : []),
    ...(canSeeAiOrGov
      ? [{
          label: 'Pending AI Reviews',
          value: stats.pendingRecommendations.toLocaleString(),
          icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-5 h-5">
              <path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3z"/>
            </svg>
          ),
          color: 'amber',
          sub: 'Watch and urgent items awaiting review',
        }]
      : []),
  ]

  const colorMap: Record<string, { bg: string; border: string; text: string; icon: string }> = {
    blue:    { bg: 'bg-blue-500/10',    border: 'border-blue-500/20',    text: 'text-blue-400',    icon: 'text-blue-400' },
    violet:  { bg: 'bg-violet-500/10',  border: 'border-violet-500/20',  text: 'text-violet-400',  icon: 'text-violet-400' },
    emerald: { bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400', icon: 'text-emerald-400' },
    amber:   { bg: 'bg-amber-500/10',   border: 'border-amber-500/20',   text: 'text-amber-400',   icon: 'text-amber-400' },
  }

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Overview
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Education Data and Decision Support · {new Date().toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
        {IS_DEMO_MODE && (
          <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2.5">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-amber-400 shrink-0">
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <div>
              <p className="text-amber-400 text-xs font-semibold">Demo Mode</p>
              <p className="text-amber-400/60 text-[10px]">Synthetic data only</p>
            </div>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const c = colorMap[card.color] ?? colorMap['blue']!
          return (
            <div key={card.label} className={`rounded-2xl border ${c.border} bg-[#0d1117] p-5 space-y-4`}>
              <div className={`w-10 h-10 rounded-xl ${c.bg} border ${c.border} flex items-center justify-center ${c.icon}`}>
                {card.icon}
              </div>
              <div>
                <p className="text-3xl font-bold text-white tabular-nums">{card.value}</p>
                <p className="text-slate-300 text-sm font-medium mt-0.5">{card.label}</p>
                <p className="text-slate-600 text-xs mt-1">{card.sub}</p>
              </div>
            </div>
          )
        })}
      </div>

      {/* Charts */}
      <DashboardCharts attendanceTrend={attendanceTrend} riskDistribution={riskDistribution} />

      {/* Bottom grid: Staffing Watchlist + Infrastructure & Governance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {canSeeSchools && (
        <div className="lg:col-span-2 rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-white font-semibold text-sm">Highest Student-to-Teacher Ratios</h3>
              <p className="text-slate-500 text-xs mt-0.5">Schools with the highest staffing pressure</p>
            </div>
            {canSeeSchools && (
            <Link href="/schools" className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
              View all schools →
            </Link>
            )}
          </div>
          {schoolSnapshots.length === 0 ? (
            <p className="text-slate-600 text-sm">No school aggregate metrics available.</p>
          ) : (
            <div className="divide-y divide-white/5">
              {schoolSnapshots.map((row) => (
                <Link
                  key={row.school_id}
                  href={`/schools/${row.school_id}`}
                  className="py-3 flex items-center justify-between gap-4 hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-slate-200 text-sm font-medium truncate">{row.school_name}</p>
                    <p className="text-slate-500 text-xs">
                      {row.total_enrolled} students · {row.total_teachers} teachers
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 text-xs">
                    {row.attendance_rate != null && (
                      <span className="text-slate-400 tabular-nums">
                        {Math.round(row.attendance_rate * 100)}% att.
                      </span>
                    )}
                    <span className={`font-semibold tabular-nums px-2.5 py-1 rounded-lg border ${
                      (row.student_teacher_ratio ?? 0) >= 35
                        ? 'bg-red-500/10 border-red-500/20 text-red-400'
                        : (row.student_teacher_ratio ?? 0) >= 25
                        ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                        : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                    }`}>
                      {row.student_teacher_ratio != null ? `${row.student_teacher_ratio.toFixed(1)}:1` : 'N/A'}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
        )}

        <div className="space-y-4">
          {canSeeSchools && (
          <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
            <h3 className="text-white font-semibold text-sm">Infrastructure Coverage</h3>
            <div className="space-y-3">
              {facilities.map((f) => (
                <div key={f.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">{f.label}</span>
                    <span className="text-slate-200 tabular-nums">
                      {f.available}/{f.total} ({f.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        f.pct >= 80 ? 'bg-emerald-500' : f.pct >= 50 ? 'bg-amber-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${f.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
          )}

          {canSeeGovernance && (
          <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-white font-semibold text-sm">Recent Governance</h3>
              <Link href="/governance" className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
                Queue →
              </Link>
            </div>
            {recentDecisions.length === 0 ? (
              <p className="text-slate-600 text-xs">No decisions logged yet. Review insights in AI Insights or Governance.</p>
            ) : (
              <div className="space-y-2.5">
                {recentDecisions.map((d) => (
                  <div key={d.id} className="flex items-center justify-between text-xs border-b border-white/5 last:border-0 pb-2 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-slate-300 capitalize truncate">{d.decision}</p>
                      <p className="text-slate-600 text-[11px] truncate">{d.decider_name}</p>
                    </div>
                    <span className="text-slate-500 shrink-0">
                      {new Date(d.decided_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}
        </div>
      </div>
    </div>
  )
}
