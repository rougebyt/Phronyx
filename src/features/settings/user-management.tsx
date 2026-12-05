'use client'

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import {
  createManagedUserAction,
  resetManagedUserPasswordAction,
  toggleUserActiveAction,
  updateManagedUserAction,
  type ManageUserState,
} from './actions'
import { getCreatableRoles } from './delegation'
import type { ManagedUserRow } from './queries'
import { ROLE_LABELS } from '@/config/navigation'
import type { UnitOptionWithPath } from '@/lib/hierarchy/tree'
import type { UserRole } from '@/types'

interface UserManagementProps {
  users: ManagedUserRow[]
  currentUserId: string
  callerRole: UserRole
  callerOrgId: string | null
  callerUnitId: string | null
  callerSchoolId: string | null
  organizations: Array<{ id: string; name: string }>
  units: UnitOptionWithPath[]
  schools: Array<{ id: string; name: string; unit_id: string; organization_id: string | null }>
}

const initialState: ManageUserState = { error: null, success: false }

export function UserManagement({
  users,
  currentUserId,
  callerRole,
  callerOrgId,
  callerUnitId,
  callerSchoolId,
  organizations,
  units,
  schools,
}: UserManagementProps) {
  const [createOpen, setCreateOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<ManagedUserRow | null>(null)
  const [resettingUser, setResettingUser] = useState<ManagedUserRow | null>(null)

  const [createState, createAction, isCreating] = useActionState(createManagedUserAction, initialState)
  const [editState, editAction, isEditing] = useActionState(updateManagedUserAction, initialState)
  const [resetState, resetAction, isResetting] = useActionState(resetManagedUserPasswordAction, initialState)
  const [isToggling, startToggle] = useTransition()

  const createFormRef = useRef<HTMLFormElement>(null)
  const resetFormRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!createState.success || !createOpen) return undefined
    createFormRef.current?.reset()
    const timer = setTimeout(() => setCreateOpen(false), 0)
    return () => clearTimeout(timer)
  }, [createState.success, createOpen])

  useEffect(() => {
    if (!editState.success || !editingUser) return undefined
    const timer = setTimeout(() => setEditingUser(null), 0)
    return () => clearTimeout(timer)
  }, [editState.success, editingUser])

  useEffect(() => {
    if (!resetState.success || !resettingUser) return undefined
    resetFormRef.current?.reset()
    const timer = setTimeout(() => setResettingUser(null), 0)
    return () => clearTimeout(timer)
  }, [resetState.success, resettingUser])

  const assignableRoles = getCreatableRoles(callerRole)

  // Unit admins can only assign unit_admin to descendant units (excluding their own root unit)
  const [createRole, setCreateRole] = useState<UserRole>(assignableRoles[0] ?? 'teacher')
  const availableCreateUnits =
    callerRole === 'unit_admin' && createRole === 'unit_admin' && callerUnitId
      ? units.filter((u) => u.id !== callerUnitId)
      : units

  const [editRole, setEditRole] = useState<UserRole>('teacher')
  const availableEditUnits =
    callerRole === 'unit_admin' && editRole === 'unit_admin' && callerUnitId
      ? units.filter((u) => u.id !== callerUnitId)
      : units

  return (
    <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h3 className="text-white font-semibold text-sm">Delegated User &amp; Role Management</h3>
          <p className="text-slate-500 text-xs mt-0.5">
            Create and manage accounts beneath your hierarchy scope. New accounts must change their temporary password on first sign-in.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-3.5 py-2 rounded-xl transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          Create User
        </button>
      </div>

      {users.length === 0 ? (
        <p className="text-slate-600 text-xs py-4">
          No subordinate accounts found within your hierarchy scope yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-white/5">
                {['User', 'Role', 'Hierarchy Scope', 'Status', 'Actions'].map((h) => (
                  <th key={h} className="pb-3 pr-4 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {users.map((u) => {
                const scopeLabel = u.school_name ?? u.unit_path ?? u.organization_name ?? 'Global'
                const isSelf = u.id === currentUserId
                return (
                  <tr key={u.id} className="text-sm">
                    <td className="py-3 pr-4">
                      <p className="text-white font-medium">{u.full_name}</p>
                      <p className="text-slate-500 text-xs">{u.email ?? 'N/A'}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-300 text-xs">
                      {ROLE_LABELS[u.role] ?? u.role}
                      {u.must_change_credentials && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-400">
                          Pending setup
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-slate-400 text-xs max-w-xs truncate" title={scopeLabel}>
                      {scopeLabel}
                    </td>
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
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditRole(u.role)
                              setEditingUser(u)
                            }}
                            className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setResettingUser(u)}
                            className="text-xs text-amber-400 hover:text-amber-300 transition-colors"
                          >
                            Reset PW
                          </button>
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => startToggle(() => toggleUserActiveAction(u.id, !u.is_active))}
                            className="text-xs text-slate-400 hover:text-white disabled:opacity-40 transition-colors"
                          >
                            {u.is_active ? 'Disable' : 'Enable'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Create User Account</h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  User will be required to change their temporary password on first login
                </p>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-500 hover:text-white p-1">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                  <path d="M18 6L6 18M6 6l12 12"/>
                </svg>
              </button>
            </div>

            {createState.error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                {createState.error}
              </div>
            )}

            <form ref={createFormRef} action={createAction} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Full Name *</span>
                  <input
                    name="full_name"
                    required
                    placeholder="e.g. Abebe Bikila"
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
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Temporary Password (12+) *</span>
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
                    value={createRole}
                    onChange={(e) => setCreateRole(e.target.value as UserRole)}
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
                    defaultValue={callerUnitId && createRole !== 'unit_admin' ? callerUnitId : ''}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    {callerRole !== 'institution_admin' && <option value="">None</option>}
                    {availableCreateUnits.map((u) => (
                      <option key={u.id} value={u.id}>{u.path}</option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">School Scope</span>
                  <select
                    name="school_id"
                    defaultValue={callerSchoolId ?? ''}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    {callerRole !== 'institution_admin' && <option value="">None</option>}
                    {schools.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-xl transition-colors"
                >
                  {isCreating ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Role & Scope Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Edit User Role &amp; Scope</h3>
                <p className="text-slate-500 text-xs mt-0.5">{editingUser.full_name} ({editingUser.email})</p>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="text-slate-500 hover:text-white p-1">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                  <path d="M18 6L6 18M6 6l12 12"/>
                </svg>
              </button>
            </div>

            {editState.error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                {editState.error}
              </div>
            )}

            <form action={editAction} className="space-y-4">
              <input type="hidden" name="user_id" value={editingUser.id} />

              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Role</span>
                <select
                  name="role"
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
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
                  defaultValue={editingUser.organization_id ?? callerOrgId ?? ''}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                >
                  {callerRole === 'super_admin' && <option value="">None</option>}
                  {organizations.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Unit Scope</span>
                <select
                  name="unit_id"
                  defaultValue={editingUser.unit_id ?? ''}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                >
                  <option value="">None</option>
                  {availableEditUnits.map((u) => (
                    <option key={u.id} value={u.id}>{u.path}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">School Scope</span>
                <select
                  name="school_id"
                  defaultValue={editingUser.school_id ?? ''}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                >
                  <option value="">None</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </label>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-400 hover:text-white bg-white/5 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isEditing}
                  className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-xl"
                >
                  {isEditing ? 'Saving...' : 'Save Role & Scope'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Reset Password Modal */}
      {resettingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Reset User Password</h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  Sets a temporary password and requires {resettingUser.full_name} to choose a new one on next login
                </p>
              </div>
              <button type="button" onClick={() => setResettingUser(null)} className="text-slate-500 hover:text-white p-1">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
                  <path d="M18 6L6 18M6 6l12 12"/>
                </svg>
              </button>
            </div>

            {resetState.error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                {resetState.error}
              </div>
            )}

            <form ref={resetFormRef} action={resetAction} className="space-y-4">
              <input type="hidden" name="user_id" value={resettingUser.id} />
              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">New Temporary Password (12+)</span>
                <input
                  name="temporary_password"
                  type="password"
                  required
                  minLength={12}
                  autoComplete="new-password"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setResettingUser(null)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-400 hover:text-white bg-white/5 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResetting}
                  className="bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-xl"
                >
                  {isResetting ? 'Resetting...' : 'Set Temporary Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
