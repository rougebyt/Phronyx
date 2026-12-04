'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type State = { error: string | null; success: boolean }
const initial: State = { error: null, success: false }

export default function ResetPasswordPage() {
  const router = useRouter()

  async function resetPasswordAction(
    _prev: State,
    formData: FormData
  ): Promise<State> {
    const password = String(formData.get('password') ?? '')
    const confirm = String(formData.get('confirm_password') ?? '')

    if (password.length < 12) {
      return { error: 'Password must be at least 12 characters.', success: false }
    }
    if (password !== confirm) {
      return { error: 'Passwords do not match.', success: false }
    }

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return {
        error: 'Your reset session is missing or expired. Request a new reset link.',
        success: false,
      }
    }

    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      return { error: error.message || 'Could not update password.', success: false }
    }

    setTimeout(() => router.push('/dashboard'), 1200)
    return { error: null, success: true }
  }

  const [state, formAction, isPending] = useActionState(resetPasswordAction, initial)

  return (
    <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center p-8">
      <div className="w-full max-w-md">
        <Link
          href="/sign-in"
          className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-300 text-sm mb-10 transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
            <path d="M19 12H5M12 5l-7 7 7 7"/>
          </svg>
          Back to sign in
        </Link>

        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-1" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Choose a new password
          </h2>
          <p className="text-slate-400 text-sm">
            Enter a new password of at least 12 characters for your account.
          </p>
        </div>

        {state.success ? (
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-5 space-y-2">
            <p className="text-emerald-400 text-sm font-medium">Password updated</p>
            <p className="text-slate-400 text-sm">Redirecting to your dashboard...</p>
          </div>
        ) : (
          <form action={formAction} className="space-y-5">
            {state.error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
                <p className="text-red-400 text-sm">{state.error}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-slate-300 text-xs font-medium tracking-wider uppercase" htmlFor="password">
                New Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 transition-all duration-200"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 text-xs font-medium tracking-wider uppercase" htmlFor="confirm_password">
                Confirm Password
              </label>
              <input
                id="confirm_password"
                name="confirm_password"
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 transition-all duration-200"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 text-sm"
            >
              {isPending ? 'Updating password...' : 'Update password'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
