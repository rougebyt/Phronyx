'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useEffect, useRef, useState } from 'react'
import { recordAcademicOutcomeAction, type CreateStudentState } from './actions'

const initialState: CreateStudentState = { error: null, success: false }

export function RecordOutcomeModal({
  studentId,
  schoolId,
  defaultTerm,
}: {
  studentId: string
  schoolId: string
  defaultTerm: string
}) {
  const [open, setOpen] = useState(false)
  const [isAbsent, setIsAbsent] = useState(false)
  const [state, formAction, isPending] = useActionState(recordAcademicOutcomeAction, initialState)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!state.success) return undefined
    formRef.current?.reset()
    const timer = setTimeout(() => {
      setIsAbsent(false)
      setOpen(false)
    }, 0)
    return () => clearTimeout(timer)
  }, [state])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-medium transition-colors"
      >
        Record Exam Score
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Record Academic Outcome" onClose={() => setOpen(false)} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Record Academic Outcome</h3>
                <p className="text-slate-500 text-xs mt-0.5">Add term assessment score for this student</p>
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
              <input type="hidden" name="student_id" value={studentId} />
              <input type="hidden" name="school_id" value={schoolId} />

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Term *</span>
                  <input
                    name="term_id"
                    required
                    defaultValue={defaultTerm}
                    placeholder="e.g. 2026-T3"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Subject *</span>
                  <select
                    name="subject_id"
                    defaultValue="mathematics"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                  >
                    <option value="mathematics">Mathematics</option>
                    <option value="language">Language</option>
                    <option value="science">Science</option>
                    <option value="social_studies">Social Studies</option>
                  </select>
                </label>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  name="is_absent"
                  checked={isAbsent}
                  onChange={(e) => setIsAbsent(e.target.checked)}
                  className="accent-blue-500 rounded"
                />
                Student was absent for exam
              </label>

              {!isAbsent && (
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Score (0–100) *</span>
                  <input
                    name="score"
                    type="number"
                    step="any"
                    min={0}
                    max={100}
                    required={!isAbsent}
                    placeholder="e.g. 74.5"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                  />
                </label>
              )}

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
                  {isPending ? 'Saving...' : 'Save Score'}
                </button>
              </div>
            </form>
          </ModalPanel>
        </div>
      )}
    </>
  )
}
