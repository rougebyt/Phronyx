'use client'

import { useEffect } from 'react'

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="max-w-xl mx-auto mt-12 rounded-2xl border border-red-500/20 bg-[#0d1117] p-6 space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-white">Something went wrong</h2>
        <p className="text-slate-400 text-sm">
          {error.message || 'An unexpected error occurred while loading this page.'}
        </p>
      </div>
      <button
        type="button"
        onClick={reset}
        className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2 rounded-xl transition-colors"
      >
        Try again
      </button>
    </div>
  )
}
