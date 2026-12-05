'use client'

import { useActionState } from 'react'
import { completeFirstAdminSetup, type SetupActionState } from '@/features/auth/actions'

const initialState: SetupActionState = { error: null, success: false }

export function SetupForm({
  email,
  fullName,
  allowEmailChange = true,
}: {
  email: string
  fullName: string
  allowEmailChange?: boolean
}) {
  const [state, formAction, isPending] = useActionState(completeFirstAdminSetup, initialState)

  return (
    <form action={formAction} className="mt-6 space-y-5">
      {state.error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {state.error}
        </div>
      )}

      <label className="block space-y-1.5">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-300">Full name</span>
        <input name="full_name" defaultValue={fullName} required minLength={2} className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white" />
      </label>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-300">Email address</span>
        <input
          name="email"
          type="email"
          defaultValue={email}
          readOnly={!allowEmailChange}
          required
          className={`w-full rounded-xl border border-white/10 px-4 py-3 text-sm text-white ${
            allowEmailChange ? 'bg-white/5' : 'bg-white/[0.02] text-slate-400 cursor-not-allowed'
          }`}
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-300">New password</span>
        <input name="password" type="password" required minLength={12} autoComplete="new-password" className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white" />
      </label>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-300">Confirm password</span>
        <input name="confirm_password" type="password" required minLength={12} autoComplete="new-password" className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white" />
      </label>

      <button type="submit" disabled={isPending} className="w-full rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-blue-600/50">
        {isPending ? 'Completing setup...' : 'Complete setup'}
      </button>
    </form>
  )
}
