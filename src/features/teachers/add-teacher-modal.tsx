'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useEffect, useRef, useState } from 'react'
import { createTeacherAction, type CreateTeacherState } from './actions'

interface SchoolOption {
  id: string
  name: string
}

const initialState: CreateTeacherState = { error: null, success: false }

export function AddTeacherModal({ schools }: { schools: SchoolOption[] }) {
  const [open, setOpen] = useState(false)
  const [state, formAction, isPending] = useActionState(createTeacherAction, initialState)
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
        Add Teacher
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Add Teacher" onClose={() => setOpen(false)} className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Add Teacher</h3>
                <p className="text-slate-500 text-xs mt-0.5">Assign a teacher to an active school</p>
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
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Full Name *</span>
                  <input
                    name="full_name"
                    required
                    placeholder="e.g. Jordan Patel"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Assigned School *</span>
                  <select
                    name="assigned_school_id"
                    required
                    defaultValue=""
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="">Select school...</option>
                    {schools.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Gender</span>
                  <select
                    name="gender"
                    defaultValue="not_specified"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="not_specified">Not Specified</option>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Qualification</span>
                  <select
                    name="qualification_level"
                    defaultValue="degree"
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
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Primary Subject *</span>
                  <input
                    name="subject_specialization"
                    required
                    placeholder="e.g. Mathematics"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Employment Status</span>
                  <select
                    name="employment_status"
                    defaultValue="permanent"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="permanent">Permanent</option>
                    <option value="contract">Contract</option>
                    <option value="volunteer">Volunteer</option>
                    <option value="on_leave">On Leave</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Years of Experience</span>
                  <input
                    name="years_of_experience"
                    type="number"
                    min={0}
                    max={60}
                    placeholder="e.g. 5"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Birth Year</span>
                  <input
                    name="birth_year"
                    type="number"
                    min={1940}
                    max={2010}
                    placeholder="e.g. 1990"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Secondary Subjects</span>
                  <input
                    name="secondary_subjects"
                    placeholder="Comma-separated, e.g. Physics, Computer Science"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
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
                  {isPending ? 'Saving...' : 'Add Teacher'}
                </button>
              </div>
            </form>
          </ModalPanel>
        </div>
      )}
    </>
  )
}
