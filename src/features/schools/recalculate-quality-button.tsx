'use client'

import { useState, useTransition } from 'react'
import { recalculateSchoolQualityAction } from './actions'

export function RecalculateQualityButton({ schoolId }: { schoolId: string }) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <>
      <button
        type="button"
        disabled={isPending}
        onClick={() => startTransition(async () => {
          const result = await recalculateSchoolQualityAction(schoolId)
          setError(result.error)
        })}
        className="text-[11px] text-blue-400 hover:text-blue-300 disabled:opacity-40 transition-colors mt-1.5 block ml-auto"
      >
        {isPending ? 'Recalculating...' : 'Recalculate Quality'}
      </button>
      {error && <p role="alert" className="text-[11px] text-red-400 text-right mt-1">{error}</p>}
    </>
  )
}
