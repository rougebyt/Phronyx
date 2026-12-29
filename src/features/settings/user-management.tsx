'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useState, useTransition } from 'react'
import {
  createManagedUserAction,
  resetManagedUserPasswordAction,
  toggleUserActiveAction,
  updateManagedUserAction,
  type ManageUserState,
} from './actions'
import { getCreatableRoles } from './delegation'
import { RoleScopeSelector, type ManagedSchoolOption } from './role-scope-selector'
import { CapabilityEditor } from './capability-editor'
import type { ManagedUserRow, OrgRoleTemplateRow } from './queries'
import { ROLE_LABELS } from '@/config/navigation'
import {
  resolveEffectiveCapabilities,
  type Capability,
} from '@/lib/auth/capabilities'
import type { UnitOptionWithPath } from '@/lib/hierarchy/tree'
import type { UserRole } from '@/types'

interface UserManagementProps {
  users: ManagedUserRow[]
  currentUserId: string
  callerRole: UserRole
  callerCapabilities: readonly Capability[]
  callerOrgId: string | null
  callerUnitId: string | null
  callerSchoolId: string | null
  organizations: Array<{ id: string; name: string }>
  units: UnitOptionWithPath[]
  schools: ManagedSchoolOption[]
  orgRoleTemplates: OrgRoleTemplateRow[]
}

const INITIAL_STATE: ManageUserState = { error: null, success: false }

function generateTempPassword(length = 14): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%'
  const array = new Uint32Array(length)
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(array)
  } else {
    for (let i = 0; i < length; i++) array[i] = Math.floor(Math.random() * chars.length)
  }
  return Array.from(array, (n) => chars[n % chars.length]).join('')
}

function getDefaultCreateRole(assignableRoles: UserRole[]): UserRole {
  if (assignableRoles.includes('institution_admin')) return 'institution_admin'
  if (assignableRoles.includes('teacher')) return 'teacher'
  return assignableRoles[0] ?? 'teacher'
}

export function UserManagement({
  users,
  currentUserId,
  callerRole,
  callerCapabilities,
  callerOrgId,
  callerUnitId,
  callerSchoolId,
  organizations,
  units,
  schools,
  orgRoleTemplates,
}: UserManagementProps) {
  const assignableRoles = getCreatableRoles(callerRole)
  const defaultRole = getDefaultCreateRole(assignableRoles)

  const getTemplateForOrgRole = (orgId: string | null | undefined, role: UserRole) => {
    if (!orgId || role === 'super_admin') return null
    return orgRoleTemplates.find((t) => t.organization_id === orgId && t.role === role)?.capabilities ?? null
  }

  const getDefaultDesiredCaps = (orgId: string | null | undefined, role: UserRole): Capability[] => {
    const resolved = resolveEffectiveCapabilities({
      role,
      orgTemplateCapabilities: getTemplateForOrgRole(orgId, role),
    })
    if (callerRole === 'super_admin') return resolved
    const callerSet = new Set(callerCapabilities)
    return resolved.filter((cap) => callerSet.has(cap))
  }

  const [createOpen, setCreateOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<ManagedUserRow | null>(null)
  const [resettingUser, setResettingUser] = useState<ManagedUserRow | null>(null)
  const [isToggling, startToggle] = useTransition()
  const [toggleError, setToggleError] = useState<{ id: string; message: string } | null>(null)

  // Controlled state so failed validation never erases typed user inputs
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showCreatePw, setShowCreatePw] = useState(false)
  const [copiedPw, setCopiedPw] = useState(false)
  const [createRole, setCreateRole] = useState<UserRole>(defaultRole)
  const [createScope, setCreateScope] = useState({
    orgId: callerOrgId ?? '',
    unitId: callerUnitId ?? '',
    schoolId: callerSchoolId ?? '',
  })
  const [createCaps, setCreateCaps] = useState<Capability[]>(() =>
    getDefaultDesiredCaps(callerOrgId, defaultRole)
  )

  const [editRole, setEditRole] = useState<UserRole>('teacher')
  const [editScope, setEditScope] = useState({
    orgId: callerOrgId ?? '',
    unitId: '',
    schoolId: '',
  })
  const [editCaps, setEditCaps] = useState<Capability[]>([])

  const [resetPw, setResetPw] = useState('')
  const [showResetPw, setShowResetPw] = useState(false)

  function resetCreateDraft() {
    const role = getDefaultCreateRole(assignableRoles)
    const orgId = callerOrgId ?? (organizations.length === 1 ? organizations[0]!.id : '')
    setFullName('')
    setEmail('')
    setPassword('')
    setShowCreatePw(false)
    setCopiedPw(false)
    setCreateRole(role)
    setCreateScope({
      orgId,
      unitId: callerUnitId ?? '',
      schoolId: callerSchoolId ?? '',
    })
    setCreateCaps(getDefaultDesiredCaps(orgId, role))
  }

  const [createState, createAction, isCreating] = useActionState(
    async (prev: ManageUserState, formData: FormData): Promise<ManageUserState> => {
      const res = await createManagedUserAction(prev, formData)
      if (res.success) {
        resetCreateDraft()
        setCreateOpen(false)
      }
      return res
    },
    INITIAL_STATE
  )

  const [editState, editAction, isEditing] = useActionState(
    async (prev: ManageUserState, formData: FormData): Promise<ManageUserState> => {
      const res = await updateManagedUserAction(prev, formData)
      if (res.success) {
        setEditingUser(null)
      }
      return res
    },
    INITIAL_STATE
  )

  const [resetState, resetAction, isResetting] = useActionState(
    async (prev: ManageUserState, formData: FormData): Promise<ManageUserState> => {
      const res = await resetManagedUserPasswordAction(prev, formData)
      if (res.success) {
        setResetPw('')
        setShowResetPw(false)
        setResettingUser(null)
      }
      return res
    },
    INITIAL_STATE
  )

  async function handleCopyPassword(val: string) {
    if (!val) return
    try {
      await navigator.clipboard.writeText(val)
      setCopiedPw(true)
      window.setTimeout(() => setCopiedPw(false), 1800)
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h3 className="text-white font-semibold text-sm">Delegated User &amp; Permission Management</h3>
          <p className="text-slate-500 text-xs mt-0.5">
            Create accounts beneath your hierarchy scope and customize allowed actions per user or role policy.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetCreateDraft()
            setCreateOpen(true)
          }}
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
                {['User', 'Role & Rights', 'Hierarchy Scope', 'Status', 'Actions'].map((h) => (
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
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{ROLE_LABELS[u.role] ?? u.role}</span>
                        {u.has_custom_overrides && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-blue-300">
                            Custom rights ({u.effective_capabilities.length})
                          </span>
                        )}
                        {u.must_change_credentials && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-400">
                            Pending setup
                          </span>
                        )}
                      </div>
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
                              setEditScope({
                                orgId: u.organization_id ?? callerOrgId ?? '',
                                unitId: u.unit_id ?? '',
                                schoolId: u.school_id ?? '',
                              })
                              setEditCaps(u.effective_capabilities)
                              setEditingUser(u)
                            }}
                            className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResetPw('')
                              setShowResetPw(false)
                              setResettingUser(u)
                            }}
                            className="text-xs text-amber-400 hover:text-amber-300 transition-colors"
                          >
                            Reset PW
                          </button>
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => startToggle(async () => {
                              const result = await toggleUserActiveAction(u.id, !u.is_active)
                              setToggleError(result.error ? { id: u.id, message: result.error } : null)
                            })}
                            className="text-xs text-slate-400 hover:text-white disabled:opacity-40 transition-colors"
                          >
                            {u.is_active ? 'Disable' : 'Enable'}
                          </button>
                          {toggleError?.id === u.id && (
                            <span role="alert" className="text-xs text-red-400">{toggleError.message}</span>
                          )}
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
          <ModalPanel label="Create User Account" onClose={() => setCreateOpen(false)} className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Create User Account</h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  User will be required to change their temporary password on first login
                </p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setCreateOpen(false)} className="text-slate-500 hover:text-white p-1">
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

            <form action={createAction} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Full Name *</span>
                  <input
                    name="full_name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Abebe Bikila"
                    className="w-full bg-[#161e2e] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Email *</span>
                  <input
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@example.org"
                    autoComplete="off"
                    className="w-full bg-[#161e2e] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <div className="sm:col-span-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">
                      Temporary Password (12+) *
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPassword(generateTempPassword())
                          setShowCreatePw(true)
                        }}
                        className="text-[11px] text-blue-400 hover:text-blue-300"
                      >
                        Generate strong password
                      </button>
                      {password && (
                        <button
                          type="button"
                          onClick={() => handleCopyPassword(password)}
                          className="text-[11px] text-emerald-400 hover:text-emerald-300"
                        >
                          {copiedPw ? 'Copied!' : 'Copy'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      name="password"
                      type={showCreatePw ? 'text' : 'password'}
                      required
                      minLength={12}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 12 characters"
                      autoComplete="new-password"
                      className="w-full bg-[#161e2e] border border-white/10 rounded-xl pl-3.5 pr-16 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white"
                    >
                      {showCreatePw ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Role *</span>
                  <select
                    name="role"
                    value={createRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole
                      setCreateRole(nextRole)
                      setCreateCaps(getDefaultDesiredCaps(createScope.orgId, nextRole))
                    }}
                    className="w-full bg-[#161e2e] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    {assignableRoles.map((r) => (
                      <option key={r} value={r} className="bg-[#0d1117] text-white">
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <RoleScopeSelector
                role={createRole}
                callerRole={callerRole}
                callerUnitId={callerUnitId}
                organizations={organizations}
                units={units}
                schools={schools}
                orgId={createScope.orgId}
                unitId={createScope.unitId}
                schoolId={createScope.schoolId}
                onChange={(nextScope) => {
                  setCreateScope(nextScope)
                  if (nextScope.orgId !== createScope.orgId) {
                    setCreateCaps(getDefaultDesiredCaps(nextScope.orgId, createRole))
                  }
                }}
              />

              <CapabilityEditor
                role={createRole}
                creatorRole={callerRole}
                creatorCapabilities={callerCapabilities}
                orgTemplateCapabilities={getTemplateForOrgRole(createScope.orgId, createRole)}
                selectedCapabilities={createCaps}
                onChange={setCreateCaps}
              />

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
          </ModalPanel>
        </div>
      )}

      {/* Edit Role, Scope & Custom Rights Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Edit Role, Scope & Permissions" onClose={() => setEditingUser(null)} className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Edit Role, Scope &amp; Permissions</h3>
                <p className="text-slate-500 text-xs mt-0.5">{editingUser.full_name} ({editingUser.email})</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setEditingUser(null)} className="text-slate-500 hover:text-white p-1">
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
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole
                    setEditRole(nextRole)
                    setEditCaps(getDefaultDesiredCaps(editScope.orgId, nextRole))
                  }}
                  className="w-full bg-[#161e2e] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                >
                  {assignableRoles.map((r) => (
                    <option key={r} value={r} className="bg-[#0d1117] text-white">
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </label>

              <RoleScopeSelector
                role={editRole}
                callerRole={callerRole}
                callerUnitId={callerUnitId}
                organizations={organizations}
                units={units}
                schools={schools}
                orgId={editScope.orgId}
                unitId={editScope.unitId}
                schoolId={editScope.schoolId}
                onChange={setEditScope}
              />

              <CapabilityEditor
                role={editRole}
                creatorRole={callerRole}
                creatorCapabilities={callerCapabilities}
                orgTemplateCapabilities={getTemplateForOrgRole(editScope.orgId, editRole)}
                selectedCapabilities={editCaps}
                onChange={setEditCaps}
              />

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
                  {isEditing ? 'Saving...' : 'Save Role & Permissions'}
                </button>
              </div>
            </form>
          </ModalPanel>
        </div>
      )}

      {/* Admin Reset Password Modal */}
      {resettingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Reset User Password" onClose={() => setResettingUser(null)} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Reset User Password</h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  Sets a temporary password and requires {resettingUser.full_name} to choose a new one on next login
                </p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setResettingUser(null)} className="text-slate-500 hover:text-white p-1">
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

            <form action={resetAction} className="space-y-4">
              <input type="hidden" name="user_id" value={resettingUser.id} />
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">
                    New Temporary Password (12+)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setResetPw(generateTempPassword())
                      setShowResetPw(true)
                    }}
                    className="text-[11px] text-blue-400 hover:text-blue-300"
                  >
                    Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    name="temporary_password"
                    type={showResetPw ? 'text' : 'password'}
                    required
                    minLength={12}
                    value={resetPw}
                    onChange={(e) => setResetPw(e.target.value)}
                    placeholder="At least 12 characters"
                    autoComplete="new-password"
                    className="w-full bg-[#161e2e] border border-white/10 rounded-xl pl-3.5 pr-16 py-2.5 text-white text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white"
                  >
                    {showResetPw ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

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
          </ModalPanel>
        </div>
      )}
    </section>
  )
}
