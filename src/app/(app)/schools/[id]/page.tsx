import { requireUuid } from '@/lib/route-id'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSchoolById, getSchoolStats } from '@/features/schools/queries'
import { EditSchoolModal } from '@/features/schools/edit-school-modal'
import { RecalculateQualityButton } from '@/features/schools/recalculate-quality-button'
import { enforcePageCapability } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { SchoolStatusBadge, SchoolTypeBadge, QualityBadge } from '@/components/shared/badge'

interface SchoolDetailPageProps {
  params: Promise<{ id: string }>
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
      <p className="text-2xl font-bold text-white tabular-nums">{value}</p>
      <p className="text-slate-300 text-sm mt-0.5">{label}</p>
      {sub && <p className="text-slate-600 text-xs mt-0.5">{sub}</p>}
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between py-3 border-b border-white/5 last:border-0">
      <span className="text-slate-500 text-sm">{label}</span>
      <span className="text-slate-200 text-sm text-right">{value ?? 'N/A'}</span>
    </div>
  )
}

export default async function SchoolDetailPage({ params }: SchoolDetailPageProps) {
  const { capabilities } = await enforcePageCapability('schools:view')
  const id = requireUuid((await params).id)

  const [school, stats] = await Promise.all([
    getSchoolById(id).catch(() => null),
    getSchoolStats(id),
  ])

  if (!school) notFound()
  const canEdit = hasCapability(capabilities, 'schools:edit')
  const canRecalculate = hasCapability(capabilities, 'quality:recalculate')

  return (
    <div className="space-y-6 max-w-5xl">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <Link href={`/schools`} className="text-slate-500 hover:text-slate-300 transition-colors">
          Schools
        </Link>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-slate-600">
          <path d="M9 18l6-6-6-6"/>
        </svg>
        <span className="text-slate-300">{school.name}</span>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
              {school.name}
            </h2>
            <SchoolStatusBadge status={school.operational_status} />
          </div>
          {school.alternate_name && (
            <p className="text-slate-500 text-sm">{school.alternate_name}</p>
          )}
          <div className="flex items-center gap-3">
            <SchoolTypeBadge type={school.school_type} />
            {school.emis_code && (
              <span className="text-slate-600 text-xs font-mono">{school.emis_code}</span>
            )}
          </div>
        </div>

        {/* Data quality badge */}
        {(stats?.quality_score || canRecalculate) && (
          <div className="rounded-xl border border-white/10 bg-[#0d1117] p-4 text-right">
            <p className="text-slate-500 text-xs mb-1">Data Quality</p>
            <QualityBadge score={stats?.quality_score?.composite_score ?? null} />
            {stats?.quality_score && (
              <p className="text-slate-600 text-[10px] mt-1">
                Last scored {new Date(stats.quality_score.scored_at).toLocaleDateString()}
              </p>
            )}
            {canRecalculate && <RecalculateQualityButton schoolId={school.id} />}
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap items-center gap-2">
        {canEdit && <EditSchoolModal school={school} />}
        {[
          ...(hasCapability(capabilities, 'attendance:record') || hasCapability(capabilities, 'attendance:view')
            ? [{ href: `/attendance?school_id=${school.id}`, label: hasCapability(capabilities, 'attendance:record') ? 'Record Attendance' : 'View Attendance' }]
            : []),
          ...(hasCapability(capabilities, 'inventory:view')
            ? [{ href: `/inventory/${school.id}`, label: hasCapability(capabilities, 'inventory:write') ? 'Manage Inventory' : 'View Inventory' }]
            : []),
          ...(hasCapability(capabilities, 'documents:view')
            ? [{ href: `/documents?school_id=${school.id}`, label: 'School Documents' }]
            : []),
          ...(hasCapability(capabilities, 'simulation:run')
            ? [{ href: `/simulation?school_id=${school.id}`, label: 'Run Policy Simulation' }]
            : []),
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="px-3.5 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-medium transition-colors"
          >
            {item.label}
          </Link>
        ))}
      </div>

      {/* Stats row */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Total Students" value={stats.total_students.toLocaleString()} />
          <StatCard label="Active Teachers" value={stats.total_teachers.toLocaleString()} />
          <StatCard
            label="Student/Teacher Ratio"
            value={stats.student_teacher_ratio ? `${stats.student_teacher_ratio}:1` : 'N/A'}
          />
          <StatCard
            label="Gender Parity Index"
            value={stats.gender_parity ? stats.gender_parity.toFixed(2) : 'N/A'}
            sub="Female/Male ratio"
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* School information */}
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">School Information</h3>
          <InfoRow label="Organizational Unit" value={school.organizational_units?.name} />
          <InfoRow label="Established" value={school.established_year} />
          <InfoRow label="Total Classrooms" value={school.total_classrooms} />
          <InfoRow
            label="Coordinates"
            value={
              school.latitude && school.longitude
                ? `${school.latitude.toFixed(5)}, ${school.longitude.toFixed(5)}`
                : null
            }
          />
        </div>

        {/* Facilities */}
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Facilities</h3>
          {[
            { label: 'Electricity', value: school.has_electricity },
            { label: 'Water Supply', value: school.has_water },
            { label: 'Latrine', value: school.has_latrine },
          ].map(({ label, value }) => (
            <div key={label} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
              <span className="text-slate-500 text-sm">{label}</span>
              {value === null ? (
                <span className="text-slate-600 text-xs">Unknown</span>
              ) : value ? (
                <span className="flex items-center gap-1.5 text-emerald-400 text-sm">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-3.5 h-3.5">
                    <path d="M20 6L9 17l-5-5"/>
                  </svg>
                  Available
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-red-400 text-sm">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-3.5 h-3.5">
                    <path d="M18 6L6 18M6 6l12 12"/>
                  </svg>
                  Not Available
                </span>
              )}
            </div>
          ))}

          {/* Data quality breakdown */}
          {stats?.quality_score && (
            <div className="mt-4 pt-4 border-t border-white/5 space-y-2">
              <p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Data Quality Breakdown</p>
              {[
                { label: 'Completeness', score: stats.quality_score.completeness_score },
                { label: 'Freshness', score: stats.quality_score.freshness_score },
                { label: 'Consistency', score: stats.quality_score.consistency_score },
              ].map(({ label, score }) => (
                <div key={label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">{label}</span>
                    <span className="text-slate-400">{Math.round(score * 100)}%</span>
                  </div>
                  <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${score >= 0.75 ? 'bg-emerald-500' : score >= 0.5 ? 'bg-amber-500' : 'bg-red-500'}`}
                      style={{ width: `${score * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Student gender breakdown */}
      {stats && stats.total_students > 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Enrollment Breakdown</h3>
          <div className="flex items-center gap-6">
            <div className="flex-1">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-blue-400">Male - {stats.male_students.toLocaleString()}</span>
                <span className="text-pink-400">Female - {stats.female_students.toLocaleString()}</span>
              </div>
              <div className="h-2.5 bg-white/5 rounded-full overflow-hidden flex">
                <div
                  className="h-full bg-blue-500 rounded-l-full"
                  style={{ width: `${(stats.male_students / stats.total_students) * 100}%` }}
                />
                <div
                  className="h-full bg-pink-500 rounded-r-full flex-1"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
