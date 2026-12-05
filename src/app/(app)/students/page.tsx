import Link from 'next/link'
import { getStudents } from '@/features/students/queries'
import { getSchoolsForAttendance } from '@/features/attendance/queries'
import { AddStudentModal } from '@/features/students/add-student-modal'
import { BulkImportStudentsModal } from '@/features/students/bulk-import-modal'
import { getCurrentUserRole } from '@/lib/auth/permissions'
import { Badge } from '@/components/shared/badge'
import { Pagination } from '@/components/shared/pagination'

interface StudentsPageProps {

  searchParams: Promise<{
    page?: string
    search?: string
    gender?: string
    status?: string
    grade?: string
  }>
}

const STATUS_VARIANTS: Record<string, 'green' | 'blue' | 'amber' | 'slate' | 'red' | 'violet'> = {
  enrolled:        'green',
  transferred_in:  'blue',
  transferred_out: 'slate',
  dropped_out:     'red',
  graduated:       'violet',
  deceased:        'slate',
}

const STATUS_LABELS: Record<string, string> = {
  enrolled:        'Enrolled',
  transferred_in:  'Transferred In',
  transferred_out: 'Transferred Out',
  dropped_out:     'Dropped Out',
  graduated:       'Graduated',
  deceased:        'Deceased',
}

export default async function StudentsPage({ searchParams }: StudentsPageProps) {

  const sp = await searchParams
  const page = parseInt(sp.page ?? '1')

  const [{ data: students, count }, schools, role] = await Promise.all([
    getStudents({
      page,
      page_size: 25,
      search: sp.search,
      gender: sp.gender,
      enrollment_status: sp.status,
      grade_level: sp.grade,
    }),
    getSchoolsForAttendance().catch(() => []),
    getCurrentUserRole(),
  ])

  const canCreate =
    role === 'super_admin' ||
    role === 'organization_admin' ||
    role === 'unit_admin' ||
    role === 'institution_admin'
  const today = new Date().toISOString().split('T')[0]!

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Students
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            {count.toLocaleString()} students
          </p>
        </div>
        {canCreate && (
          <div className="flex items-center gap-2">
            <BulkImportStudentsModal schools={schools} defaultDate={today} />
            <AddStudentModal schools={schools} defaultDate={today} />
          </div>
        )}
      </div>

      <form method="GET" className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500">
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            name="search"
            defaultValue={sp.search}
            placeholder="Search students..."
            className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-4 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 transition-all"
          />
        </div>
        <select name="grade" defaultValue={sp.grade ?? ''} className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50 transition-all">
          <option value="">All Grades</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
            <option key={g} value={String(g)}>Grade {g}</option>
          ))}
        </select>
        <select name="gender" defaultValue={sp.gender ?? ''} className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50 transition-all">
          <option value="">All Genders</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
        </select>
        <select name="status" defaultValue={sp.status ?? ''} className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50 transition-all">
          <option value="">Enrolled Only</option>
          <option value="enrolled">Enrolled</option>
          <option value="transferred_out">Transferred Out</option>
          <option value="dropped_out">Dropped Out</option>
          <option value="graduated">Graduated</option>
        </select>
        <button type="submit" className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-sm px-4 py-2.5 rounded-xl transition-all">
          Filter
        </button>
      </form>

      {students.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
          <p className="text-slate-500 text-sm">No students found matching your filters.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-white/5">
                  {['Student', 'School', 'Grade', 'Gender', 'Distance', 'Status', ''].map((h) => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {students.map((student) => (
                  <tr key={student.id} className="hover:bg-white/[0.02] transition-colors group">
                    <td className="px-5 py-4">
                      <Link href={`/students/${student.id}`} className="block">
                        <div className="flex items-center gap-3">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-medium ${
                            student.gender === 'female'
                              ? 'bg-pink-500/10 border border-pink-500/20 text-pink-400'
                              : 'bg-blue-500/10 border border-blue-500/20 text-blue-400'
                          }`}>
                            {student.full_name.charAt(0).toUpperCase()}
                          </div>
                          <p className="text-white text-sm font-medium group-hover:text-blue-400 transition-colors">
                            {student.full_name}
                          </p>
                        </div>
                      </Link>
                    </td>
                    <td className="px-5 py-4">
                      {student.schools ? (
                        <Link href={`/schools/${student.schools.id}`}>
                          <p className="text-slate-300 text-sm hover:text-blue-400 transition-colors">{student.schools.name}</p>
                        </Link>
                      ) : (
                        <span className="text-slate-600 text-sm">-</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span className="text-slate-300 text-sm">Grade {student.grade_level}</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="text-slate-400 text-sm capitalize">
                        {student.gender !== 'not_specified' ? student.gender : 'N/A'}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {student.distance_to_school_km != null ? (
                        <span className={`text-sm ${student.distance_to_school_km > 5 ? 'text-amber-400' : 'text-slate-400'}`}>
                          {student.distance_to_school_km.toFixed(1)} km
                        </span>
                      ) : (
                        <span className="text-slate-600 text-sm">-</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <Badge
                        label={STATUS_LABELS[student.enrollment_status] ?? student.enrollment_status}
                        variant={STATUS_VARIANTS[student.enrollment_status] ?? 'slate'}
                      />
                    </td>
                    <td className="px-5 py-4">
                      <Link href={`/students/${student.id}`}>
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
        baseUrl={`/students`}
        searchParams={{
          ...(sp.search && { search: sp.search }),
          ...(sp.gender && { gender: sp.gender }),
          ...(sp.status && { status: sp.status }),
          ...(sp.grade && { grade: sp.grade }),
        }}
      />
    </div>
  )
}