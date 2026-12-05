'use client'

import { useTransition } from 'react'
import { recalculateSchoolQualityAction } from './actions'

export function RecalculateQualityButton({ schoolId }: { schoolId: string }) {
  const [isPending, startTransition] = useTransition()

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => startTransition(async () => { await recalculateSchoolQualityAction(schoolId) })}
      className="text-[11px] text-blue-400 hover:text-blue-300 disabled:opacity-40 transition-colors mt-1.5 block ml-auto"
    >
      {isPending ? 'Recalculating...' : 'Recalculate Quality'}
    </button>
  )
}
