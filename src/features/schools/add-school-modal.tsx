'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useEffect, useRef, useState } from 'react'
import { createSchoolAction, type CreateSchoolState } from './actions'

interface UnitOption {
  id: string
  name: string
  code: string | null
  path?: string
}

const initialState: CreateSchoolState = { error: null, success: false }

export function AddSchoolModal({ units }: { units: UnitOption[] }) {
  const [open, setOpen] = useState(false)
  const [state, formAction, isPending] = useActionState(createSchoolAction, initialState)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!state.success) return undefined
    formRef.current?.reset()
    const timer = setTimeout(() => setOpen(false), 0)
    return () => clearTimeout(timer)
  }, [state])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
          <path d="M12 5v14M5 12h14"/>
        </svg>
        Add School
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Add School" onClose={() => setOpen(false)} className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Add School</h3>
                <p className="text-slate-500 text-xs mt-0.5">Register a new institution in the hierarchy</p>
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

            <form ref={formRef} action={formAction} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">School Name *</span>
                  <input
                    name="name"
                    required
                    placeholder="e.g. North Valley Primary"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Organizational Unit *</span>
                  <select
                    name="unit_id"
                    required
                    defaultValue=""
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="">Select unit...</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.path ?? u.name}{u.code ? ` (${u.code})` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">School Type</span>
                  <select
                    name="school_type"
                    defaultValue="primary"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="primary">Primary</option>
                    <option value="secondary">Secondary</option>
                    <option value="preparatory">Preparatory</option>
                    <option value="tvet">TVET</option>
                    <option value="special_needs">Special Needs</option>
                    <option value="informal">Informal</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Status</span>
                  <select
                    name="operational_status"
                    defaultValue="active"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="under_construction">Under Construction</option>
                    <option value="merged">Merged</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Code / Identifier</span>
                  <input
                    name="emis_code"
                    placeholder="Optional code"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Alternate Name</span>
                  <input
                    name="alternate_name"
                    placeholder="Optional"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Established Year</span>
                  <input
                    name="established_year"
                    type="number"
                    min={1850}
                    max={2100}
                    placeholder="e.g. 2010"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Total Classrooms</span>
                  <input
                    name="total_classrooms"
                    type="number"
                    min={0}
                    max={500}
                    placeholder="e.g. 16"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>
              </div>

              <div className="space-y-2 pt-1">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider block">Facilities</span>
                <div className="flex items-center gap-5 flex-wrap">
                  {[
                    { name: 'has_electricity', label: 'Electricity' },
                    { name: 'has_water', label: 'Water Supply' },
                    { name: 'has_latrine', label: 'Latrine' },
                  ].map((item) => (
                    <label key={item.name} className="inline-flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                      <input type="checkbox" name={item.name} className="accent-blue-500 rounded" />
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
                  {isPending ? 'Saving...' : 'Create School'}
                </button>
              </div>
            </form>
          </ModalPanel>
        </div>
      )}
    </>
  )
}
