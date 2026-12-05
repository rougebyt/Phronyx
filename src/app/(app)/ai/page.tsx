import Link from 'next/link'
import { getAiInsightsSummary, getRecommendationsByModel } from '@/features/ai-core/queries'
import { ScoreRing } from '@/features/ai-core/confidence-badge'
import { getModelDescriptor, getModelScoreMeta } from '@/features/ai-core/model-meta'
import { AI_ADVISORY_DISCLAIMER } from '@/config/data-mode'

interface AiPageProps {

  searchParams: Promise<{ tab?: string; page?: string }>
}

const TABS = [
  { key: 'dropout',     label: 'Dropout Risk',         model: 'dropout_indicator',   entity: 'student' },
  { key: 'equity',      label: 'Equity Gap',            model: 'equity_gap_analyzer', entity: 'student' },
  { key: 'schools',     label: 'School Performance',    model: 'school_performance',  entity: 'school'  },
  { key: 'teachers',    label: 'Teacher Demand',        model: 'teacher_demand_forecast', entity: 'school' },
  { key: 'resources',   label: 'Resource Allocation',   model: 'resource_allocation', entity: 'school'  },
]

export default async function AiInsightsPage({ searchParams }: AiPageProps) {

  const sp = await searchParams
  const activeTab = sp.tab ?? 'dropout'
  const page = parseInt(sp.page ?? '1')

  const tab = TABS.find((t) => t.key === activeTab) ?? TABS[0]!
  const activeModelMeta = getModelDescriptor(tab.model)

  const [summary, recommendations] = await Promise.all([
    getAiInsightsSummary(),
    getRecommendationsByModel(tab.model, { page, page_size: 15, min_score: 0 }),
  ])

  return (
    <div className="space-y-6 max-w-7xl">

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            AI Insights
          </h2>
          <p className="text-slate-500 text-sm mt-1">Decision support insights - all advisory, human-governed</p>
        </div>
        <Link
          href={`/governance`}
          className="flex items-center gap-2 bg-blue-600/10 border border-blue-500/20 hover:bg-blue-600/20 text-blue-400 text-sm font-medium px-4 py-2.5 rounded-xl transition-all"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>
          </svg>
          Review Queue ({summary.total_pending})
        </Link>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-3 bg-blue-500/5 border border-blue-500/15 rounded-xl px-4 py-3">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-blue-400 shrink-0 mt-0.5">
          <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
        </svg>
        <p className="text-blue-400/80 text-xs leading-relaxed">{AI_ADVISORY_DISCLAIMER}</p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'High Risk Students',     value: summary.high_risk_students,    color: 'red',   icon: '⚠' },
          { label: 'Underserved Students',   value: summary.underserved_students,  color: 'amber', icon: '◎' },
          { label: 'High Priority Schools',  value: summary.high_priority_schools, color: 'amber', icon: '◈' },
          { label: 'Low Performing Schools', value: summary.low_performing_schools,color: 'slate', icon: '▽' },
        ].map((card) => (
          <div key={card.label} className={`rounded-2xl border p-4 ${
            card.color === 'red'   ? 'bg-red-500/5 border-red-500/15' :
            card.color === 'amber' ? 'bg-amber-500/5 border-amber-500/15' :
            'bg-white/[0.02] border-white/5'
          }`}>
            <p className={`text-3xl font-bold tabular-nums ${
              card.color === 'red' ? 'text-red-400' :
              card.color === 'amber' ? 'text-amber-400' : 'text-slate-400'
            }`}>{card.value}</p>
            <p className="text-slate-400 text-xs mt-1">{card.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center flex-wrap gap-1 bg-white/5 rounded-xl p-1 w-fit max-w-full">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/ai?tab=${t.key}`}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === t.key
                ? 'bg-blue-600 text-white'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {/* Active model scale legend */}
      <div className="rounded-xl border border-white/5 bg-[#0d1117] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="font-medium text-slate-200">{activeModelMeta.scoreUnitLabel}</span>
          <span className="text-slate-500"> — {activeModelMeta.scaleHint}</span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className={activeModelMeta.higherIsBetter ? 'text-emerald-400' : 'text-red-400'}>
            70–100: {activeModelMeta.bands.high}
          </span>
          <span className="text-amber-400">50–69: {activeModelMeta.bands.medium}</span>
          <span className={activeModelMeta.higherIsBetter ? 'text-red-400' : 'text-emerald-400'}>
            0–49: {activeModelMeta.bands.low}
          </span>
        </div>
      </div>

      {/* Recommendations list */}
      {recommendations.data.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
          <p className="text-slate-500 text-sm">No recommendations available for this model.</p>
          <p className="text-slate-600 text-xs mt-1">Run the inference pipeline to generate insights.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {recommendations.data.map((reco) => {
            const scoreMeta = getModelScoreMeta(tab.model, reco.score)
            return (
            <div key={reco.id} className={`rounded-2xl border p-5 ${scoreMeta.bgClass}`}>
              <div className="flex items-start gap-5">

                {/* Score ring */}
                <div className="relative shrink-0 flex items-center justify-center">
                  <ScoreRing score={reco.score} size="md" higherIsBetter={scoreMeta.higherIsBetter} />
                  <span className={`absolute text-sm font-bold tabular-nums ${scoreMeta.textClass}`}>
                    {reco.score.toFixed(0)}
                  </span>
                </div>

                {/* Entity info */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-3 flex-wrap">
                    <p className="text-white font-semibold text-sm">
                      {reco.entity_name ?? reco.entity_id.slice(0, 8)}
                    </p>
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${scoreMeta.badgeClass}`}>
                      {scoreMeta.bandLabel}
                    </span>
                    {reco.entity_meta?.grade_level && (
                      <span className="text-slate-500 text-xs">Grade {reco.entity_meta.grade_level}</span>
                    )}
                    {reco.entity_meta?.gender && reco.entity_meta.gender !== 'not_specified' && (
                      <span className="text-slate-600 text-xs capitalize">{reco.entity_meta.gender}</span>
                    )}
                    {reco.entity_meta?.school_type && (
                      <span className="text-slate-500 text-xs capitalize">{reco.entity_meta.school_type}</span>
                    )}
                  </div>

                  {/* Confidence + note */}
                  <div className="flex items-center gap-3 text-xs">
                    {reco.completeness_at_inference != null && (
                      <span className={`font-medium ${
                        reco.completeness_at_inference >= 0.75 ? 'text-emerald-400' :
                        reco.completeness_at_inference >= 0.50 ? 'text-amber-400' : 'text-red-400'
                      }`}>
                        {Math.round(reco.completeness_at_inference * 100)}% data completeness
                      </span>
                    )}
                    {reco.data_sufficiency_note && (
                      <span className="text-slate-600">· {reco.data_sufficiency_note}</span>
                    )}
                  </div>

                  {/* SHAP top driver */}
                  {reco.shap_drivers?.[0] && (
                    <p className="text-slate-500 text-xs">
                      Top factor: <span className="text-slate-300">{reco.shap_drivers[0].display_label}</span>
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="shrink-0 flex items-center gap-2">
                  <Link
                    href={`/ai/${reco.id}`}
                    className="flex items-center gap-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-medium px-3 py-2 rounded-lg transition-all"
                  >
                    Review
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3">
                      <path d="M9 18l6-6-6-6"/>
                    </svg>
                  </Link>
                </div>
              </div>
            </div>
            )
          })}
        </div>
      )}

      {/* Pagination */}
      {recommendations.count > 15 && (
        <div className="flex items-center justify-between">
          <p className="text-slate-500 text-xs">
            Showing {Math.min((page - 1) * 15 + 1, recommendations.count)}-{Math.min(page * 15, recommendations.count)} of {recommendations.count.toLocaleString()}
          </p>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={`/ai?tab=${activeTab}&page=${page - 1}`}
                className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white text-xs transition-all">
                Previous
              </Link>
            )}
            {page * 15 < recommendations.count && (
              <Link href={`/ai?tab=${activeTab}&page=${page + 1}`}
                className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white text-xs transition-all">
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}