'use client'

import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useUserProfile } from '@/hooks/use-user-profile'
import { AI_ADVISORY_DISCLAIMER } from '@/config/data-mode'

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'dashboard',
  '/schools': 'schools',
  '/teachers': 'teachers',
  '/students': 'students',
  '/attendance': 'attendance',
  '/analytics': 'analytics',
  '/ai': 'aiInsights',
  '/governance': 'governance',
  '/monitoring': 'monitoring',
  '/settings': 'settings',
}

function getPageKey(pathname: string, locale: string): string {
  const stripped = pathname.replace(`/${locale}`, '')
  const match = Object.keys(PAGE_TITLES).find((key) =>
    stripped === key || stripped.startsWith(`${key}/`)
  )
  return match ? (PAGE_TITLES[match] ?? 'dashboard') : 'dashboard'
}

interface TopBarProps {
  locale: string
}

export function TopBar({ locale }: TopBarProps) {
  const pathname = usePathname()
  const t = useTranslations()
  const { data: profile } = useUserProfile()
  const pageKey = getPageKey(pathname, locale)

  // Show AI disclaimer on AI-related pages
  const isAiPage = pathname.includes('/ai') || pathname.includes('/governance')

  return (
    <header className="h-14 border-b border-white/5 bg-[#0d1117]/80 backdrop-blur-sm flex items-center px-6 gap-4 sticky top-0 z-10">

      {/* Page title */}
      <h1 className="text-white font-semibold text-sm flex-1">
        {t(`nav.${pageKey}` as Parameters<typeof t>[0])}
      </h1>

      {/* AI disclaimer — shown on AI pages */}
      {isAiPage && (
        <div className="hidden xl:flex items-center gap-2 bg-blue-500/5 border border-blue-500/15 rounded-lg px-3 py-1.5 max-w-md">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-blue-400 shrink-0">
            <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
          </svg>
          <p className="text-blue-400/80 text-[10px] leading-snug">
            {AI_ADVISORY_DISCLAIMER.en}
          </p>
        </div>
      )}

      {/* Language switcher */}
      <div className="flex items-center gap-1 bg-white/5 rounded-lg p-1">
        {(['en', 'om'] as const).map((lang) => {
          const current = pathname.replace(`/${locale}`, `/${lang}`)
          return (
            <Link
              key={lang}
              href={current}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all duration-150 ${
                locale === lang
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {lang === 'en' ? 'EN' : 'OM'}
            </Link>
          )
        })}
      </div>

      {/* Zone context badge — shows what scope the user is seeing */}
      {profile && profile.role !== 'super_admin' && (
        <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-slate-400">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          <span className="text-slate-400 text-xs capitalize">{profile.role.replace('_', ' ')}</span>
        </div>
      )}
    </header>
  )
}