import Link from 'next/link'
import { getTeachers } from '@/features/teachers/queries'
import { getSchoolsForAttendance } from '@/features/attendance/queries'
import { AddTeacherModal } from '@/features/teachers/add-teacher-modal'
import { enforcePageCapability } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { Badge } from '@/components/shared/badge'
import { DebouncedSearchInput } from '@/components/shared/debounced-search-input'
import { SchoolCombobox } from '@/components/shared/school-combobox'
import { Pagination } from '@/components/shared/pagination'

interface TeachersPageProps {

  searchParams: Promise<{
    page?: string
    search?: string
    qualification?: string
    status?: string
    school_id?: string
  }>
}

const QUAL_LABELS: Record<string, string> = {
  certificate: 'Certificate',
  diploma:     'Diploma',
  degree:      'Degree',
  masters:     'Masters',
  phd:         'PhD',
}

const QUAL_VARIANTS: Record<string, 'slate' | 'blue' | 'violet' | 'amber' | 'green'> = {
  certificate: 'slate',
  diploma:     'blue',
  degree:      'blue',
  masters:     'violet',
  phd:         'amber',
}

const STATUS_VARIANTS: Record<string, 'green' | 'blue' | 'amber' | 'slate' | 'red'> = {
  permanent:  'green',
  contract:   'blue',
  volunteer:  'amber',
  on_leave:   'slate',
  terminated: 'red',
}

export default async function TeachersPage({ searchParams }: TeachersPageProps) {
  const { capabilities } = await enforcePageCapability('teachers:view')
  const sp = await searchParams
  const page = parseInt(sp.page ?? '1')
  const canCreate = hasCapability(capabilities, 'teachers:write')

  const [{ data: teachers, count }, schools] = await Promise.all([
    getTeachers({
      page,
      page_size: 25,
      search: sp.search,
      qualification_level: sp.qualification,
      employment_status: sp.status,
      school_id: sp.school_id,
    }),
    canCreate || true ? getSchoolsForAttendance().catch(() => []) : Promise.resolve([]),
  ])

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Teachers
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            {count.toLocaleString()} active teachers in the system
          </p>
        </div>
        {canCreate && <AddTeacherModal schools={schools} />}
      </div>

      <form method="GET" className="flex items-center gap-3 flex-wrap">
        <DebouncedSearchInput
          defaultValue={sp.search ?? ''}
          placeholder="Search teachers by name or subject..."
        />
        <SchoolCombobox
          schools={schools}
          defaultValue={sp.school_id ?? ''}
          placeholder="All Schools"
          emptyLabel="All Schools"
          autoSubmitOnSelect
          className="min-w-44"
        />
        <select name="qualification" defaultValue={sp.qualification ?? ''} className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50 transition-all">
          <option value="">All Qualifications</option>
          <option value="certificate">Certificate</option>
          <option value="diploma">Diploma</option>
          <option value="degree">Degree</option>
          <option value="masters">Masters</option>
          <option value="phd">PhD</option>
        </select>
        <select name="status" defaultValue={sp.status ?? ''} className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50 transition-all">
          <option value="">All Statuses</option>
          <option value="permanent">Permanent</option>
          <option value="contract">Contract</option>
          <option value="volunteer">Volunteer</option>
          <option value="on_leave">On Leave</option>
        </select>
        <button type="submit" className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-sm px-4 py-2.5 rounded-xl transition-all">
          Filter
        </button>
      </form>

      {teachers.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
          <p className="text-slate-500 text-sm">No teachers found matching your filters.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-white/5">
                  {['Teacher', 'School', 'Specialization', 'Qualification', 'Status', ''].map((h) => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {teachers.map((teacher) => (
                  <tr key={teacher.id} className="hover:bg-white/[0.02] transition-colors group">
                    <td className="px-5 py-4">
                      <Link href={`/teachers/${teacher.id}`} className="block">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                            <span className="text-slate-400 text-xs font-medium">
                              {teacher.full_name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div>
                            <p className="text-white text-sm font-medium group-hover:text-blue-400 transition-colors">{teacher.full_name}</p>
                            <p className="text-slate-600 text-xs capitalize mt-0.5">
                              {teacher.gender !== 'not_specified' ? teacher.gender : 'N/A'}
                              {teacher.years_of_experience != null ? ` · ${teacher.years_of_experience}yr exp` : ''}
                            </p>
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-5 py-4">
                      {teacher.schools ? (
                        <Link href={`/schools/${teacher.schools.id}`}>
                          <p className="text-slate-300 text-sm hover:text-blue-400 transition-colors">{teacher.schools.name}</p>
                        </Link>
                      ) : (
                        <span className="text-slate-600 text-sm">-</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-slate-400 text-sm">{teacher.subject_specialization}</p>
                      {teacher.secondary_subjects && teacher.secondary_subjects.length > 0 && (
                        <p className="text-slate-600 text-xs mt-0.5">+{teacher.secondary_subjects.length} more</p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <Badge label={QUAL_LABELS[teacher.qualification_level] ?? teacher.qualification_level} variant={QUAL_VARIANTS[teacher.qualification_level] ?? 'slate'} />
                    </td>
                    <td className="px-5 py-4">
                      <Badge label={teacher.employment_status.replace('_', ' ')} variant={STATUS_VARIANTS[teacher.employment_status] ?? 'slate'} />
                    </td>
                    <td className="px-5 py-4">
                      <Link href={`/teachers/${teacher.id}`}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-slate-600 group-hover:text-slate-400 transition-colors">
                          <path d="M9 18l6-6-6-6"/>
                        </svg>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination
        page={page}
        page_size={25}
        total={count}
        baseUrl={`/teachers`}
        searchParams={{
          ...(sp.search && { search: sp.search }),
          ...(sp.qualification && { qualification: sp.qualification }),
          ...(sp.status && { status: sp.status }),
          ...(sp.school_id && { school_id: sp.school_id }),
        }}
      />
    </div>
  )
}