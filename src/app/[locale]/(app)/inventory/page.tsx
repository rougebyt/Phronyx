import Link from 'next/link'
import { getInventoryOverview } from '@/features/inventory/queries'
import { RESOURCE_TYPE_LABELS } from '@/features/inventory/queries'
import { Pagination } from '@/components/shared/pagination'

interface InventoryPageProps {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ page?: string; search?: string }>
}

export default async function InventoryPage({ params, searchParams }: InventoryPageProps) {
  const { locale } = await params
  const sp = await searchParams
  const page = parseInt(sp.page ?? '1')

  const { data: schools, count } = await getInventoryOverview({
    page,
    page_size: 20,
    search: sp.search,
  })

  const shortageCount = schools.filter((s) => s.has_shortage).length

  return (
    <div className="space-y-6 max-w-7xl">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Inventory
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Resource stock levels across {count.toLocaleString()} schools
          </p>
        </div>
      </div>

      {/* Shortage alert */}
      {shortageCount > 0 && (
        <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/20 rounded-xl px-5 py-4">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5 text-red-400 shrink-0 mt-0.5">
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
          <div>
            <p className="text-red-400 font-medium text-sm">Resource Shortage Detected</p>
            <p className="text-red-400/70 text-xs mt-0.5">
              {shortageCount} school{shortageCount > 1 ? 's' : ''} on this page have one or more resources below minimum threshold.
            </p>
          </div>
        </div>
      )}

      {/* Search */}
      <form method="GET" className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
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
        <button type="submit" className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-sm px-4 py-2.5 rounded-xl transition-all">
          Search
        </button>
      </form>

      {/* School inventory cards */}
      {schools.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
          <p className="text-slate-500 text-sm">No inventory data found.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {schools.map((school) => (
            <Link
              key={school.school_id}
              href={`/${locale}/inventory/${school.school_id}`}
              className="block rounded-2xl border border-white/5 bg-[#0d1117] p-5 hover:border-white/10 hover:bg-white/[0.02] transition-all group"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-3">
                    <p className="text-white font-medium text-sm group-hover:text-blue-400 transition-colors truncate">
                      {school.school_name}
                    </p>
                    {school.has_shortage && (
                      <span className="inline-flex items-center gap-1 bg-red-500/10 border border-red-500/20 text-red-400 text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0">
                        <div className="w-1 h-1 rounded-full bg-red-400" />
                        Shortage
                      </span>
                    )}
                  </div>

                  {school.resources.length > 0 ? (
                    <div className="flex flex-wrap gap-3">
                      {school.resources.map((r) => (
                        <div key={r.resource_type} className="flex items-center gap-2">
                          <span className="text-slate-500 text-xs">
                            {RESOURCE_TYPE_LABELS[r.resource_type] ?? r.resource_type}
                          </span>
                          <span className={`text-xs font-semibold tabular-nums ${
                            r.current_stock < 10 ? 'text-red-400' :
                            r.current_stock < 20 ? 'text-amber-400' :
                            'text-emerald-400'
                          }`}>
                            {r.current_stock}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-600 text-xs">No inventory recorded</p>
                  )}
                </div>

                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-slate-600 group-hover:text-slate-400 transition-colors shrink-0 mt-1">
                  <path d="M9 18l6-6-6-6"/>
                </svg>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Pagination
        page={page}
        page_size={20}
        total={count}
        baseUrl={`/${locale}/inventory`}
        searchParams={{ ...(sp.search && { search: sp.search }) }}
      />
    </div>
  )
}
