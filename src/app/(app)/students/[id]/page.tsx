import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  getStudentById,
  getStudentAttendanceSummary,
  getStudentAcademicSummary,
  getStudentEnrollmentHistory,
} from '@/features/students/queries'
import { getSchoolsForAttendance } from '@/features/attendance/queries'
import { EditStudentModal } from '@/features/students/edit-student-modal'
import { RecordOutcomeModal } from '@/features/students/record-outcome-modal'
import { enforcePageCapability } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { Badge } from '@/components/shared/badge'

interface StudentDetailPageProps {
  params: Promise<{ id: string }>
}

const STATUS_VARIANTS: Record<string, 'green' | 'blue' | 'amber' | 'slate' | 'red' | 'violet'> = {
  enrolled: 'green', transferred_in: 'blue', transferred_out: 'slate',
  dropped_out: 'red', graduated: 'violet', deceased: 'slate',
}
const STATUS_LABELS: Record<string, string> = {
  enrolled: 'Enrolled', transferred_in: 'Transferred In',
  transferred_out: 'Transferred Out', dropped_out: 'Dropped Out',
  graduated: 'Graduated', deceased: 'Deceased',
}
const ENROLLMENT_EVENT_LABELS: Record<string, string> = {
  initial_enrollment: 'Initial Enrollment',
  transfer_in: 'Transfer In', transfer_out: 'Transfer Out',
  dropout: 'Dropout', readmission: 'Readmission',
  graduation: 'Graduation', grade_promotion: 'Grade Promotion',
  grade_repetition: 'Grade Repetition',
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between py-3 border-b border-white/5 last:border-0">
      <span className="text-slate-500 text-sm">{label}</span>
      <span className="text-slate-200 text-sm text-right">{value ?? 'N/A'}</span>
    </div>
  )
}

function StatCard({ label, value, sub, highlight }: {
  label: string; value: string | number; sub?: string; highlight?: 'red' | 'amber' | 'green'
}) {
  const color = highlight === 'red' ? 'text-red-400' : highlight === 'amber' ? 'text-amber-400' : highlight === 'green' ? 'text-emerald-400' : 'text-white'
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
      <p className={`text-2xl font-bold tabular-nums ${color}`}>{value}</p>
      <p className="text-slate-300 text-sm mt-0.5">{label}</p>
      {sub && <p className="text-slate-600 text-xs mt-0.5">{sub}</p>}
    </div>
  )
}

export default async function StudentDetailPage({ params }: StudentDetailPageProps) {
  const { id } = await params

  const { capabilities } = await enforcePageCapability('students:view')
  const canEdit = hasCapability(capabilities, 'students:write')
  const canRecordOutcome = hasCapability(capabilities, 'academics:write')

  const [student, attendance, academic, enrollmentHistory, schools] = await Promise.all([
    getStudentById(id).catch(() => null),
    getStudentAttendanceSummary(id).catch(() => null),
    getStudentAcademicSummary(id).catch(() => null),
    getStudentEnrollmentHistory(id).catch(() => []),
    canEdit ? getSchoolsForAttendance().catch(() => []) : Promise.resolve([]),
  ])

  if (!student) notFound()
  const now = new Date()
  const defaultTerm = `${now.getFullYear()}-T${Math.floor(now.getMonth() / 4) + 1}`

  const attendanceRate = attendance?.attendance_rate
  const attendanceHighlight =
    attendanceRate == null ? undefined
    : (attendanceRate ?? 0) < 0.6 ? 'red'
    : (attendanceRate ?? 0) < 0.8 ? 'amber'
    : 'green'

  return (
    <div className="space-y-6 max-w-5xl">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <Link href={`/students`} className="text-slate-500 hover:text-slate-300 transition-colors">
          Students
        </Link>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-slate-600">
          <path d="M9 18l6-6-6-6"/>
        </svg>
        <span className="text-slate-300">{student.full_name}</span>
      </div>

      {/* Header */}
      <div className="flex items-start gap-5">
        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 ${
          student.gender === 'female'
            ? 'bg-pink-500/10 border border-pink-500/20'
            : 'bg-blue-500/10 border border-blue-500/20'
        }`}>
          <span className={`text-2xl font-bold ${student.gender === 'female' ? 'text-pink-400' : 'text-blue-400'}`}>
            {student.full_name.charAt(0).toUpperCase()}
          </span>
        </div>
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
              {student.full_name}
            </h2>
            <Badge
              label={STATUS_LABELS[student.enrollment_status] ?? student.enrollment_status}
              variant={STATUS_VARIANTS[student.enrollment_status] ?? 'slate'}
            />
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-400 flex-wrap">
            <span>Grade {student.grade_level}</span>
            {student.gender !== 'not_specified' && (
              <><span className="text-slate-700">·</span><span className="capitalize">{student.gender}</span></>
            )}
            {student.distance_to_school_km != null && (
              <><span className="text-slate-700">·</span>
              <span className={student.distance_to_school_km > 5 ? 'text-amber-400' : ''}>
                {student.distance_to_school_km.toFixed(1)} km from school
              </span></>
            )}
          </div>
          {student.schools && (
            <Link href={`/schools/${student.schools.id}`} className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300 text-sm transition-colors">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
                <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4"/>
              </svg>
              {student.schools.name}
            </Link>
          )}
        </div>
        {(canEdit || canRecordOutcome) && (
          <div className="shrink-0 flex items-center gap-2 flex-wrap">
            {canRecordOutcome && (
              <RecordOutcomeModal studentId={student.id} schoolId={student.school_id} defaultTerm={defaultTerm} />
            )}
            {canEdit && <EditStudentModal student={student} schools={schools} />}
          </div>
        )}
      </div>

      {/* Attendance stats */}
      {attendance && (
        <div className="space-y-3">
          <h3 className="text-white font-semibold text-sm">Attendance - Last 30 Days</h3>

          {/* Risk signal */}
          {(attendance.consecutive_absences >= 5 || (attendanceRate !== undefined && attendanceRate !== null && attendanceRate < 0.6)) && (
            <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-red-400 shrink-0 mt-0.5">
                <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
              </svg>
              <div>
                <p className="text-red-400 text-sm font-medium">Dropout Risk Signal</p>
                <p className="text-red-400/70 text-xs mt-0.5">
                  {attendance.consecutive_absences >= 5
                    ? `${attendance.consecutive_absences} consecutive absences detected.`
                    : `Attendance rate below 60%.`
                  } This student may require intervention.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard
              label="Attendance Rate"
              value={attendanceRate !== undefined && attendanceRate !== null ? `${Math.round(attendanceRate * 100)}%` : 'N/A'}
              sub="Last 30 days"
              highlight={attendanceHighlight}
            />
            <StatCard label="Days Present" value={attendance.present} />
            <StatCard
              label="Days Absent"
              value={attendance.absent}
              highlight={attendance.absent > 6 ? 'red' : undefined}
            />
            <StatCard
              label="Consecutive Absences"
              value={attendance.consecutive_absences}
              highlight={attendance.consecutive_absences >= 5 ? 'red' : attendance.consecutive_absences >= 3 ? 'amber' : undefined}
            />
          </div>

          {/* Mini attendance strip */}
          {attendance.recent_events.length > 0 && (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-4">
              <p className="text-slate-500 text-xs mb-3">Recent attendance (newest first)</p>
              <div className="flex gap-1 flex-wrap">
                {attendance.recent_events.map((event) => (
                  <div
                    key={event.event_date}
                    title={`${event.event_date} - ${event.status}`}
                    className={`w-6 h-6 rounded flex items-center justify-center text-[10px] font-medium ${
                      event.status === 'present' ? 'bg-emerald-500/20 text-emerald-400' :
                      event.status === 'absent'  ? 'bg-red-500/20 text-red-400' :
                      event.status === 'late'    ? 'bg-amber-500/20 text-amber-400' :
                      'bg-white/5 text-slate-600'
                    }`}
                  >
                    {event.status === 'present' ? '✓' : event.status === 'absent' ? '✗' : event.status === 'late' ? 'L' : 'E'}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Academic summary */}
      {academic && academic.total_exams > 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-white font-semibold text-sm">Academic Performance</h3>
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span>{academic.total_exams} exams recorded</span>
              {academic.failing_subjects > 0 && (
                <span className="text-red-400">{academic.failing_subjects} failing</span>
              )}
            </div>
          </div>
          {academic.average_score !== null && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Average Score</span>
                <span className={`font-medium ${
                  academic.average_score >= 75 ? 'text-emerald-400' :
                  academic.average_score >= 50 ? 'text-amber-400' :
                  'text-red-400'
                }`}>{academic.average_score}%</span>
              </div>
              <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    academic.average_score >= 75 ? 'bg-emerald-500' :
                    academic.average_score >= 50 ? 'bg-amber-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${academic.average_score}%` }}
                />
              </div>
            </div>
          )}
          <div className="divide-y divide-white/5 pt-2 border-t border-white/5">
            {academic.outcomes.slice(0, 6).map((outcome) => (
              <div key={outcome.id} className="py-2 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-300 capitalize font-medium">{outcome.subject_id}</span>
                  <span className="text-slate-600">· {outcome.term_id}</span>
                </div>
                <div className="flex items-center gap-3">
                  {outcome.is_absent ? (
                    <span className="text-amber-400">Absent</span>
                  ) : (
                    <>
                      <span className={`font-medium tabular-nums ${
                        (outcome.score ?? 0) >= 75 ? 'text-emerald-400' :
                        (outcome.score ?? 0) >= 50 ? 'text-slate-200' : 'text-red-400'
                      }`}>
                        {outcome.score != null ? `${outcome.score.toFixed(1)}%` : 'N/A'}
                      </span>
                      {outcome.grade && (
                        <span className="px-1.5 py-0.5 rounded bg-white/5 text-slate-400">{outcome.grade}</span>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Personal info */}
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Personal Information</h3>
          <InfoRow label="Full Name" value={student.full_name} />
          <InfoRow label="Gender" value={student.gender !== 'not_specified' ? <span className="capitalize">{student.gender}</span> : null} />
          <InfoRow label="Birth Year" value={student.birth_year} />
          <InfoRow label="Grade Level" value={`Grade ${student.grade_level}`} />
          <InfoRow
            label="Distance to School"
            value={student.distance_to_school_km != null
              ? `${student.distance_to_school_km.toFixed(1)} km`
              : null
            }
          />
          <InfoRow
            label="Enrollment Date"
            value={new Date(student.enrollment_date).toLocaleDateString('en-GB', {
              day: 'numeric', month: 'long', year: 'numeric'
            })}
          />
        </div>

        {/* Enrollment history */}
        {enrollmentHistory.length > 0 && (
          <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
            <h3 className="text-white font-semibold text-sm mb-4">Enrollment History</h3>
            <div className="divide-y divide-white/5">
              {enrollmentHistory.map((event) => (
                <div key={event.id} className="py-3 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-white text-sm">
                      {ENROLLMENT_EVENT_LABELS[event.event_type] ?? event.event_type}
                    </p>
                    {event.grade_level != null && (
                      <p className="text-slate-500 text-xs mt-0.5">Grade {event.grade_level}</p>
                    )}
                  </div>
                  <p className="text-slate-500 text-xs shrink-0">
                    {new Date(event.event_date).toLocaleDateString('en-GB', {
                      day: 'numeric', month: 'short', year: 'numeric'
                    })}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}