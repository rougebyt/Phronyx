'use client'

import { useActionState, useEffect, useRef } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { signInAction, type AuthActionState } from '@/features/auth/actions'

const initialState: AuthActionState = { error: null, success: false }

export default function SignInPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const locale = (params.locale as string) ?? 'en'
  const redirectTo = searchParams.get('redirectTo') ?? `/${locale}/schools`
  const formRef = useRef<HTMLFormElement>(null)

  const [state, formAction, isPending] = useActionState(signInAction, initialState)
  const t = useTranslations()

  useEffect(() => {
    if (state.error) {
      const pw = formRef.current?.querySelector<HTMLInputElement>('[name="password"]')
      pw?.focus()
    }
  }, [state.error])

  return (
    <div className="min-h-screen bg-[#0a0f1e] flex">

      {/* ── Left panel — branding ── */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-14 relative overflow-hidden">
        {/* Background geometry */}
        <div className="absolute inset-0">
          <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-[#0d1f4e] via-[#0a0f1e] to-[#0a0f1e]" />
          <svg className="absolute inset-0 w-full h-full opacity-10" viewBox="0 0 600 800" xmlns="http://www.w3.org/2000/svg">
            <line x1="0" y1="200" x2="600" y2="0" stroke="#4f7ef7" strokeWidth="0.5"/>
            <line x1="0" y1="400" x2="600" y2="200" stroke="#4f7ef7" strokeWidth="0.5"/>
            <line x1="0" y1="600" x2="600" y2="400" stroke="#4f7ef7" strokeWidth="0.5"/>
            <line x1="0" y1="800" x2="600" y2="600" stroke="#4f7ef7" strokeWidth="0.5"/>
            <line x1="100" y1="0" x2="100" y2="800" stroke="#4f7ef7" strokeWidth="0.5"/>
            <line x1="300" y1="0" x2="300" y2="800" stroke="#4f7ef7" strokeWidth="0.5"/>
            <line x1="500" y1="0" x2="500" y2="800" stroke="#4f7ef7" strokeWidth="0.5"/>
            <circle cx="300" cy="400" r="180" stroke="#4f7ef7" strokeWidth="0.5" fill="none"/>
            <circle cx="300" cy="400" r="120" stroke="#4f7ef7" strokeWidth="0.5" fill="none"/>
            <circle cx="300" cy="400" r="60" stroke="#4f7ef7" strokeWidth="0.8" fill="none"/>
          </svg>
          {/* Glow orb */}
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full bg-blue-600/10 blur-3xl" />
        </div>

        {/* Logo */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-500 flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-white" stroke="currentColor" strokeWidth="2">
              <path d="M12 2L2 7l10 5 10-5-10-5z"/>
              <path d="M2 17l10 5 10-5"/>
              <path d="M2 12l10 5 10-5"/>
            </svg>
          </div>
          <span className="text-white font-semibold tracking-wide text-sm">OEB Platform</span>
        </div>

        {/* Center content */}
        <div className="relative z-10 space-y-6">
          <div className="inline-flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 rounded-full px-4 py-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
            <span className="text-blue-300 text-xs font-medium tracking-wider uppercase">
              {locale === 'om' ? 'Haala Demo' : 'Demo Mode Active'}
            </span>
          </div>
          <h1 className="text-4xl font-bold text-white leading-tight" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Decision Intelligence<br />
            <span className="text-blue-400">for Oromia</span><br />
            Education
          </h1>
          <p className="text-slate-400 text-sm leading-relaxed max-w-sm">
            AI-powered insights for the Oromia Education Bureau — predictive analytics, policy simulation, and human-governed decision support.
          </p>
        </div>

        {/* Bottom disclaimer */}
        <div className="relative z-10">
          <p className="text-slate-600 text-xs leading-relaxed border-t border-slate-800 pt-6">
            AI provides advisory insights only. Final decisions remain with authorized human officials.
          </p>
        </div>
      </div>

      {/* ── Right panel — form ── */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8">
        <div className="w-full max-w-md">

          {/* Mobile logo */}
          <div className="flex items-center gap-3 mb-10 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-blue-500 flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 text-white" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                <path d="M2 17l10 5 10-5"/>
                <path d="M2 12l10 5 10-5"/>
              </svg>
            </div>
            <span className="text-white font-semibold text-sm">OEB Platform</span>
          </div>

          <div className="mb-10">
            <h2 className="text-2xl font-bold text-white mb-1" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
              Welcome back
            </h2>
            <p className="text-slate-400 text-sm">
              Sign in with your OEB government account
            </p>
          </div>

          <form ref={formRef} action={formAction} className="space-y-5">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="redirectTo" value={redirectTo} />

            {/* Error banner */}
            {state.error && (
              <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 animate-in fade-in slide-in-from-top-1 duration-200">
                <svg className="w-4 h-4 text-red-400 mt-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10"/>
                  <line x1="12" y1="8" x2="12" y2="12"/>
                  <line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                <p className="text-red-400 text-sm">{state.error}</p>
              </div>
            )}

            {/* Email */}
            <div className="space-y-1.5">
              <label className="text-slate-300 text-xs font-medium tracking-wider uppercase" htmlFor="email">
                Email Address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@oeb.gov.et"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 focus:bg-white/8 transition-all duration-200"
              />
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-slate-300 text-xs font-medium tracking-wider uppercase" htmlFor="password">
                  Password
                </label>
                <Link
                  href={`/${locale}/forgot-password`}
                  className="text-blue-400 text-xs hover:text-blue-300 transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••••"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 focus:bg-white/8 transition-all duration-200"
              />
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isPending}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 text-sm flex items-center justify-center gap-2 mt-2"
            >
              {isPending ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          {/* Footer */}
          <p className="text-slate-600 text-xs text-center mt-8 leading-relaxed">
            Access is restricted to authorized OEB personnel.<br />
            Contact your system administrator if you need access.
          </p>

          {/* Language toggle */}
          <div className="flex items-center justify-center gap-3 mt-6">
            <Link
              href="/en/sign-in"
              className={`text-xs transition-colors ${locale === 'en' ? 'text-blue-400 font-medium' : 'text-slate-600 hover:text-slate-400'}`}
            >
              English
            </Link>
            <span className="text-slate-700">·</span>
            <Link
              href="/om/sign-in"
              className={`text-xs transition-colors ${locale === 'om' ? 'text-blue-400 font-medium' : 'text-slate-600 hover:text-slate-400'}`}
            >
              Afan Oromo
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
