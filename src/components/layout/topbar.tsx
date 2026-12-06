'use client'

import { usePathname } from 'next/navigation'
import { AI_ADVISORY_DISCLAIMER } from '@/config/data-mode'
import { useCapabilities } from '@/components/auth/capabilities-context'
import { ROLE_LABELS } from '@/config/navigation'
import { GlobalSearch } from './global-search'

const PAGE_LABELS: Record<string, string> = {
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

function getPageKey(pathname: string): string {
  const stripped = pathname
  const map: Record<string, string> = {
    '/dashboard':  'dashboard',
    '/schools':    'schools',
    '/teachers':   'teachers',
    '/students':   'students',
    '/attendance': 'attendance',
    '/inventory':  'inventory',
    '/documents':  'documents',
    '/analytics':  'analytics',
    '/ai':         'aiInsights',
    '/simulation': 'simulation',
    '/governance': 'governance',
    '/monitoring': 'monitoring',
    '/access':     'access',
    '/settings':   'settings',
  }
  const match = Object.keys(map).find((key) =>
    stripped === key || stripped.startsWith(`${key}/`)
  )
  return match ? (map[match] ?? 'dashboard') : 'dashboard'
}

export function TopBar({ onMenuClick }: { onMenuClick?: () => void }) {
  const pathname = usePathname()
  const { role } = useCapabilities()
  const pageKey = getPageKey(pathname)
  const isAiPage = pathname.includes('/ai') || pathname.includes('/governance')

  return (
    <header className="h-14 border-b border-white/5 bg-[#0d1117]/80 backdrop-blur-sm flex items-center px-4 sm:px-6 gap-3 sticky top-0 z-10">
      {onMenuClick && (
        <button
          type="button"
          onClick={onMenuClick}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          aria-label="Open navigation menu"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
            <line x1="3" y1="6" x2="21" y2="6"/>
            <line x1="3" y1="12" x2="21" y2="12"/>
            <line x1="3" y1="18" x2="21" y2="18"/>
          </svg>
        </button>
      )}
      <h1 className="text-white font-semibold text-sm flex-1 truncate">
        {PAGE_LABELS[pageKey] ?? pageKey}
      </h1>

      <GlobalSearch />

      {isAiPage && (
        <div className="hidden xl:flex items-center gap-2 bg-blue-500/5 border border-blue-500/15 rounded-lg px-3 py-1.5 max-w-md">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-blue-400 shrink-0">
            <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
          </svg>
          <p className="text-blue-400/80 text-[10px] leading-snug">
            {AI_ADVISORY_DISCLAIMER}
          </p>
        </div>
      )}

      {role && role !== 'super_admin' && (
        <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-slate-400">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          <span className="text-slate-400 text-xs">{ROLE_LABELS[role]}</span>
        </div>
      )}
    </header>
  )
}
