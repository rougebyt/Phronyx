import { requireUuid } from '@/lib/route-id'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getRecommendationById } from '@/features/ai-core/queries'
import { ShapChart } from '@/features/ai-core/shap-chart'
import { ScoreRing } from '@/features/ai-core/confidence-badge'
import { DecisionForm } from '@/features/ai-core/decision-form'
import { enforcePageCapability } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { getModelScoreMeta } from '@/features/ai-core/model-meta'
import { createClient } from '@/lib/supabase/server'
import { getDecisionReviewers } from '@/features/governance/reviewers'

interface RecommendationDetailPageProps {
  params: Promise<{ id: string }>
}

const MODEL_DESCRIPTIONS: Record<string, { title: string; description: string; entity_label: string }> = {
  dropout_indicator: {
    title:        'Dropout Risk Indicator',
    description:  'Relative dropout risk estimated from attendance patterns, exam results, and school context.',
    entity_label: 'Student',
  },
  school_performance: {
    title:        'School Performance Estimate',
    description:  'Estimated exam pass rate for this school based on staffing, attendance, and available resources.',
    entity_label: 'School',
  },
  equity_gap_analyzer: {
    title:        'Equity Gap Indicator',
    description:  'Rule-based measure of disadvantage from distance, attendance, exam results, and school facilities.',
    entity_label: 'Student',
  },
  resource_allocation: {
    title:        'Resource Allocation Priority',
    description:  'Rule-based resource need for this school from textbook stock, staffing, attendance, and facilities.',
    entity_label: 'School',
  },
  teacher_demand_forecast: {
    title:        'Teacher Demand Index',
    description:  'Rule-based teacher shortage measure from students per teacher and the share of qualified teachers.',
    entity_label: 'School',
  },
}

export default async function RecommendationDetailPage({ params }: RecommendationDetailPageProps) {
  const { capabilities } = await enforcePageCapability(['ai:view', 'governance:view'])
  const canDecide = hasCapability(capabilities, 'governance:decide')
  const id = requireUuid((await params).id)

  const reco = await getRecommendationById(id)
  if (!reco) notFound()

  const modelRegistry = reco.model_registry
  const rawOutput = (reco.raw_output ?? {}) as { probability?: number }
  const modelInfo = MODEL_DESCRIPTIONS[modelRegistry?.model_name ?? ''] ?? {
    title:        'AI Decision Support Insight',
    description:  'AI-generated insight requiring human review.',
    entity_label: 'Entity',
  }
  const scoreMeta = getModelScoreMeta(modelRegistry?.model_name, reco.score)

  // Get entity details
  const supabase = await createClient()
  let entityName = reco.entity_id
  let entityHref = null
  let entityMeta: {
    grade_level?: number
    gender?: string
    distance_to_school_km?: number | null
    school_type?: string
  } | null = null

  if (reco.entity_type === 'student') {
    const { data } = await supabase
      .from('students')
      .select('full_name, grade_level, gender, school_id, enrollment_status, distance_to_school_km')
      .eq('id', reco.entity_id)
      .single()
    if (data) {
      entityName = data.full_name
      entityHref = `/students/${reco.entity_id}`
      entityMeta = data
    }
  } else if (reco.entity_type === 'school') {
    const { data } = await supabase
      .from('schools')
      .select('name, school_type, operational_status')
      .eq('id', reco.entity_id)
      .single()
    if (data) {
      entityName = data.name
      entityHref = `/schools/${reco.entity_id}`
      entityMeta = data
    }
  }

  // Get existing decision log if resolved
  const { data: decisionLog } = await supabase
    .from('ai_decision_logs')
    .select('*')
    .eq('recommendation_id', id)
    .order('decided_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const reviewer = decisionLog
    ? (await getDecisionReviewers(supabase, [decisionLog.decided_by])).get(decisionLog.decided_by)
    : null

  const isPending = reco.status === 'pending_review'
  const statusLabel = isPending ? (reco.requires_review ? 'needs review' : 'current') : reco.status

  return (
    <div className="space-y-6 max-w-4xl">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <Link href={`/ai`} className="text-slate-500 hover:text-slate-300 transition-colors">
          AI Insights
        </Link>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-slate-600">
          <path d="M9 18l6-6-6-6"/>
        </svg>
        <span className="text-slate-300">{modelInfo.title}</span>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
              {modelInfo.title}
            </h2>
            <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${
              reco.status === 'pending_review' ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' :
              reco.status === 'approved'       ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
              reco.status === 'overridden'     ? 'bg-blue-500/10 border-blue-500/20 text-blue-400' :
              'bg-white/5 border-white/10 text-slate-500'
            }`}>
              {statusLabel}
            </span>
          </div>
          <p className="text-slate-500 text-sm">{modelInfo.description}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Score + confidence */}
        <div className="lg:col-span-1 space-y-4">
          <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 flex flex-col items-center gap-4">
            <div className="relative flex items-center justify-center">
              <ScoreRing score={reco.score} size="lg" higherIsBetter={scoreMeta.higherIsBetter} />
              <div className="absolute text-center">
                <p className={`text-3xl font-bold tabular-nums ${scoreMeta.textClass}`}>{reco.score.toFixed(0)}</p>
                <p className="text-slate-600 text-[10px]">/100</p>
              </div>
            </div>
            <div className="w-full space-y-2 text-center">
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <p className="text-slate-300 text-sm font-medium">{modelInfo.title}</p>
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${scoreMeta.badgeClass}`}>
                  {scoreMeta.bandLabel}
                </span>
              </div>
              <p className="text-slate-400 text-xs">{scoreMeta.scoreUnitLabel}</p>
              <p className="text-slate-500 text-[11px] leading-relaxed">{scoreMeta.scaleHint}</p>
              {typeof rawOutput.probability === 'number' && (
                <p className="text-slate-400 text-xs">
                  Estimated dropout probability: {(rawOutput.probability * 100).toFixed(1)}%
                </p>
              )}
              {reco.confidence_band_low != null && reco.confidence_band_high != null && (
                <p className="text-slate-600 text-xs">
                  Estimated range: {reco.confidence_band_low.toFixed(0)}-{reco.confidence_band_high.toFixed(0)}
                </p>
              )}
              {reco.completeness_at_inference != null && (
                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                  reco.completeness_at_inference >= 0.75 ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                  reco.completeness_at_inference >= 0.50 ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' :
                  'bg-red-500/10 border-red-500/20 text-red-400'
                }`}>
                  {Math.round(reco.completeness_at_inference * 100)}% data completeness
                </div>
              )}
            </div>
            {reco.data_sufficiency_note && (
              <div className="w-full bg-amber-500/5 border border-amber-500/15 rounded-xl px-3 py-2">
                <p className="text-amber-400/80 text-xs">{reco.data_sufficiency_note}</p>
              </div>
            )}
          </div>

          {/* Model info */}
          <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-4 space-y-2">
            <p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Model</p>
            <p className="text-white text-sm">{modelRegistry?.model_name}</p>
            <p className="text-slate-500 text-xs">v{modelRegistry?.model_version}</p>
            <p className="text-slate-600 text-xs capitalize">{modelRegistry?.algorithm?.replace(/_/g, ' ')}</p>
            {modelRegistry?.training_source && (
              <p className="text-slate-600 text-xs capitalize">Data source: {modelRegistry.training_source}</p>
            )}
            <p className="text-slate-700 text-xs">
              Generated {new Date(reco.generated_at).toLocaleDateString('en-GB', {
                day: 'numeric', month: 'short', year: 'numeric'
              })}
            </p>
          </div>
        </div>

        {/* Right column */}
        <div className="lg:col-span-2 space-y-4">

          {/* Entity card */}
          <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
            <div className="flex items-start justify-between mb-4">
              <p className="text-slate-500 text-xs font-medium uppercase tracking-wider">{modelInfo.entity_label}</p>
              {entityHref && (
                <Link href={entityHref} className="text-blue-400 hover:text-blue-300 text-xs transition-colors flex items-center gap-1">
                  View Profile
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3">
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                </Link>
              )}
            </div>
            <p className="text-white text-lg font-semibold">{entityName}</p>
            {entityMeta && (
              <div className="flex items-center gap-3 mt-2 text-xs text-slate-500 flex-wrap">
                {entityMeta.grade_level && <span>Grade {entityMeta.grade_level}</span>}
                {entityMeta.gender && entityMeta.gender !== 'not_specified' && (
                  <span className="capitalize">{entityMeta.gender}</span>
                )}
                {entityMeta.distance_to_school_km != null && (
                  <span>{entityMeta.distance_to_school_km.toFixed(1)} km from school</span>
                )}
                {entityMeta.school_type && (
                  <span className="capitalize">{entityMeta.school_type} school</span>
                )}
              </div>
            )}
          </div>

          {/* SHAP chart */}
          {reco.shap_drivers && reco.shap_drivers.length > 0 && (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
              <ShapChart
                drivers={reco.shap_drivers}
                maxDrivers={7}
                higherIsBetter={scoreMeta.higherIsBetter}
                algorithm={modelRegistry?.algorithm}
              />
            </div>
          )}

          {/* Decision log if resolved */}
          {decisionLog && (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 space-y-3">
              <p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Decision Record</p>
              <div className="flex items-center gap-3">
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${
                  decisionLog.decision === 'approved'   ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                  decisionLog.decision === 'overridden' ? 'bg-blue-500/10 border-blue-500/20 text-blue-400' :
                  'bg-slate-500/10 border-slate-500/20 text-slate-400'
                }`}>
                  {decisionLog.decision.charAt(0).toUpperCase() + decisionLog.decision.slice(1)}
                </span>
                <span className="text-slate-500 text-xs">
                  by {reviewer?.full_name ?? 'Unknown'} ·{' '}
                  {new Date(decisionLog.decided_at).toLocaleDateString('en-GB', {
                    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                  })}
                </span>
              </div>
              <p className="text-slate-300 text-sm">{decisionLog.justification}</p>
              {decisionLog.override_reason && (
                <p className="text-blue-400/80 text-xs">Override reason: {decisionLog.override_reason}</p>
              )}
            </div>
          )}

          {/* Governance form */}
          {isPending && (
            canDecide ? (
              <DecisionForm recommendationId={id} />
            ) : (
              <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
                <p className="text-slate-400 text-xs">
                  Advisory insight view only — your role does not hold Governance approval/override permission.
                </p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )
}