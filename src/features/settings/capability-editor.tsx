'use client'

import { useMemo, useState } from 'react'
import {
  CAPABILITY_CATALOG,
  DEFAULT_ROLE_CAPABILITIES,
  computeCapabilityOverrides,
  normalizeCapabilities,
  type Capability,
} from '@/lib/auth/capabilities'
import type { UserRole } from '@/types'

const GROUPS = [
  'Directory & Facilities',
  'Staff & Students',
  'Attendance & Documents',
  'Analytics & AI',
  'Governance & Exports',
  'Administration',
] as const

interface CapabilityEditorProps {
  role: UserRole
  creatorRole: UserRole
  creatorCapabilities: readonly Capability[]
  orgTemplateCapabilities?: readonly string[] | null
  selectedCapabilities: Capability[]
  onChange: (next: Capability[]) => void
  defaultExpanded?: boolean
}

export function CapabilityEditor({
  role,
  creatorRole,
  creatorCapabilities,
  orgTemplateCapabilities,
  selectedCapabilities,
  onChange,
  defaultExpanded = false,
}: CapabilityEditorProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)

  const creatorSet = useMemo(() => new Set<Capability>(creatorCapabilities), [creatorCapabilities])
  const selectedSet = useMemo(() => new Set<Capability>(selectedCapabilities), [selectedCapabilities])

  const baselineCaps = useMemo(() => {
    const raw =
      orgTemplateCapabilities && orgTemplateCapabilities.length > 0
        ? normalizeCapabilities(orgTemplateCapabilities)
        : DEFAULT_ROLE_CAPABILITIES[role] ?? []
    return creatorRole === 'super_admin'
      ? raw
      : raw.filter((c) => creatorSet.has(c))
  }, [orgTemplateCapabilities, role, creatorRole, creatorSet])

  const { grants, revokes } = useMemo(
    () =>
      computeCapabilityOverrides({
        role,
        desiredCapabilities: selectedCapabilities,
        orgTemplateCapabilities,
      }),
    [role, selectedCapabilities, orgTemplateCapabilities]
  )

  const isCustomized = role !== 'super_admin' && (grants.length > 0 || revokes.length > 0)

  function toggleCap(cap: Capability) {
    if (role === 'super_admin') return
    if (creatorRole !== 'super_admin' && !creatorSet.has(cap)) return

    if (selectedSet.has(cap)) {
      onChange(selectedCapabilities.filter((c) => c !== cap))
    } else {
      onChange([...selectedCapabilities, cap])
    }
  }

  return (
    <div className="rounded-xl border border-white/10 bg-[#0a0f1c] overflow-hidden">
      <input
        type="hidden"
        name="capabilities_json"
        value={JSON.stringify(selectedCapabilities)}
      />

      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex-1 flex items-center gap-2 text-left min-w-0"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${expanded ? 'rotate-90' : ''}`}
          >
            <path d="M9 18l6-6-6-6" />
          </svg>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-white">
                Permissions &amp; Allowed Actions
              </span>
              {role === 'super_admin' ? (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400">
                  Full Unrestricted Access
                </span>
              ) : isCustomized ? (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300">
                  Customized (+{grants.length} / -{revokes.length})
                </span>
              ) : (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  Role Default ({selectedCapabilities.length})
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {role === 'super_admin'
                ? 'Super Administrators always hold all system capabilities.'
                : 'Uses your organization/role default template. Expand to tailor actions for this user.'}
            </p>
          </div>
        </button>

        {isCustomized && (
          <button
            type="button"
            onClick={() => onChange(baselineCaps)}
            className="shrink-0 text-[11px] text-blue-400 hover:text-blue-300"
          >
            Reset default
          </button>
        )}
      </div>

      {expanded && role !== 'super_admin' && (
        <div className="border-t border-white/5 p-4 space-y-4 max-h-72 overflow-y-auto">
          {GROUPS.map((group) => {
            const items = CAPABILITY_CATALOG.filter((item) => item.group === group)
            return (
              <div key={group} className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {group}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {items.map((item) => {
                    const checked = selectedSet.has(item.key)
                    const canDelegate = creatorRole === 'super_admin' || creatorSet.has(item.key)
                    return (
                      <label
                        key={item.key}
                        className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                          !canDelegate
                            ? 'border-white/5 bg-white/[0.01] opacity-40 cursor-not-allowed'
                            : checked
                              ? 'border-blue-500/30 bg-blue-500/10 cursor-pointer'
                              : 'border-white/5 bg-white/[0.02] hover:border-white/15 cursor-pointer'
                        }`}
                        title={
                          canDelegate
                            ? item.description
                            : 'Locked — you cannot grant a capability your own account does not hold'
                        }
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!canDelegate}
                          onChange={() => toggleCap(item.key)}
                          className="mt-0.5 accent-blue-500 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-200 leading-snug">
                            {item.label}
                          </p>
                          <p className="text-[10px] text-slate-500 leading-snug mt-0.5">
                            {canDelegate ? item.description : 'Requires creator permission'}
                          </p>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
