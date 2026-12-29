'use client'

import { useState, useActionState } from 'react'
import { usePWA } from '@/hooks/use-pwa'
import { submitAttendanceAction, type SubmitAttendanceState } from '@/features/attendance/actions'
import type { AttendanceStudent } from '@/features/attendance/queries'

type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused'

interface AttendanceRecorderProps {
  school_id: string
  school_name: string
  grade_level: number
  event_date: string
  students: AttendanceStudent[]
  existing: Record<string, { status: string; notes: string | null }>
  canRecord?: boolean
}

const STATUS_CONFIG: Record<AttendanceStatus, { label: string; short: string; color: string; bg: string; border: string }> = {
  present: { label: 'Present', short: 'P', color: 'text-emerald-400', bg: 'bg-emerald-500/20', border: 'border-emerald-500/40' },
  absent:  { label: 'Absent',  short: 'A', color: 'text-red-400',     bg: 'bg-red-500/20',     border: 'border-red-500/40'     },
  late:    { label: 'Late',    short: 'L', color: 'text-amber-400',   bg: 'bg-amber-500/20',   border: 'border-amber-500/40'   },
  excused: { label: 'Excused', short: 'E', color: 'text-blue-400',    bg: 'bg-blue-500/20',    border: 'border-blue-500/40'    },
}

const initialState: SubmitAttendanceState = { error: null, success: false, submitted_count: 0 }

export function AttendanceRecorder({
  school_id, school_name, grade_level, event_date, students, existing, canRecord = true,
}: AttendanceRecorderProps) {
  const { isOnline, queueCount, queueAttendance, syncNow, isSyncing, syncError, discardQueue } = usePWA()
  const [queuedMessage, setQueuedMessage] = useState<string | null>(null)

  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>(() => {
    const init: Record<string, AttendanceStatus> = {}
    for (const student of students) {
      init[student.id] = (existing[student.id]?.status as AttendanceStatus) ?? 'present'
    }
    return init
  })

  const [studentFilter, setStudentFilter] = useState('')
  const [state, formAction, isPending] = useActionState(submitAttendanceAction, initialState)

  function markAll(status: AttendanceStatus) {
    setAttendance((prev) => {
      const next = { ...prev }
      for (const id of Object.keys(next)) next[id] = status
      return next
    })
  }

  function toggle(studentId: string, status: AttendanceStatus) {
    setAttendance((prev) => ({ ...prev, [studentId]: status }))
  }

  const summary = {
    present: Object.values(attendance).filter((s) => s === 'present').length,
    absent:  Object.values(attendance).filter((s) => s === 'absent').length,
    late:    Object.values(attendance).filter((s) => s === 'late').length,
    excused: Object.values(attendance).filter((s) => s === 'excused').length,
  }
  const counted = students.length - summary.excused
  const rate = counted > 0 ? Math.round(((summary.present + summary.late) / counted) * 100) : 0

  const records = Object.entries(attendance).map(([student_id, status]) => ({ student_id, status }))
  const recordsJson = JSON.stringify(records)
  const trimmedFilter = studentFilter.trim().toLowerCase()
  const visibleStudents = trimmedFilter
    ? students.filter((s) => s.full_name.toLowerCase().includes(trimmedFilter))
    : students

  async function handleOfflineSubmit() {
    try {
      await queueAttendance({ school_id, grade_level, event_date, records })
      setQueuedMessage('Attendance saved on this device. It will sync when you are back online.')
    } catch {
      setQueuedMessage('Could not save attendance on this device.')
    }
  }

  return (
    <div className="space-y-6">

      {/* Offline / sync status bar */}
      <div className={`flex items-center justify-between rounded-xl px-4 py-3 border ${
        isOnline
          ? 'bg-emerald-500/5 border-emerald-500/15'
          : 'bg-amber-500/10 border-amber-500/25'
      }`}>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
          <span className={`text-xs font-medium ${isOnline ? 'text-emerald-400' : 'text-amber-400'}`}>
            {isOnline ? 'Online - changes save immediately' : 'Offline - changes will sync when connected'}
          </span>
        </div>
        {queueCount > 0 && (
          <button
            onClick={syncNow}
            disabled={!isOnline || isSyncing}
            className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}>
              <path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
            </svg>
            Sync {queueCount} pending
          </button>
        )}
      </div>
      {queuedMessage && !isOnline && <p role="status" className="text-amber-400 text-xs">{queuedMessage}</p>}
      {syncError && queueCount > 0 && (
        <p role="alert" className="text-red-400 text-xs">
          {syncError}{' '}
          <button type="button" onClick={discardQueue} className="underline">Discard queued attendance</button>
        </p>
      )}

      {/* Summary bar */}
      <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-white font-semibold text-sm">{school_name}</p>
            <p className="text-slate-500 text-xs mt-0.5">
              Grade {grade_level} · {new Date(event_date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <div className="text-right">
            <p className={`text-2xl font-bold tabular-nums ${rate >= 80 ? 'text-emerald-400' : rate >= 60 ? 'text-amber-400' : 'text-red-400'}`}>
              {rate}%
            </p>
            <p className="text-slate-500 text-xs">Attendance rate</p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-2 bg-white/5 rounded-full overflow-hidden flex mb-4">
          <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${(summary.present / students.length) * 100}%` }} />
          <div className="h-full bg-amber-500 transition-all duration-300" style={{ width: `${(summary.late / students.length) * 100}%` }} />
          <div className="h-full bg-blue-500 transition-all duration-300" style={{ width: `${(summary.excused / students.length) * 100}%` }} />
          <div className="h-full bg-red-500 transition-all duration-300" style={{ width: `${(summary.absent / students.length) * 100}%` }} />
        </div>

        <div className="flex items-center gap-4 text-xs">
          {Object.entries(summary).map(([status, count]) => {
            const cfg = STATUS_CONFIG[status as AttendanceStatus]!
            return (
              <div key={status} className="flex items-center gap-1.5">
                <div className={`w-2 h-2 rounded-full ${cfg.bg.replace('/20', '')}`} />
                <span className="text-slate-400">{cfg.label}</span>
                <span className={`font-semibold ${cfg.color}`}>{count}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Quick actions */}
      {canRecord && (
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-slate-500 text-xs">Mark all:</span>
        {(Object.keys(STATUS_CONFIG) as AttendanceStatus[]).map((status) => {
          const cfg = STATUS_CONFIG[status]!
          return (
            <button
              key={status}
              onClick={() => markAll(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${cfg.bg} ${cfg.border} ${cfg.color}`}
            >
              {cfg.label}
            </button>
          )
        })}
      </div>
      )}

      {/* Student list */}
      <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
        <div className="px-5 py-3 border-b border-white/5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            {visibleStudents.length} of {students.length} Students
          </p>
          <input
            type="search"
            value={studentFilter}
            onChange={(e) => setStudentFilter(e.target.value)}
            placeholder="Quick find student in class..."
            className="w-full sm:w-56 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
          />
          <div className="flex items-center gap-2">
            {(Object.keys(STATUS_CONFIG) as AttendanceStatus[]).map((s) => (
              <span key={s} className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${STATUS_CONFIG[s]!.bg} ${STATUS_CONFIG[s]!.color}`}>
                {STATUS_CONFIG[s]!.short}
              </span>
            ))}
          </div>
        </div>

        <div className="divide-y divide-white/5">
          {visibleStudents.map((student, idx) => {
            const currentStatus = attendance[student.id] ?? 'present'
            return (
              <div key={student.id} className="flex items-center gap-4 px-5 py-3 hover:bg-white/[0.02] transition-colors">
                {/* Index */}
                <span className="text-slate-700 text-xs w-5 shrink-0">{idx + 1}</span>

                {/* Avatar */}
                <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-medium ${
                  student.gender === 'female'
                    ? 'bg-pink-500/10 border border-pink-500/20 text-pink-400'
                    : 'bg-blue-500/10 border border-blue-500/20 text-blue-400'
                }`}>
                  {student.full_name.charAt(0).toUpperCase()}
                </div>

                {/* Name */}
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm truncate">{student.full_name}</p>
                  {student.distance_to_school_km != null && student.distance_to_school_km > 5 && (
                    <p className="text-amber-400 text-[10px]">{student.distance_to_school_km.toFixed(1)} km away</p>
                  )}
                </div>

                {/* Status buttons */}
                <div className="flex items-center gap-1 shrink-0">
                  {(Object.keys(STATUS_CONFIG) as AttendanceStatus[]).map((status) => {
                    const sCfg = STATUS_CONFIG[status]!
                    const isSelected = currentStatus === status
                    return (
                      <button
                        key={status}
                        type="button"
                        disabled={!canRecord}
                        onClick={() => canRecord && toggle(student.id, status)}
                        title={sCfg.label}
                        className={`w-8 h-8 rounded-lg border text-xs font-bold transition-all duration-100 disabled:cursor-not-allowed ${
                          isSelected
                            ? `${sCfg.bg} ${sCfg.border} ${sCfg.color}`
                            : 'bg-transparent border-white/10 text-slate-600 hover:border-white/20 hover:text-slate-400'
                        }`}
                      >
                        {sCfg.short}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
          {visibleStudents.length === 0 && (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              No students match &ldquo;{studentFilter.trim()}&rdquo;.
            </div>
          )}
        </div>
      </div>

      {/* Submit */}
      {state.success && (
        <div className="flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-emerald-400 shrink-0">
            <path d="M20 6L9 17l-5-5"/>
          </svg>
          <p className="text-emerald-400 text-sm">
            Attendance saved - {state.submitted_count} students recorded.
          </p>
        </div>
      )}

      {state.error && (
        <div className="flex items-center gap-3 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
          <p className="text-red-400 text-sm">{state.error}</p>
        </div>
      )}

      {canRecord && (
      <form action={formAction} className="space-y-0">
        <input type="hidden" name="school_id" value={school_id} />
        <input type="hidden" name="grade_level" value={grade_level} />
        <input type="hidden" name="event_date" value={event_date} />

        <input type="hidden" name="records" value={recordsJson} />

        <div className="flex items-center gap-3">
          {isOnline ? (
            <button
              type="submit"
              disabled={isPending || students.length === 0}
              className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/40 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition-all text-sm flex items-center justify-center gap-2"
            >
              {isPending ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Saving...
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                    <path d="M20 6L9 17l-5-5"/>
                  </svg>
                  Save Attendance
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOfflineSubmit}
              className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-semibold py-3 rounded-xl transition-all text-sm flex items-center justify-center gap-2"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
              </svg>
              Queue for Sync ({queueCount + 1})
            </button>
          )}
        </div>
      </form>
      )}
    </div>
  )
}
