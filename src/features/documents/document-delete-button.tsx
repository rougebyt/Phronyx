'use client'

import { useState, useTransition } from 'react'
import { deleteDocumentAction } from './actions'

export function DocumentDeleteButton({
  schoolId,
  filename,
}: {
  schoolId: string
  filename: string
}) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleDelete() {
    if (!window.confirm(`Delete "${filename}"?`)) return
    startTransition(async () => {
      const result = await deleteDocumentAction(schoolId, filename)
      setError(result.error)
    })
  }

  return (
    <span className="flex items-center gap-2 shrink-0">
      {error && <span role="alert" className="text-red-400 text-xs">{error}</span>}
      <button
        type="button"
        onClick={handleDelete}
        disabled={isPending}
        className="text-slate-500 hover:text-red-400 disabled:opacity-40 text-xs transition-colors"
      >
        {isPending ? 'Deleting...' : 'Delete'}
      </button>
    </span>
  )
}
