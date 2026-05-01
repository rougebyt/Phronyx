import Link from 'next/link'
import { getSchools } from '@/features/schools/queries'
import { SchoolStatusBadge, SchoolTypeBadge, QualityBadge } from '@/components/shared/badge'
import { Pagination } from '@/components/shared/pagination'

interface SchoolsPageProps {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ page?: string; search?: string; type?: string; status?: string }>
}

export default async function SchoolsPage({ params, searchParams }: SchoolsPageProps) {
  const { locale } = await params
  const sp = await searchParams
  const page = parseInt(sp.page ?? '1')

  const { data: schools, count } = await getSchools({
    page,
    page_size: 25,
    search: sp.search,
    school_type: sp.type,
    operational_status: sp.status,
  })

  return (
    <div className="space-y-6 max-w-7xl">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Schools
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            {count.toLocaleString()} schools in the system
          </p>
        </div>
        <button className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          Add School
        </button>
      </div>

      {/* Filters */}
      <form method="GET" className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500">
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            name="search"
            defaultValue={sp.search}
            placeholder="Search schools..."
            className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-4 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 transition-all"
          />
        </div>

        <select
          name="type"
          defaultValue={sp.type ?? ''}
          className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50 transition-all"
        >
          <option value="">All Types</option>
          <option value="primary">Primary</option>
          <option value="secondary">Secondary</option>
          <option value="preparatory">Preparatory</option>
          <option value="tvet">TVET</option>
          <option value="special_needs">Special Needs</option>
        </select>

        <select
          name="status"
          defaultValue={sp.status ?? ''}
          className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50 transition-all"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="under_construction">Under Construction</option>
          <option value="closed">Closed</option>
        </select>

        <button
          type="submit"
          className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-sm px-4 py-2.5 rounded-xl transition-all"
        >
          Filter
        </button>
      </form>

      {/* Table */}
      {schools.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
          <p className="text-slate-500 text-sm">No schools found matching your filters.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-white/5">
                  {['School', 'Type', 'Location', 'Status', 'Quality', ''].map((h) => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {schools.map((school) => (
                  <tr key={school.id} className="hover:bg-white/[0.02] transition-colors group">
                    <td className="px-5 py-4">
                      <Link href={`/${locale}/schools/${school.id}`} className="block">
                        <p className="text-white text-sm font-medium group-hover:text-blue-400 transition-colors">
                          {school.name}
                        </p>
                        {school.emis_code && (
                          <p className="text-slate-600 text-xs mt-0.5">{school.emis_code}</p>
                        )}
                      </Link>
                    </td>
                    <td className="px-5 py-4">
                      <SchoolTypeBadge type={school.school_type} />
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-slate-400 text-sm">
                        {school.administrative_zones?.name ?? '—'}
                      </p>
                      {school.latitude && school.longitude && (
                        <p className="text-slate-600 text-xs mt-0.5">
                          {school.latitude.toFixed(4)}, {school.longitude.toFixed(4)}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <SchoolStatusBadge status={school.operational_status} />
                    </td>
                    <td className="px-5 py-4">
                      {/* Quality score shown when available */}
                      <span className="text-slate-600 text-xs">—</span>
                    </td>
                    <td className="px-5 py-4">
                      <Link href={`/${locale}/schools/${school.id}`}>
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
        baseUrl={`/${locale}/schools`}
        searchParams={{ ...(sp.search && { search: sp.search }), ...(sp.type && { type: sp.type }), ...(sp.status && { status: sp.status }) }}
      />
    </div>
  )
}
