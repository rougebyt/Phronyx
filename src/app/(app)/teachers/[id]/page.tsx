import { requireUuid } from '@/lib/route-id'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTeacherById, getTeacherAssignmentHistory } from '@/features/teachers/queries'
import { getActiveSchoolOptions } from '@/features/schools/queries'
import { EditTeacherModal } from '@/features/teachers/edit-teacher-modal'
import { enforcePageCapability } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { Badge } from '@/components/shared/badge'

interface TeacherDetailPageProps {
  params: Promise<{ id: string }>
}

const QUAL_LABELS: Record<string, string> = {
  certificate: 'Certificate', diploma: 'Diploma',
  degree: 'Degree', masters: 'Masters', phd: 'PhD',
}
const QUAL_VARIANTS: Record<string, 'slate' | 'blue' | 'violet' | 'amber'> = {
  certificate: 'slate', diploma: 'blue',
  degree: 'blue', masters: 'violet', phd: 'amber',
}
const STATUS_VARIANTS: Record<string, 'green' | 'blue' | 'amber' | 'slate' | 'red'> = {
  permanent: 'green', contract: 'blue',
  volunteer: 'amber', on_leave: 'slate', terminated: 'red',
}
const ASSIGNMENT_LABELS: Record<string, string> = {
  primary_assignment: 'Primary Assignment',
  transfer: 'Transfer',
  temporary_deployment: 'Temporary Deployment',
  return: 'Return',
  resignation: 'Resignation',
  termination: 'Termination',
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between py-3 border-b border-white/5 last:border-0">
      <span className="text-slate-500 text-sm">{label}</span>
      <span className="text-slate-200 text-sm text-right">{value ?? 'N/A'}</span>
    </div>
  )
}

export default async function TeacherDetailPage({ params }: TeacherDetailPageProps) {
  const id = requireUuid((await params).id)

  const { capabilities } = await enforcePageCapability('teachers:view')
  const canEdit = hasCapability(capabilities, 'teachers:write')

  const [teacher, history, schools] = await Promise.all([
    getTeacherById(id).catch(() => null),
    getTeacherAssignmentHistory(id),
    canEdit ? getActiveSchoolOptions() : Promise.resolve([]),
  ])

  if (!teacher) notFound()

  return (
    <div className="space-y-6 max-w-5xl">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <Link href={`/teachers`} className="text-slate-500 hover:text-slate-300 transition-colors">
          Teachers
        </Link>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-slate-600">
          <path d="M9 18l6-6-6-6"/>
        </svg>
        <span className="text-slate-300">{teacher.full_name}</span>
      </div>

      {/* Header */}
      <div className="flex items-start gap-5">
        <div className="w-16 h-16 rounded-2xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center shrink-0">
          <span className="text-blue-400 text-2xl font-bold">
            {teacher.full_name.charAt(0).toUpperCase()}
          </span>
        </div>
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
              {teacher.full_name}
            </h2>
            <Badge
              label={teacher.employment_status.replace('_', ' ')}
              variant={STATUS_VARIANTS[teacher.employment_status] ?? 'slate'}
            />
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <Badge
              label={QUAL_LABELS[teacher.qualification_level] ?? teacher.qualification_level}
              variant={QUAL_VARIANTS[teacher.qualification_level] ?? 'slate'}
            />
            <span className="text-slate-500 text-sm">{teacher.subject_specialization}</span>
            {teacher.gender !== 'not_specified' && (
              <span className="text-slate-600 text-sm capitalize">{teacher.gender}</span>
            )}
          </div>
          {teacher.schools && (
            <Link href={`/schools/${teacher.schools.id}`} className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300 text-sm transition-colors">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
                <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4"/>
              </svg>
              {teacher.schools.name}
            </Link>
          )}
        </div>
        {canEdit && (
          <div className="shrink-0">
            <EditTeacherModal teacher={teacher} schools={schools} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Personal info */}
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Personal Information</h3>
          <InfoRow label="Full Name" value={teacher.full_name} />
          <InfoRow label="Gender" value={teacher.gender !== 'not_specified' ? <span className="capitalize">{teacher.gender}</span> : null} />
          <InfoRow label="Birth Year" value={teacher.birth_year} />
          <InfoRow label="Years of Experience" value={teacher.years_of_experience != null ? `${teacher.years_of_experience} years` : null} />
        </div>

        {/* Professional info */}
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Professional Information</h3>
          <InfoRow
            label="Qualification"
            value={<Badge label={QUAL_LABELS[teacher.qualification_level] ?? teacher.qualification_level} variant={QUAL_VARIANTS[teacher.qualification_level] ?? 'slate'} />}
          />
          <InfoRow label="Primary Subject" value={teacher.subject_specialization} />
          <InfoRow
            label="Secondary Subjects"
            value={teacher.secondary_subjects && teacher.secondary_subjects.length > 0
              ? teacher.secondary_subjects.join(', ')
              : null
            }
          />
          <InfoRow
            label="Employment Status"
            value={<Badge label={teacher.employment_status.replace('_', ' ')} variant={STATUS_VARIANTS[teacher.employment_status] ?? 'slate'} />}
          />
        </div>
      </div>

      {/* Assignment history */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Assignment History</h3>
          <div className="space-y-0 divide-y divide-white/5">
            {history.map((event) => (
              <div key={event.id} className="py-3 flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-white text-sm font-medium">
                      {(event.schools as { name?: string } | null)?.name ?? 'N/A'}
                    </span>
                    <Badge label={ASSIGNMENT_LABELS[event.assignment_type ?? ''] ?? event.assignment_type ?? 'Assignment'} variant="slate" />
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-slate-400 text-xs">
                    {new Date(event.effective_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                  {event.end_date && (
                    <p className="text-slate-600 text-xs">
                      to {new Date(event.end_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  )}
                  {!event.end_date && (
                    <p className="text-emerald-500 text-xs">Current</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}