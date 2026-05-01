'use client'

import { useActionState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

type State = { error: string | null; success: boolean }
const initial: State = { error: null, success: false }

async function forgotPasswordAction(
  _prev: State,
  formData: FormData
): Promise<State> {
  const email = formData.get('email') as string
  const locale = formData.get('locale') as string

  if (!email) return { error: 'Email is required', success: false }

  const supabase = createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/${locale}/reset-password`,
  })

  if (error) return { error: 'Failed to send reset email. Please try again.', success: false }
  return { error: null, success: true }
}

export default function ForgotPasswordPage() {
  const params = useParams()
  const locale = (params.locale as string) ?? 'en'
  const [state, formAction, isPending] = useActionState(forgotPasswordAction, initial)

  return (
    <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center p-8">
      <div className="w-full max-w-md">
        <Link
          href={`/${locale}/sign-in`}
          className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-300 text-sm mb-10 transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
            <path d="M19 12H5M12 5l-7 7 7 7"/>
          </svg>
          Back to sign in
        </Link>

        <div className="mb-10">
          <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mb-6">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-6 h-6 text-blue-400">
              <path d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-white mb-1" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Reset your password
          </h2>
          <p className="text-slate-400 text-sm">
            Enter your OEB email and we'll send you a reset link.
          </p>
        </div>

        {state.success ? (
          <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-5">
            <p className="text-green-400 text-sm font-medium mb-1">Reset link sent</p>
            <p className="text-slate-400 text-sm">
              Check your email for a password reset link. It expires in 1 hour.
            </p>
          </div>
        ) : (
          <form action={formAction} className="space-y-5">
            <input type="hidden" name="locale" value={locale} />

            {state.error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
                <p className="text-red-400 text-sm">{state.error}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-slate-300 text-xs font-medium tracking-wider uppercase" htmlFor="email">
                Email Address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                placeholder="you@oeb.gov.et"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 transition-all duration-200"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 text-sm flex items-center justify-center gap-2"
            >
              {isPending ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Sending...
                </>
              ) : (
                'Send reset link'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
