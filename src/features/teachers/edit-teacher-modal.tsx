'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useEffect, useState } from 'react'
import { updateTeacherAction, type CreateTeacherState } from './actions'
import type { Teacher } from '@/types'

interface SchoolOption {
  id: string
  name: string
}

const initialState: CreateTeacherState = { error: null, success: false }

export function EditTeacherModal({
  teacher,
  schools,
}: {
  teacher: Teacher
  schools: SchoolOption[]
}) {
  const [open, setOpen] = useState(false)
  const [state, formAction, isPending] = useActionState(updateTeacherAction, initialState)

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
        Edit / Reassign
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Update Teacher" onClose={() => setOpen(false)} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Update Teacher</h3>
                <p className="text-slate-500 text-xs mt-0.5">{teacher.full_name}</p>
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
              <input type="hidden" name="id" value={teacher.id} />

              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Assigned School</span>
                <select
                  name="assigned_school_id"
                  defaultValue={teacher.assigned_school_id}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                >
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Qualification</span>
                  <select
                    name="qualification_level"
                    defaultValue={teacher.qualification_level ?? 'degree'}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="certificate">Certificate</option>
                    <option value="diploma">Diploma</option>
                    <option value="degree">Degree</option>
                    <option value="masters">Masters</option>
                    <option value="phd">PhD</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Employment Status</span>
                  <select
                    name="employment_status"
                    defaultValue={teacher.employment_status}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="permanent">Permanent</option>
                    <option value="contract">Contract</option>
                    <option value="volunteer">Volunteer</option>
                    <option value="on_leave">On Leave</option>
                    <option value="terminated">Terminated</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Primary Subject</span>
                  <input
                    name="subject_specialization"
                    required
                    defaultValue={teacher.subject_specialization ?? ''}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Experience (yrs)</span>
                  <input
                    name="years_of_experience"
                    type="number"
                    min={0}
                    max={60}
                    defaultValue={teacher.years_of_experience ?? ''}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  />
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
