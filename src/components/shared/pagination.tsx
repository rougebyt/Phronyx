import Link from 'next/link'

interface PaginationProps {
  page: number
  page_size: number
  total: number
  baseUrl: string
  searchParams?: Record<string, string>
}

export function Pagination({ page, page_size, total, baseUrl, searchParams = {} }: PaginationProps) {
  const totalPages = Math.ceil(total / page_size)
  if (totalPages <= 1) return null

  function buildUrl(p: number) {
    const params = new URLSearchParams({ ...searchParams, page: String(p) })
    return `${baseUrl}?${params.toString()}`
  }

  return (
    <div className="flex items-center justify-between mt-4">
      <p className="text-slate-500 text-xs">
        Showing {Math.min((page - 1) * page_size + 1, total)}-{Math.min(page * page_size, total)} of {total.toLocaleString()} records
      </p>
      <div className="flex items-center gap-1">
        {page > 1 && (
          <Link
            href={buildUrl(page - 1)}
            className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 text-xs transition-all"
          >
            Previous
          </Link>
        )}
        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
          const p = Math.max(1, Math.min(page - 2, totalPages - 4)) + i
          return (
            <Link
              key={p}
              href={buildUrl(p)}
              className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                p === page
                  ? 'bg-blue-600 text-white'
                  : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {p}
            </Link>
          )
        })}
        {page < totalPages && (
          <Link
            href={buildUrl(page + 1)}
            className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 text-xs transition-all"
          >
            Next
          </Link>
        )}
      </div>
    </div>
  )
}