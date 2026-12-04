'use client'

import { useTransition } from 'react'
import { deleteDocumentAction } from './actions'

export function DocumentDeleteButton({
  schoolId,
  filename,
}: {
  schoolId: string
  filename: string
}) {
  const [isPending, startTransition] = useTransition()

  function handleDelete() {
    if (!window.confirm(`Delete "${filename}"?`)) return
    startTransition(async () => {
      await deleteDocumentAction(schoolId, filename)
    })
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={isPending}
      className="text-slate-500 hover:text-red-400 disabled:opacity-40 text-xs transition-colors shrink-0"
    >
      {isPending ? 'Deleting...' : 'Delete'}
    </button>
  )
}
