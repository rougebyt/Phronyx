'use client'

import { useCapabilities } from '@/components/auth/capabilities-context'
import { toCsv } from '@/lib/csv'

interface ExportCsvButtonProps {
  filename: string
  headers: string[]
  rows: Array<Array<unknown>>
  label?: string
}

export function ExportCsvButton({
  filename,
  headers,
  rows,
  label = 'Export CSV',
}: ExportCsvButtonProps) {
  const { has } = useCapabilities()
  if (!has('reports:export')) return null

  function handleDownload() {
    const csv = toCsv(headers, rows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={rows.length === 0}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-slate-300 hover:text-white text-xs font-medium transition-colors"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>
      </svg>
      {label}
    </button>
  )
}
