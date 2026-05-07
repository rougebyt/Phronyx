import {
  getSchoolsForAttendance,
  getStudentsForAttendance,
  getExistingAttendance,
  getAttendanceHistory,
  getGradeLevelsForSchool,
} from '@/features/attendance/queries'
import { AttendanceRecorder } from '@/features/attendance/attendance-recorder'

interface AttendancePageProps {
  params: Promise<{ locale: string }>
  searchParams: Promise<{
    school_id?: string
    grade?: string
    date?: string
  }>
}

function todayDate(): string {
  return new Date().toISOString().split('T')[0]!
}

export default async function AttendancePage({ params, searchParams }: AttendancePageProps) {
  const { locale } = await params
  const sp = await searchParams

  const schools = await getSchoolsForAttendance()
  const selectedSchoolId = sp.school_id ?? ''
  const selectedGrade = sp.grade ? parseInt(sp.grade) : null
  const selectedDate = sp.date ?? todayDate()

  const gradeLevels = selectedSchoolId
    ? await getGradeLevelsForSchool(selectedSchoolId).catch(() => [])
    : []

  const students =
    selectedSchoolId && selectedGrade
      ? await getStudentsForAttendance(selectedSchoolId, selectedGrade).catch(() => [])
      : []

  const existing =
    selectedSchoolId && selectedGrade
      ? await getExistingAttendance(selectedSchoolId, selectedGrade, selectedDate).catch(() => ({}))
      : {}

  const history = selectedSchoolId
    ? await getAttendanceHistory(selectedSchoolId, 14).catch(() => [])
    : []

  const selectedSchool = schools.find((s) => s.id === selectedSchoolId)
  const alreadyRecorded = selectedSchoolId && selectedGrade && Object.keys(existing).length > 0

  return (
    <div className="space-y-6 max-w-4xl">

      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
          Attendance
        </h2>
        <p className="text-slate-500 text-sm mt-1">Record daily student attendance</p>
      </div>

      {/* School / Grade / Date selector */}
      <form method="GET" className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 space-y-4">
        <p className="text-white font-semibold text-sm">Select Class</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">School</label>
            <select
              name="school_id"
              defaultValue={selectedSchoolId}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50 transition-all"
            >
              <option value="">Select school...</option>
              {schools.map((school) => (
                <option key={school.id} value={school.id}>{school.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">Grade</label>
            <select
              name="grade"
              defaultValue={sp.grade ?? ''}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50 transition-all disabled:opacity-40"
              disabled={gradeLevels.length === 0}
            >
              <option value="">Select grade...</option>
              {gradeLevels.map((g) => (
                <option key={g} value={String(g)}>Grade {g}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">Date</label>
            <input
              type="date"
              name="date"
              defaultValue={selectedDate}
              max={todayDate()}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50 transition-all"
            />
          </div>
        </div>
        <button
          type="submit"
          className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors"
        >
          Load Class
        </button>
      </form>

      {/* Already recorded notice */}
      {alreadyRecorded && (
        <div className="flex items-center gap-3 bg-blue-500/10 border border-blue-500/20 rounded-xl px-4 py-3">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-blue-400 shrink-0">
            <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
          </svg>
          <p className="text-blue-400 text-sm">
            Attendance already recorded for this class on this date. You can update it below.
          </p>
        </div>
      )}

      {/* Recorder */}
      {selectedSchoolId && selectedGrade && selectedSchool && (
        <AttendanceRecorder
          school_id={selectedSchoolId}
          school_name={selectedSchool.name}
          grade_level={selectedGrade}
          event_date={selectedDate}
          students={students}
          existing={existing}
          locale={locale}
        />
      )}

      {/* No students */}
      {selectedSchoolId && selectedGrade && students.length === 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-8 text-center">
          <p className="text-slate-500 text-sm">No enrolled students found for Grade {selectedGrade} at this school.</p>
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/5">
            <h3 className="text-white font-semibold text-sm">Recent Attendance — {selectedSchool?.name}</h3>
            <p className="text-slate-500 text-xs mt-0.5">Last 14 days</p>
          </div>
          <div className="divide-y divide-white/5">
            {history.map((day) => (
              <div key={day.event_date} className="flex items-center justify-between px-6 py-3">
                <div className="flex items-center gap-4">
                  <p className="text-slate-300 text-sm w-32">
                    {new Date(day.event_date).toLocaleDateString('en-GB', {
                      weekday: 'short', day: 'numeric', month: 'short'
                    })}
                  </p>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-emerald-400">{day.present} present</span>
                    {day.absent > 0 && <span className="text-red-400">{day.absent} absent</span>}
                    {day.late > 0 && <span className="text-amber-400">{day.late} late</span>}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-24 h-1.5 bg-white/5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        day.attendance_rate >= 0.8 ? 'bg-emerald-500' :
                        day.attendance_rate >= 0.6 ? 'bg-amber-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${day.attendance_rate * 100}%` }}
                    />
                  </div>
                  <span className={`text-sm font-medium tabular-nums w-10 text-right ${
                    day.attendance_rate >= 0.8 ? 'text-emerald-400' :
                    day.attendance_rate >= 0.6 ? 'text-amber-400' : 'text-red-400'
                  }`}>
                    {Math.round(day.attendance_rate * 100)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}