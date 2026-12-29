'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCapabilities } from '@/components/auth/capabilities-context'
import { getVisibleNavItems, ROLE_LABELS } from '@/config/navigation'
import { IS_DEMO_MODE } from '@/config/data-mode'
import { signOutAction } from '@/features/auth/actions'

const NAV_LABELS: Record<string, string> = {
  dashboard:  'Dashboard',
  schools:    'Schools',
  teachers:   'Teachers',
  students:   'Students',
  attendance: 'Attendance',
  inventory:  'Inventory',
  documents:  'Documents',
  analytics:  'Analytics',
  aiInsights: 'AI Insights',
  simulation: 'Policy Simulation',
  governance: 'Governance',
  monitoring: 'AI Monitoring',
  access:     'Users & Access',
  settings:   'Settings',
}

const icons: Record<string, React.ReactNode> = {
  grid:            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
  building:        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4"/></svg>,
  users:           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>,
  'graduation-cap':<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M22 10v6M2 10l10-5 10 5-10 5-10-5z"/><path d="M6 12v5c0 2 2 3 6 3s6-1 6-3v-5"/></svg>,
  'calendar-check':<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>,
  package:         <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>,
  folder:          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>,
  'bar-chart':     <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>,
  sparkles:        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3zM5 17l.75 2.25L8 20l-2.25.75L5 23l-.75-2.25L2 20l2.25-.75L5 17zM19 3l.75 2.25L22 6l-2.25.75L19 9l-.75-2.25L16 6l2.25-.75L19 3z"/></svg>,
  beaker:          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M9 3h6M9 3v8l-4.5 9a1 1 0 00.9 1.5h13.2a1 1 0 00.9-1.5L15 11V3"/><path d="M9 14h6"/></svg>,
  'shield-check':  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>,
  activity:        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>,
  settings:        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93l-1.41 1.41M4.93 4.93l1.41 1.41M19.07 19.07l-1.41-1.41M4.93 19.07l1.41-1.41M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>,
  'user-shield':   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8l3 1v3c0 2.2-1.3 4.1-3 5-1.7-.9-3-2.8-3-5V9l3-1z"/></svg>,
  logout:          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></svg>,
}

export function Sidebar({
  mobileOpen = false,
  onClose,
}: {
  mobileOpen?: boolean
  onClose?: () => void
}) {
  const pathname = usePathname()
  const { role, fullName, capabilities } = useCapabilities()
  const navItems = getVisibleNavItems(role, capabilities)

  function isActive(href: string): boolean {
    if (href === '/dashboard') return pathname === '/' || pathname === '/dashboard'
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 shrink-0 flex flex-col bg-[#0d1117] border-r border-white/5 h-screen transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-5 border-b border-white/5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" className="w-4 h-4">
                <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
              </svg>
            </div>
            <div className="min-w-0">
              <p className="text-white text-sm font-semibold leading-none truncate">Phronyx</p>
              <p className="text-slate-500 text-[10px] mt-0.5 leading-none truncate">Data and decision support</p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden text-slate-400 hover:text-white p-1"
              aria-label="Close navigation menu"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
            </button>
          )}
        </div>

        <div className="px-4 py-3 border-b border-white/5">
          <div className={`flex items-center gap-2 rounded-lg px-3 py-2 ${IS_DEMO_MODE ? 'bg-amber-500/10 border border-amber-500/20' : 'bg-green-500/10 border border-green-500/20'}`}>
            <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${IS_DEMO_MODE ? 'bg-amber-400 animate-pulse' : 'bg-green-400'}`} />
            <span className={`text-[10px] font-medium tracking-wider uppercase ${IS_DEMO_MODE ? 'text-amber-400' : 'text-green-400'}`}>
              {IS_DEMO_MODE ? 'Demo Mode' : 'Operational'}
            </span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {navItems.map((item) => {
            const active = isActive(item.href)
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 group ${
                  active
                    ? 'bg-blue-600/15 text-blue-400 border border-blue-500/20'
                    : 'text-slate-500 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                <span className={active ? 'text-blue-400' : 'text-slate-500 group-hover:text-slate-300'}>
                  {icons[item.icon]}
                </span>
                <span className="font-medium">{NAV_LABELS[item.key] ?? item.key}</span>
                {active && <div className="ml-auto w-1 h-1 rounded-full bg-blue-400" />}
              </Link>
            )
          })}
        </nav>

        <div className="border-t border-white/5 p-4">
          {role ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 px-1">
                <div className="w-8 h-8 rounded-full bg-blue-600/20 border border-blue-500/30 flex items-center justify-center shrink-0">
                  <span className="text-blue-400 text-xs font-semibold">
                    {fullName?.charAt(0)?.toUpperCase() ?? '?'}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-white text-xs font-medium truncate">{fullName}</p>
                  <p className="text-slate-500 text-[10px] truncate">{ROLE_LABELS[role]}</p>
                </div>
              </div>
              <form
                action={signOutAction}
                onSubmit={() => {
                  if ('caches' in window) {
                    caches.keys().then((keys) => keys.forEach((key) => caches.delete(key))).catch(() => {})
                  }
                }}
              >
                <button type="submit" className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/5 transition-all duration-150 text-sm">
                  {icons.logout}
                  <span>Sign out</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="h-12 rounded-lg bg-white/5 animate-pulse" />
          )}
        </div>
      </aside>
    </>
  )
}
