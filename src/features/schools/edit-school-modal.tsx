'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useEffect, useState } from 'react'
import { updateSchoolAction, type CreateSchoolState } from './actions'
import type { School } from '@/types'

const initialState: CreateSchoolState = { error: null, success: false }

export function EditSchoolModal({ school }: { school: School }) {
  const [open, setOpen] = useState(false)
  const [state, formAction, isPending] = useActionState(updateSchoolAction, initialState)

  useEffect(() => {
    if (!state.success) return undefined
    const timer = setTimeout(() => setOpen(false), 0)
    return () => clearTimeout(timer)
  }, [state])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="px-3.5 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-medium transition-colors"
      >
        Edit School
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Edit School" onClose={() => setOpen(false)} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Edit School</h3>
                <p className="text-slate-500 text-xs mt-0.5">{school.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close" onClick={() => setOpen(false)}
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

            <form action={formAction} className="space-y-4">
              <input type="hidden" name="id" value={school.id} />

              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Operational Status</span>
                <select
                  name="operational_status"
                  defaultValue={school.operational_status}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="under_construction">Under Construction</option>
                  <option value="merged">Merged</option>
                  <option value="closed">Closed</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Total Classrooms</span>
                  <input
                    name="total_classrooms"
                    type="number"
                    min={0}
                    max={500}
                    defaultValue={school.total_classrooms ?? ''}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Alternate Name</span>
                  <input
                    name="alternate_name"
                    defaultValue={school.alternate_name ?? ''}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  />
                </label>
              </div>

              <div className="space-y-2 pt-1">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider block">Facilities</span>
                <div className="flex items-center gap-5 flex-wrap">
                  {[
                    { name: 'has_electricity', label: 'Electricity', checked: !!school.has_electricity },
                    { name: 'has_water', label: 'Water Supply', checked: !!school.has_water },
                    { name: 'has_latrine', label: 'Latrine', checked: !!school.has_latrine },
                  ].map((item) => (
                    <label key={item.name} className="inline-flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                      <input type="checkbox" name={item.name} defaultChecked={item.checked} className="accent-blue-500 rounded" />
                      {item.label}
                    </label>
                  ))}
                </div>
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
                  {isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </ModalPanel>
        </div>
      )}
    </>
  )
}
