'use client'

import { useActionState, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCapabilities } from '@/components/auth/capabilities-context'
import { getModelScoreMeta } from '@/features/ai-core/model-meta'
import {
  submitBatchDecisionAction,
  type BatchDecisionState,
} from './actions'
import { isBatchTriageAllowed, type BatchDecisionChoice } from './triage'
import type { PendingRecommendationRow } from './queries'
import { QuickReviewDrawer } from './quick-review-drawer'

interface PendingQueueTableProps {
  rows: PendingRecommendationRow[]
}

const INITIAL_BATCH_STATE: BatchDecisionState = {
  error: null,
  success: false,
  processedCount: 0,
}

export function PendingQueueTable({ rows }: PendingQueueTableProps) {
  const router = useRouter()
  const { has } = useCapabilities()
  const canDecide = has('governance:decide')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [batchDecision, setBatchDecision] = useState<BatchDecisionChoice>('dismissed')
  const [drawerId, setDrawerId] = useState<string | null>(null)

  const [batchState, batchFormAction, isBatchPending] = useActionState(
    submitBatchDecisionAction,
    INITIAL_BATCH_STATE
  )

  const eligibleRowIds = useMemo(
    () =>
      rows
        .filter((r) => isBatchTriageAllowed(r.model_name, r.score, batchDecision))
        .map((r) => r.id),
    [rows, batchDecision]
  )

  // Clear selection and refresh server rows once batch succeeds
  useEffect(() => {
    if (!batchState.success) return
    router.refresh()
  }, [batchState.success, router])

  const rowIdSet = useMemo(() => new Set(eligibleRowIds), [eligibleRowIds])
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => rowIdSet.has(id)),
    [selectedIds, rowIdSet]
  )
  const allEligibleSelected =
    eligibleRowIds.length > 0 && activeSelectedIds.length === eligibleRowIds.length

  function toggleRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  function toggleAllEligible() {
    if (allEligibleSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(eligibleRowIds)
    }
  }

  return (
    <div className="space-y-4">
      {/* Batch triage control bar (hidden for read-only audit access) */}
      {canDecide && (
      <form
        action={batchFormAction}
        className="rounded-2xl border border-white/5 bg-[#0d1117] px-5 py-4 space-y-3"
      >
        <input
          type="hidden"
          name="recommendation_ids"
          value={JSON.stringify(activeSelectedIds)}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-slate-200">
              Batch Triage ({activeSelectedIds.length} selected)
            </p>
            <p className="text-[11px] text-slate-500">
              Non-urgent Watch &amp; Routine items can be triaged in batch. Urgent items (70+ risk/shortage/equity or &lt;50 school performance) require individual SHAP review.
            </p>
          </div>
          {eligibleRowIds.length > 0 && (
            <button
              type="button"
              onClick={toggleAllEligible}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              {allEligibleSelected
                ? 'Clear selection'
                : `Select ${eligibleRowIds.length} eligible on page`}
            </button>
          )}
        </div>

        {activeSelectedIds.length > 0 && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 border-t border-white/5">
            <select
              name="decision"
              value={batchDecision}
              onChange={(e) => setBatchDecision(e.target.value as BatchDecisionChoice)}
              className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500/50"
            >
              <option value="dismissed">No Action Needed</option>
              <option value="approved">Acknowledge &amp; Act</option>
            </select>
            <input
              name="justification"
              required
              minLength={10}
              placeholder="Audit justification for batch decision (min 10 chars)..."
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50"
            />
            <button
              type="submit"
              disabled={isBatchPending}
              className="rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white transition-colors shrink-0"
            >
              {isBatchPending
                ? 'Logging decisions...'
                : `Apply to ${activeSelectedIds.length} item${activeSelectedIds.length === 1 ? '' : 's'}`}
            </button>
          </div>
        )}

        {batchState.error && (
          <p className="text-xs text-red-400">{batchState.error}</p>
        )}
        {batchState.success && (
          <p className="text-xs text-emerald-400">
            Logged {batchState.processedCount} batch decision{batchState.processedCount === 1 ? '' : 's'} to the immutable audit trail.
          </p>
        )}
      </form>
      )}

      {/* Queue table */}
      <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead>
            <tr className="border-b border-white/5">
              {canDecide && (
              <th className="pl-5 pr-2 py-3.5 w-10 text-left">
                <input
                  type="checkbox"
                  checked={allEligibleSelected}
                  onChange={toggleAllEligible}
                  disabled={eligibleRowIds.length === 0}
                  aria-label="Select all eligible rows on page"
                  className="rounded border-white/20 bg-white/5 accent-blue-500 disabled:opacity-30"
                />
              </th>
              )}
              {['Insight Type', 'Entity', 'Score', 'Confidence', 'Generated', ''].map((h) => (
                <th
                  key={h}
                  className="px-4 py-3.5 text-left text-xs font-medium text-slate-500 uppercase tracking-wider"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {rows.map((reco) => {
              const meta = getModelScoreMeta(reco.model_name, reco.score ?? 0)
              const eligible = isBatchTriageAllowed(reco.model_name, reco.score, batchDecision)
              const checked = activeSelectedIds.includes(reco.id)

              return (
                <tr key={reco.id} className="hover:bg-white/[0.02] transition-colors group">
                  {canDecide && (
                  <td className="pl-5 pr-2 py-4">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!eligible}
                      onChange={() => toggleRow(reco.id)}
                      title={
                        eligible
                          ? 'Select for batch triage'
                          : 'Urgent items require individual SHAP review'
                      }
                      aria-label={`Select ${reco.entity_name}`}
                      className="rounded border-white/20 bg-white/5 accent-blue-500 disabled:opacity-25 disabled:cursor-not-allowed"
                    />
                  </td>
                  )}
                  <td className="px-4 py-4">
                    <span className="text-slate-300 text-sm">{meta.shortLabel}</span>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-white text-sm">{reco.entity_name}</p>
                    {reco.entity_grade != null && (
                      <p className="text-slate-600 text-xs">Grade {reco.entity_grade}</p>
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold tabular-nums ${meta.textClass}`}>
                        {reco.score?.toFixed(0)}/100
                      </span>
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                        {meta.bandLabel}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <span className="text-slate-400 text-sm">
                      {Math.round((reco.completeness_at_inference ?? reco.confidence ?? 0) * 100)}%
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <span className="text-slate-500 text-sm">
                      {new Date(reco.generated_at).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setDrawerId(reco.id)}
                        className="rounded-lg border border-blue-500/20 bg-blue-500/10 px-2.5 py-1.5 text-xs font-medium text-blue-400 hover:bg-blue-500/20 transition-colors"
                      >
                        Quick Review
                      </button>
                      <Link
                        href={`/ai/${reco.id}`}
                        title="Open full review page"
                        className="text-slate-500 hover:text-slate-300 text-xs transition-colors"
                      >
                        &rarr;
                      </Link>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <QuickReviewDrawer
        recommendationId={drawerId}
        onClose={() => setDrawerId(null)}
      />
    </div>
  )
}
