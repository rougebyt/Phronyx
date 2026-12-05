'use client'

import { useActionState, useEffect, useRef } from 'react'
import {
  changeOwnPasswordAction,
  updateOwnProfileAction,
  type SelfServiceState,
} from './profile-actions'

const initial: SelfServiceState = { error: null, success: null }

export function ProfileEditorForm({ fullName }: { fullName: string }) {
  const [state, formAction, isPending] = useActionState(updateOwnProfileAction, initial)

  return (
    <form action={formAction} className="space-y-3 pt-3 border-t border-white/5">
      {state.error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-3.5 py-2.5 text-xs text-red-400">
          {state.error}
        </div>
      )}
      {state.success && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3.5 py-2.5 text-xs text-emerald-400">
          {state.success}
        </div>
      )}
      <div className="flex items-end gap-3 flex-wrap">
        <label className="flex-1 min-w-52 block space-y-1.5">
          <span className="text-slate-500 text-xs font-medium uppercase tracking-wider">Display Name</span>
          <input
            name="full_name"
            defaultValue={fullName}
            required
            minLength={2}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 text-white text-sm focus:outline-none focus:border-blue-500/50"
          />
        </label>
        <button
          type="submit"
          disabled={isPending}
          className="bg-white/5 hover:bg-white/10 disabled:opacity-50 border border-white/10 text-slate-200 text-xs font-medium px-4 py-2.5 rounded-xl transition-colors"
        >
          {isPending ? 'Saving...' : 'Save Name'}
        </button>
      </div>
    </form>
  )
}

export function ChangePasswordForm() {
  const [state, formAction, isPending] = useActionState(changeOwnPasswordAction, initial)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state.success) {
      formRef.current?.reset()
    }
  }, [state.success])

  return (
    <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
      <div>
        <h3 className="text-white font-semibold text-sm">Security &amp; Password</h3>
        <p className="text-slate-500 text-xs mt-0.5">Update your password in-app (minimum 12 characters)</p>
      </div>

      {state.error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
          {state.error}
        </div>
      )}
      {state.success && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3 text-sm text-emerald-400">
          {state.success}
        </div>
      )}

      <form ref={formRef} action={formAction} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="block space-y-1.5">
          <span className="text-slate-500 text-xs font-medium uppercase tracking-wider">Current Password</span>
          <input
            name="current_password"
            type="password"
            required
            autoComplete="current-password"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-slate-500 text-xs font-medium uppercase tracking-wider">New Password</span>
          <input
            name="new_password"
            type="password"
            required
            minLength={12}
            autoComplete="new-password"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-slate-500 text-xs font-medium uppercase tracking-wider">Confirm Password</span>
          <input
            name="confirm_password"
            type="password"
            required
            minLength={12}
            autoComplete="new-password"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
          />
        </label>

        <div className="sm:col-span-3 flex justify-end pt-1">
          <button
            type="submit"
            disabled={isPending}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors"
          >
            {isPending ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </section>
  )
}
