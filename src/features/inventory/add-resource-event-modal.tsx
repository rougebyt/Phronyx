'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useEffect, useRef, useState } from 'react'
import { recordResourceEventAction, type RecordResourceEventState } from './actions'

const initialState: RecordResourceEventState = { error: null, success: false }

export function AddResourceEventModal({
  schoolId,
  defaultDate,
}: {
  schoolId: string
  defaultDate: string
}) {
  const [open, setOpen] = useState(false)
  const [state, formAction, isPending] = useActionState(recordResourceEventAction, initialState)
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
        className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2 rounded-xl transition-colors"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
          <path d="M12 5v14M5 12h14"/>
        </svg>
        Record Event
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Record Resource Event" onClose={() => setOpen(false)} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Record Resource Event</h3>
                <p className="text-slate-500 text-xs mt-0.5">Log delivery, issue, return, or stock adjustment</p>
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
              <input type="hidden" name="school_id" value={schoolId} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Resource Type *</span>
                  <select
                    name="resource_type"
                    defaultValue="textbook"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="textbook">Textbooks</option>
                    <option value="desk">Desks</option>
                    <option value="chair">Chairs</option>
                    <option value="lab_equipment">Lab Equipment</option>
                    <option value="sports_equipment">Sports Equipment</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Event Type *</span>
                  <select
                    name="event_type"
                    defaultValue="delivery"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="delivery">Delivery (+)</option>
                    <option value="return">Return (+)</option>
                    <option value="issue">Issue (-)</option>
                    <option value="loss">Loss (-)</option>
                    <option value="transfer">Transfer</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Quantity *</span>
                  <input
                    name="quantity"
                    type="number"
                    min={1}
                    required
                    placeholder="e.g. 50"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Unit</span>
                  <input
                    name="unit"
                    placeholder="e.g. books, units"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Event Date *</span>
                  <input
                    name="event_date"
                    type="date"
                    required
                    defaultValue={defaultDate}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
                  />
                </label>

                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Notes</span>
                  <input
                    name="notes"
                    placeholder="Optional details..."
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
                  {isPending ? 'Saving...' : 'Save Event'}
                </button>
              </div>
            </form>
          </ModalPanel>
        </div>
      )}
    </>
  )
}
