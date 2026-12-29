'use client'

import { ModalPanel } from '@/components/shared/modal-panel'
import { useActionState, useEffect, useState } from 'react'
import { bulkImportStudentsAction, type BulkImportState } from './actions'

interface SchoolOption {
  id: string
  name: string
}

const SAMPLE_CSV = `full_name,grade_level,gender,birth_year,distance_to_school_km
Abebe Bekele,6,male,2013,2.4
Hanna Tadesse,8,female,2011,4.1`

const initialState: BulkImportState = { error: null, success: false, imported_count: 0 }

export function BulkImportStudentsModal({
  schools,
  defaultDate,
}: {
  schools: SchoolOption[]
  defaultDate: string
}) {
  const [open, setOpen] = useState(false)
  const [csvText, setCsvText] = useState('')
  const [state, formAction, isPending] = useActionState(bulkImportStudentsAction, initialState)

  useEffect(() => {
    if (!state.success) return undefined
    const timer = setTimeout(() => {
      setCsvText('')
      setOpen(false)
    }, 800)
    return () => clearTimeout(timer)
  }, [state])

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setCsvText(text)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-sm font-medium px-4 py-2.5 rounded-xl transition-colors"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
        </svg>
        Import CSV
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <ModalPanel label="Bulk Import Students (CSV)" onClose={() => setOpen(false)} className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#0d1117] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Bulk Import Students (CSV)</h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  Columns: full_name, grade_level (1-12), gender, birth_year, distance_to_school_km
                </p>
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

            {state.success && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3 text-sm text-emerald-400">
                Imported {state.imported_count} student{state.imported_count === 1 ? '' : 's'}.
              </div>
            )}

            <form action={formAction} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Target School *</span>
                  <select
                    name="school_id"
                    required
                    defaultValue=""
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                  >
                    <option value="">Select school...</option>
                    {schools.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">Enrollment Date *</span>
                  <input
                    name="enrollment_date"
                    type="date"
                    required
                    defaultValue={defaultDate}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">CSV File or Paste</span>
                  <button
                    type="button"
                    onClick={() => setCsvText(SAMPLE_CSV)}
                    className="text-xs text-blue-400 hover:text-blue-300"
                  >
                    Load sample CSV
                  </button>
                </div>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileSelect}
                  className="block w-full text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-white/10 file:bg-white/5 file:text-slate-300 cursor-pointer"
                />
                <textarea
                  name="csv_text"
                  rows={6}
                  required
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={SAMPLE_CSV}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-white font-mono text-xs placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
                />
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
                  disabled={isPending || !csvText.trim()}
                  className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-xl"
                >
                  {isPending ? 'Importing...' : 'Import Students'}
                </button>
              </div>
            </form>
          </ModalPanel>
        </div>
      )}
    </>
  )
}
