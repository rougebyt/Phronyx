'use client'

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import { createManagedUserAction, toggleUserActiveAction, type ManageUserState } from './actions'
import type { ManagedUserRow } from './queries'
import { ROLE_LABELS } from '@/config/navigation'
import type { UserRole } from '@/types'

interface UserManagementProps {
  users: ManagedUserRow[]
  currentUserId: string
  callerRole: UserRole
  callerOrgId: string | null
  organizations: Array<{ id: string; name: string }>
  units: Array<{ id: string; name: string; organization_id: string }>
  schools: Array<{ id: string; name: string }>
}

const initialState: ManageUserState = { error: null, success: false }

export function UserManagement({
  users,
  currentUserId,
  callerRole,
  callerOrgId,
  organizations,
  units,
  schools,
}: UserManagementProps) {
  const [open, setOpen] = useState(false)
  const [state, formAction, isPending] = useActionState(createManagedUserAction, initialState)
  const [isToggling, startToggle] = useTransition()
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!state.success || !open) return undefined
    formRef.current?.reset()
    const timer = setTimeout(() => setOpen(false), 0)
    return () => clearTimeout(timer)
  }, [state.success, open])

  const assignableRoles: UserRole[] =
    callerRole === 'super_admin'
      ? ['super_admin', 'organization_admin', 'unit_admin', 'institution_admin', 'teacher', 'analyst', 'auditor']
      : ['organization_admin', 'unit_admin', 'institution_admin', 'teacher', 'analyst', 'auditor']

  return (
    <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-white font-semibold text-sm">User &amp; Role Management</h3>
          <p className="text-slate-500 text-xs mt-0.5">
            Provision scoped accounts and manage active access
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-3.5 py-2 rounded-xl transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          Create User
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-white/5">
              {['User', 'Role', 'Scope', 'Status', ''].map((h) => (
                <th key={h} className="pb-3 pr-4 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {users.map((u) => {
              const scopeLabel = u.school_name ?? u.unit_name ?? u.organization_name ?? 'Global'
              const isSelf = u.id === currentUserId
              return (
                <tr key={u.id} className="text-sm">
                  <td className="py-3 pr-4">
                    <p className="text-white font-medium">{u.full_name}</p>
                    <p className="text-slate-500 text-xs">{u.email ?? 'N/A'}</p>
                  </td>
                  <td className="py-3 pr-4 text-slate-300 text-xs">
                    {ROLE_LABELS[u.role] ?? u.role}
                  </td>
                  <td className="py-3 pr-4 text-slate-400 text-xs">{scopeLabel}</td>
                  <td className="py-3 pr-4">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                      u.is_active
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                        : 'bg-red-500/10 border-red-500/20 text-red-400'
                    }`}>
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    {!isSelf && (
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => startToggle(() => toggleUserActiveAction(u.id, !u.is_active))}
                        className="text-xs text-slate-400 hover:text-white disabled:opacity-40 transition-colors"
                      >
                        {u.is_active ? 'Disable' : 'Enable'}
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Create User Account</h3>
                <p className="text-slate-500 text-xs mt-0.5">Public signup is disabled; accounts are admin-provisioned</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-500 hover:text-white p-1 rounded-lg transition-colors"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                  <path d="M18 6L6 18M6 6l12 12"/>
                </svg>
              </button>
            </div>

            {state.error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                {state.error}
              </div>
            )}

            <form ref={formRef} action={formAction} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Full Name *</span>
                  <input
                    name="full_name"
                    required
                    placeholder="e.g. Alex Rivera"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Email *</span>
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder="user@example.org"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Password (12+ chars) *</span>
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={12}
                    autoComplete="new-password"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Role *</span>
                  <select
                    name="role"
                    defaultValue="analyst"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    {assignableRoles.map((r) => (
                      <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Organization Scope</span>
                  <select
                    name="organization_id"
                    defaultValue={callerOrgId ?? ''}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    {callerRole === 'super_admin' && <option value="">None (Global)</option>}
                    {organizations.map((o) => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Unit Scope</span>
                  <select
                    name="unit_id"
                    defaultValue=""
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="">None</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">School Scope</span>
                  <select
                    name="school_id"
                    defaultValue=""
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="">None</option>
                    {schools.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-xl transition-colors"
                >
                  {isPending ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
