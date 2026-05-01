import { createClient } from '@/lib/supabase/server'
import { DATA_MODE, IS_DEMO_MODE } from '@/config/data-mode'

async function getDashboardStats() {
  const supabase = await createClient()

  const [schools, teachers, students, pending] = await Promise.all([
    supabase
      .from('schools')
      .select('id', { count: 'exact', head: true })
      .eq('data_mode', DATA_MODE)
      .eq('operational_status', 'active'),
    supabase
      .from('teachers')
      .select('id', { count: 'exact', head: true })
      .eq('data_mode', DATA_MODE)
      .eq('is_active', true),
    supabase
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('data_mode', DATA_MODE)
      .eq('enrollment_status', 'enrolled'),
    supabase
      .from('ai_recommendations')
      .select('id', { count: 'exact', head: true })
      .eq('data_mode', DATA_MODE)
      .eq('status', 'pending_review'),
  ])

  return {
    schools: schools.count ?? 0,
    teachers: teachers.count ?? 0,
    students: students.count ?? 0,
    pendingRecommendations: pending.count ?? 0,
  }
}

export default async function DashboardPage() {
  const stats = await getDashboardStats()

  const statCards = [
    {
      label: 'Active Schools',
      value: stats.schools.toLocaleString(),
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-5 h-5">
          <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4"/>
        </svg>
      ),
      color: 'blue',
      sub: 'Operational schools',
    },
    {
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
    },
    {
      label: 'Enrolled Students',
      value: stats.students.toLocaleString(),
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-5 h-5">
          <path d="M22 10v6M2 10l10-5 10 5-10 5-10-5z"/>
          <path d="M6 12v5c0 2 2 3 6 3s6-1 6-3v-5"/>
        </svg>
      ),
      color: 'emerald',
      sub: 'Active enrollment',
    },
    {
      label: 'Pending AI Reviews',
      value: stats.pendingRecommendations.toLocaleString(),
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-5 h-5">
          <path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3z"/>
        </svg>
      ),
      color: 'amber',
      sub: 'Awaiting human decision',
    },
  ]

  const colorMap: Record<string, { bg: string; border: string; text: string; icon: string }> = {
    blue:    { bg: 'bg-blue-500/10',    border: 'border-blue-500/20',    text: 'text-blue-400',    icon: 'text-blue-400' },
    violet:  { bg: 'bg-violet-500/10',  border: 'border-violet-500/20',  text: 'text-violet-400',  icon: 'text-violet-400' },
    emerald: { bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400', icon: 'text-emerald-400' },
    amber:   { bg: 'bg-amber-500/10',   border: 'border-amber-500/20',   text: 'text-amber-400',   icon: 'text-amber-400' },
  }

  return (
    <div className="space-y-8 max-w-7xl">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Overview
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Oromia Regional State Education Bureau · {new Date().toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Data Pipeline Status</h3>
          <div className="space-y-3">
            {[
              { label: 'Core entity contracts', status: 'healthy' },
              { label: 'Event stream ingestion', status: 'healthy' },
              { label: 'Feature view refresh', status: 'pending' },
              { label: 'AI model inference', status: 'inactive' },
              { label: 'Drift monitoring', status: 'inactive' },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between py-1">
                <span className="text-slate-400 text-sm">{item.label}</span>
                <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${
                  item.status === 'healthy' ? 'bg-emerald-500/10 text-emerald-400' :
                  item.status === 'pending' ? 'bg-amber-500/10 text-amber-400' :
                  'bg-white/5 text-slate-500'
                }`}>
                  <div className={`w-1 h-1 rounded-full ${
                    item.status === 'healthy' ? 'bg-emerald-400' :
                    item.status === 'pending' ? 'bg-amber-400' : 'bg-slate-600'
                  }`} />
                  {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Platform Phases</h3>
          <div className="space-y-3">
            {[
              { label: 'Phase 0 — Foundation & Data Architecture', done: true },
              { label: 'Phase 1 — Auth & Hierarchy', done: true },
              { label: 'Phase 2 — Core Operational Modules', done: false, active: true },
              { label: 'Phase 3 — Realtime & Offline Collection', done: false },
              { label: 'Phase 4 — AI Intelligence Core', done: false },
              { label: 'Phase 4.5 — Governance & Simulation', done: false },
            ].map((phase) => (
              <div key={phase.label} className="flex items-center gap-3">
                <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                  phase.done ? 'bg-emerald-500/20 border-emerald-500/40' :
                  phase.active ? 'bg-blue-500/20 border-blue-500/40' :
                  'bg-white/5 border-white/10'
                }`}>
                  {phase.done && (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="w-2.5 h-2.5 text-emerald-400">
                      <path d="M20 6L9 17l-5-5"/>
                    </svg>
                  )}
                  {phase.active && !phase.done && (
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                  )}
                </div>
                <span className={`text-xs ${
                  phase.done ? 'text-slate-500 line-through' :
                  phase.active ? 'text-blue-300 font-medium' :
                  'text-slate-600'
                }`}>
                  {phase.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}