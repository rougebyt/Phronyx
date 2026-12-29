'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useEffect, useState } from 'react'
import { updateStudentAction, type CreateStudentState } from './actions'
import type { Student } from '@/types'

interface SchoolOption {
  id: string
  name: string
}

const initialState: CreateStudentState = { error: null, success: false }

export function EditStudentModal({
  student,
  schools,
}: {
  student: Student
  schools: SchoolOption[]
}) {
  const [open, setOpen] = useState(false)
  const [state, formAction, isPending] = useActionState(updateStudentAction, initialState)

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
        Update Enrollment
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Update Student Enrollment" onClose={() => setOpen(false)} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Update Student Enrollment</h3>
                <p className="text-slate-500 text-xs mt-0.5">{student.full_name}</p>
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
              <input type="hidden" name="id" value={student.id} />

              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">School</span>
                <select
                  name="school_id"
                  defaultValue={student.school_id}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                >
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Grade Level</span>
                  <select
                    name="grade_level"
                    defaultValue={String(student.grade_level)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                      <option key={g} value={String(g)}>Grade {g}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Status</span>
                  <select
                    name="enrollment_status"
                    defaultValue={student.enrollment_status}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="enrolled">Enrolled</option>
                    <option value="transferred_in">Transferred In</option>
                    <option value="transferred_out">Transferred Out</option>
                    <option value="dropped_out">Dropped Out</option>
                    <option value="graduated">Graduated</option>
                    <option value="deceased">Deceased</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Distance to School (km)</span>
                <input
                  name="distance_to_school_km"
                  type="number"
                  step="any"
                  min={0}
                  max={200}
                  defaultValue={student.distance_to_school_km ?? ''}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                />
              </label>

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
