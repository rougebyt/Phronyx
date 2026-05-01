import Link from 'next/link'

interface Column<T> {
  key: string
  label: string
  render: (row: T) => React.ReactNode
  width?: string
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  href?: (row: T) => string
  emptyMessage?: string
}

export function DataTable<T extends { id: string }>({
  columns,
  data,
  href,
  emptyMessage = 'No records found',
}: DataTableProps<T>) {
  if (data.length === 0) {
    return (
      <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
        <p className="text-slate-500 text-sm">{emptyMessage}</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-white/5">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="px-5 py-3.5 text-left text-xs font-medium text-slate-500 uppercase tracking-wider"
                  style={{ width: col.width }}
                >
                  {col.label}
                </th>
              ))}
              {href && <th className="px-5 py-3.5 w-10" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {data.map((row) => {
              const rowContent = (
                <>
                  {columns.map((col) => (
                    <td key={col.key} className="px-5 py-4 text-sm">
                      {col.render(row)}
                    </td>
                  ))}
                  {href && (
                    <td className="px-5 py-4">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-slate-600">
                        <path d="M9 18l6-6-6-6"/>
                      </svg>
                    </td>
                  )}
                </>
              )

              return href ? (
                <tr key={row.id} className="hover:bg-white/[0.02] transition-colors cursor-pointer group">
                  <td colSpan={columns.length + 1} className="p-0">
                    <Link href={href(row)} className="flex">
                      <table className="w-full">
                        <tbody>
                          <tr>{rowContent}</tr>
                        </tbody>
                      </table>
                    </Link>
                  </td>
                </tr>
              ) : (
                <tr key={row.id} className="hover:bg-white/[0.02] transition-colors">
                  {rowContent}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}