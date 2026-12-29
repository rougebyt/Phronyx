'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ScoreRing } from '@/features/ai-core/confidence-badge'
import { ShapChart } from '@/features/ai-core/shap-chart'
import { DecisionForm } from '@/features/ai-core/decision-form'
import type { ShapDriver } from '@/features/ai-core/queries'

interface DrawerRecommendationPayload {
  id: string
  status: string
  score: number
  confidence: number | null
  band_low: number | null
  band_high: number | null
  data_sufficiency_note: string | null
  generated_at: string
  shap_drivers: ShapDriver[]
  model_name: string | null
  model_version: string | null
  algorithm: string | null
  scoreMeta: {
    title: string
    entityLabel: string
    higherIsBetter: boolean
    scoreUnitLabel: string
    scaleHint: string
    bandLabel: string
    textClass: string
    badgeClass: string
  }
  entity: {
    name: string
    href: string | null
    subtitle: string | null
  }
  canDecide?: boolean
  decisionLog: {
    decision: string
    justification: string
    override_reason: string | null
    decided_at: string
    user_profiles?: { full_name?: string; role?: string } | null
  } | null
}

interface QuickReviewDrawerProps {
  recommendationId: string | null
  onClose: () => void
}

export function QuickReviewDrawer({
  recommendationId,
  onClose,
}: QuickReviewDrawerProps) {
  const router = useRouter()
  const [data, setData] = useState<DrawerRecommendationPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!recommendationId) return

    const controller = new AbortController()
    let active = true

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/governance/${recommendationId}`, {
          signal: controller.signal,
        })
        if (!res.ok) {
          throw new Error('Could not load recommendation details')
        }
        const json = (await res.json()) as DrawerRecommendationPayload
        if (active) setData(json)
      } catch (err) {
        if (active && !(err instanceof DOMException && err.name === 'AbortError')) {
          setError(err instanceof Error ? err.message : 'Failed to load details')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
      controller.abort()
    }
  }, [recommendationId])

  useEffect(() => {
    if (!recommendationId) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [recommendationId, onClose])

  if (!recommendationId) return null

  function handleClose() {
    setData(null)
    onClose()
    router.refresh()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick governance review"
        className="w-full max-w-xl h-full overflow-y-auto border-l border-white/10 bg-[#080d18] p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/5 pb-4">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wider text-slate-500 font-medium">
              Quick Governance Review
            </p>
            <h3 className="text-lg font-semibold text-white truncate">
              {data?.scoreMeta.title ?? 'Loading insight...'}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/ai/${recommendationId}`}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              Full Page &rarr;
            </Link>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close review drawer"
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-400 hover:text-white"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {loading && (
          <div className="space-y-4 animate-pulse">
            <div className="h-28 rounded-2xl bg-white/5" />
            <div className="h-44 rounded-2xl bg-white/5" />
            <div className="h-52 rounded-2xl bg-white/5" />
          </div>
        )}

        {error && !loading && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {data && !loading && (
          <div className="space-y-4">
            {/* Entity summary + score */}
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 flex items-center gap-5">
              <div className="relative flex items-center justify-center shrink-0">
                <ScoreRing
                  score={data.score}
                  size="md"
                  higherIsBetter={data.scoreMeta.higherIsBetter}
                />
                <span className={`absolute text-sm font-bold tabular-nums ${data.scoreMeta.textClass}`}>
                  {data.score.toFixed(0)}
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-white font-semibold text-base truncate">{data.entity.name}</p>
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${data.scoreMeta.badgeClass}`}>
                    {data.scoreMeta.bandLabel}
                  </span>
                </div>
                {data.entity.subtitle && (
                  <p className="text-xs text-slate-400 capitalize">{data.entity.subtitle}</p>
                )}
                <p className="text-[11px] text-slate-500">{data.scoreMeta.scoreUnitLabel}</p>
                {data.confidence != null && (
                  <p className="text-[11px] text-slate-500">{Math.round(data.confidence * 100)}% data completeness</p>
                )}
                {data.entity.href && (
                  <Link
                    href={data.entity.href}
                    className="inline-block text-xs text-blue-400 hover:text-blue-300 pt-0.5"
                  >
                    Open {data.scoreMeta.entityLabel.toLowerCase()} profile &rarr;
                  </Link>
                )}
              </div>
            </div>

            {data.data_sufficiency_note && (
              <div className="rounded-xl border border-amber-500/15 bg-amber-500/5 px-4 py-2.5 text-xs text-amber-400/90">
                {data.data_sufficiency_note}
              </div>
            )}

            {/* SHAP drivers */}
            {data.shap_drivers.length > 0 && (
              <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
                <ShapChart
                  drivers={data.shap_drivers}
                  maxDrivers={5}
                  higherIsBetter={data.scoreMeta.higherIsBetter}
                  algorithm={data.algorithm}
                />
              </div>
            )}

            {/* Decision form or existing record */}
            {data.status === 'pending_review' ? (
              data.canDecide ? (
                <DecisionForm recommendationId={data.id} />
              ) : (
                <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
                  <p className="text-slate-400 text-xs">
                    Read-only audit access — your role does not include Governance decision approval/override rights.
                  </p>
                </div>
              )
            ) : data.decisionLog ? (
              <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 space-y-2">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Already Resolved ({data.decisionLog.decision})
                </p>
                <p className="text-sm text-slate-300">{data.decisionLog.justification}</p>
                {data.decisionLog.user_profiles?.full_name && (
                  <p className="text-xs text-slate-500">by {data.decisionLog.user_profiles.full_name}</p>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
