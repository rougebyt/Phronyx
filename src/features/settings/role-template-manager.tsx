'use client'

import { useActionState, useMemo, useState } from 'react'
import { ROLE_LABELS } from '@/config/navigation'
import {
  ALL_CAPABILITIES,
  CAPABILITY_CATALOG,
  DEFAULT_ROLE_CAPABILITIES,
  normalizeCapabilities,
  type Capability,
} from '@/lib/auth/capabilities'
import { updateOrgRoleTemplateAction, type ManageUserState } from './actions'
import type { OrgRoleTemplateRow } from './queries'
import type { UserRole } from '@/types'

const CONFIGURABLE_ROLES: Array<Exclude<UserRole, 'super_admin'>> = [
  'organization_admin',
  'unit_admin',
  'institution_admin',
  'teacher',
  'analyst',
  'auditor',
]

const GROUPS = [
  'Directory & Facilities',
  'Staff & Students',
  'Attendance & Documents',
  'Analytics & AI',
  'Governance & Exports',
  'Administration',
] as const

interface RoleTemplateManagerProps {
  callerRole: UserRole
  callerCapabilities: readonly Capability[]
  organizations: Array<{ id: string; name: string }>
  savedTemplates: OrgRoleTemplateRow[]
}

const INITIAL_STATE: ManageUserState = { error: null, success: false }

export function RoleTemplateManager({
  callerRole,
  callerCapabilities,
  organizations,
  savedTemplates,
}: RoleTemplateManagerProps) {
  const configurableRoles =
    callerRole === 'super_admin'
      ? CONFIGURABLE_ROLES
      : CONFIGURABLE_ROLES.filter((r) => r !== 'organization_admin')

  const [selectedOrgId, setSelectedOrgId] = useState(organizations[0]?.id ?? '')
  const [selectedRole, setSelectedRole] = useState<Exclude<UserRole, 'super_admin'>>(
    configurableRoles.includes('teacher') ? 'teacher' : (configurableRoles[0] ?? 'teacher')
  )

  const getTemplateCaps = (orgId: string, role: Exclude<UserRole, 'super_admin'>): Capability[] => {
    const match = savedTemplates.find((t) => t.organization_id === orgId && t.role === role)
    if (match) return normalizeCapabilities(match.capabilities)
    return [...(DEFAULT_ROLE_CAPABILITIES[role] ?? [])]
  }

  const [draftCaps, setDraftCaps] = useState<Capability[]>(() =>
    getTemplateCaps(organizations[0]?.id ?? '', configurableRoles.includes('teacher') ? 'teacher' : 'auditor')
  )

  const [state, formAction, isPending] = useActionState(
    updateOrgRoleTemplateAction,
    INITIAL_STATE
  )

  const creatorSet = useMemo(() => new Set(callerCapabilities), [callerCapabilities])
  const selectedSet = useMemo(() => new Set(draftCaps), [draftCaps])

  function switchContext(nextOrgId: string, nextRole: Exclude<UserRole, 'super_admin'>) {
    setSelectedOrgId(nextOrgId)
    setSelectedRole(nextRole)
    setDraftCaps(getTemplateCaps(nextOrgId, nextRole))
  }

  function toggleCap(cap: Capability) {
    if (callerRole !== 'super_admin' && !creatorSet.has(cap)) return
    if (selectedSet.has(cap)) {
      setDraftCaps((prev) => prev.filter((c) => c !== cap))
    } else {
      setDraftCaps((prev) => [...prev, cap])
    }
  }

  function resetToSystemDefault() {
    const base = DEFAULT_ROLE_CAPABILITIES[selectedRole] ?? []
    setDraftCaps(
      callerRole === 'super_admin' ? [...base] : base.filter((c) => creatorSet.has(c))
    )
  }

  if (organizations.length === 0) {
    return (
      <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
        <p className="text-sm text-slate-400">
          No active organizations found. Create an organization first to customize role policy templates.
        </p>
      </section>
    )
  }

  return (
    <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-5">
      <div>
        <h3 className="text-white font-semibold text-sm">Organization Role Policy Templates</h3>
        <p className="text-slate-500 text-xs mt-0.5">
          Set default permissions for each role under an organization policy. Users without individual overrides automatically follow these templates.
        </p>
      </div>

      <form action={formAction} className="space-y-5">
        <input type="hidden" name="organization_id" value={selectedOrgId} />
        <input type="hidden" name="role" value={selectedRole} />
        <input
          type="hidden"
          name="capabilities_json"
          value={JSON.stringify(ALL_CAPABILITIES.filter((c) => selectedSet.has(c)))}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1.5">
            <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Organization</span>
            <select
              value={selectedOrgId}
              onChange={(e) => switchContext(e.target.value, selectedRole)}
              className="w-full bg-[#161e2e] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id} className="bg-[#0d1117] text-white">
                  {org.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Role Policy to Edit</span>
            <select
              value={selectedRole}
              onChange={(e) =>
                switchContext(selectedOrgId, e.target.value as Exclude<UserRole, 'super_admin'>)
              }
              className="w-full bg-[#161e2e] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
            >
              {configurableRoles.map((r) => (
                <option key={r} value={r} className="bg-[#0d1117] text-white">
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-4">
          {GROUPS.map((group) => {
            const items = CAPABILITY_CATALOG.filter((c) => c.group === group)
            return (
              <div key={group} className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {group}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {items.map((item) => {
                    const checked = selectedSet.has(item.key)
                    const canDelegate = callerRole === 'super_admin' || creatorSet.has(item.key)
                    return (
                      <label
                        key={item.key}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                          !canDelegate
                            ? 'border-white/5 bg-white/[0.01] opacity-40 cursor-not-allowed'
                            : checked
                              ? 'border-blue-500/30 bg-blue-500/10 cursor-pointer'
                              : 'border-white/5 bg-white/[0.02] hover:border-white/15 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!canDelegate}
                          onChange={() => toggleCap(item.key)}
                          className="mt-0.5 accent-blue-500 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-200">{item.label}</p>
                          <p className="text-[10px] text-slate-500 mt-0.5">{item.description}</p>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {state.error && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-sm text-red-400">
            {state.error}
          </div>
        )}
        {state.success && (
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-400">
            Saved policy template for {ROLE_LABELS[selectedRole]}.
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/5">
          <button
            type="button"
            onClick={resetToSystemDefault}
            className="text-xs text-slate-400 hover:text-white transition-colors"
          >
            Reset to system default for {ROLE_LABELS[selectedRole]}
          </button>
          <button
            type="submit"
            disabled={isPending || !selectedOrgId}
            className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors"
          >
            {isPending ? 'Saving template...' : 'Save Role Policy'}
          </button>
        </div>
      </form>
    </section>
  )
}
