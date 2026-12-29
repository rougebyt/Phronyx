'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useEffect, useRef, useState } from 'react'
import { createOrganizationalUnitAction, type ManageUserState } from './actions'
import type { HierarchyLevelNode, UnitOptionWithPath } from '@/lib/hierarchy/tree'

interface HierarchyManagerProps {
  canEdit: boolean
  organizations: Array<{ id: string; name: string; code: string | null }>
  levels: HierarchyLevelNode[]
  units: UnitOptionWithPath[]
}

const initialState: ManageUserState = { error: null, success: false }

export function HierarchyManager({
  canEdit,
  organizations,
  levels,
  units,
}: HierarchyManagerProps) {
  const [open, setOpen] = useState(false)
  const [state, formAction, isPending] = useActionState(createOrganizationalUnitAction, initialState)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!state.success) return undefined
    formRef.current?.reset()
    const timer = setTimeout(() => setOpen(false), 0)
    return () => clearTimeout(timer)
  }, [state])

  return (
    <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h3 className="text-white font-semibold text-sm">Organizational Hierarchy</h3>
          <p className="text-slate-500 text-xs mt-0.5">
            Configurable multi-branch tree ({units.length} active unit{units.length === 1 ? '' : 's'})
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex items-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-medium px-3.5 py-2 rounded-xl transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
              <path d="M12 5v14M5 12h14"/>
            </svg>
            Add Organizational Unit
          </button>
        )}
      </div>

      {units.length === 0 ? (
        <p className="text-slate-600 text-xs">No organizational units available in your scope.</p>
      ) : (
        <div className="divide-y divide-white/5 max-h-72 overflow-y-auto pr-1">
          {units.map((u) => (
            <div
              key={u.id}
              className="py-2.5 flex items-center justify-between gap-4 text-xs"
              style={{ paddingLeft: `${u.depth * 16}px` }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-slate-600">{u.depth > 0 ? '└' : '●'}</span>
                <span className="text-white font-medium truncate">{u.name}</span>
                {u.code && <span className="text-slate-600 font-mono text-[11px]">{u.code}</span>}
              </div>
              <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-400 capitalize shrink-0">
                {u.level_label}
              </span>
            </div>
          ))}
        </div>
      )}

      {open && canEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Add Organizational Unit" onClose={() => setOpen(false)} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Add Organizational Unit</h3>
                <p className="text-slate-500 text-xs mt-0.5">Add a child bureau, zone, or district node</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="text-slate-500 hover:text-white p-1">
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
              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Organization *</span>
                <select
                  name="organization_id"
                  defaultValue={organizations[0]?.id ?? ''}
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                >
                  {organizations.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Parent Unit</span>
                <select
                  name="parent_unit_id"
                  defaultValue=""
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                >
                  <option value="">Root (Top-level)</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>{u.path}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Hierarchy Level *</span>
                <select
                  name="level_id"
                  defaultValue={levels[levels.length - 1]?.id ?? ''}
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                >
                  {levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label} (Level {l.sort_order + 1})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Unit Name *</span>
                  <input
                    name="name"
                    required
                    placeholder="e.g. East Zone"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Code</span>
                  <input
                    name="code"
                    placeholder="e.g. EZ-01"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-400 hover:text-white bg-white/5 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-xl"
                >
                  {isPending ? 'Creating...' : 'Create Unit'}
                </button>
              </div>
            </form>
          </ModalPanel>
        </div>
      )}
    </section>
  )
}
