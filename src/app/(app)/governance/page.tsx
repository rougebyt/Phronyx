import Link from 'next/link'
import { getGovernanceSummary, getPendingRecommendations, getAuditLog } from '@/features/governance/queries'
import { getModelScoreMeta } from '@/features/ai-core/model-meta'
import { Pagination } from '@/components/shared/pagination'
import { ExportCsvButton } from '@/components/shared/export-csv-button'

interface GovernancePageProps {

  searchParams: Promise<{ tab?: string; page?: string }>
}

const DECISION_STYLES = {
  approved:   { label: 'Acknowledged & Acted', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400' },
  overridden: { label: 'Assessment Corrected',  bg: 'bg-blue-500/10',    border: 'border-blue-500/20',    text: 'text-blue-400'    },
  dismissed:  { label: 'No Action Taken',        bg: 'bg-white/5',        border: 'border-white/10',       text: 'text-slate-400'   },
}

const MODEL_LABELS: Record<string, string> = {
  dropout_indicator:    'Dropout Risk',
  school_performance:   'School Performance',
  equity_gap_analyzer:  'Equity Gap',
  resource_allocation:  'Resource Allocation',
  teacher_demand_forecast: 'Teacher Demand',
}

export default async function GovernancePage({ searchParams }: GovernancePageProps) {

  const sp = await searchParams
  const tab  = sp.tab ?? 'pending'
  const page = parseInt(sp.page ?? '1')

  const [summary, pending, auditLog] = await Promise.all([
    getGovernanceSummary(),
    tab === 'pending' ? getPendingRecommendations(page, 20) : Promise.resolve({ data: [], count: 0, page: 1, page_size: 20 }),
    tab === 'audit'   ? getAuditLog(page, 20)               : Promise.resolve({ data: [], count: 0, page: 1, page_size: 20 }),
  ])

  return (
    <div className="space-y-6 max-w-7xl">

      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
          Governance
        </h2>
        <p className="text-slate-500 text-sm mt-1">
          Human oversight of AI recommendations - all decisions are permanently audited
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Pending Review', value: summary.pending,    color: 'amber' },
          { label: 'Acknowledged',   value: summary.approved,   color: 'green' },
          { label: 'Corrected',      value: summary.overridden, color: 'blue'  },
          { label: 'No Action',      value: summary.dismissed,  color: 'slate' },
        ].map((card) => (
          <div key={card.label} className={`rounded-2xl border p-4 ${
            card.color === 'amber' ? 'bg-amber-500/5 border-amber-500/15' :
            card.color === 'green' ? 'bg-emerald-500/5 border-emerald-500/15' :
            card.color === 'blue'  ? 'bg-blue-500/5 border-blue-500/15' :
            'bg-white/[0.02] border-white/5'
          }`}>
            <p className={`text-3xl font-bold tabular-nums ${
              card.color === 'amber' ? 'text-amber-400' :
              card.color === 'green' ? 'text-emerald-400' :
              card.color === 'blue'  ? 'text-blue-400' : 'text-slate-400'
            }`}>{card.value}</p>
            <p className="text-slate-400 text-xs mt-1">{card.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-white/5 rounded-xl p-1 w-fit">
        {[
          { key: 'pending', label: `Pending Review (${summary.pending})` },
          { key: 'audit',   label: `Audit Log (${summary.total})` },
        ].map((t) => (
          <Link
            key={t.key}
            href={`/governance?tab=${t.key}`}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t.key ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {/* Pending review tab */}
      {tab === 'pending' && (
        <>
          {pending.data.length === 0 ? (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-10 h-10 text-slate-700 mx-auto mb-3">
                <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              <p className="text-slate-400 text-sm font-medium">All caught up</p>
              <p className="text-slate-600 text-xs mt-1">No pending recommendations to review.</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/5">
                    {['Insight Type', 'Entity', 'Score', 'Confidence', 'Generated', ''].map((h) => (
                      <th key={h} className="px-5 py-3.5 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {pending.data.map((reco) => (
                    <tr key={reco.id} className="hover:bg-white/[0.02] transition-colors group">
                      <td className="px-5 py-4">
                        <span className="text-slate-300 text-sm">
                          {MODEL_LABELS[reco.model_name ?? ''] ?? reco.model_name}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-white text-sm">{reco.entity_name}</p>
                        {reco.entity_grade && (
                          <p className="text-slate-600 text-xs">Grade {reco.entity_grade}</p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        {(() => {
                          const meta = getModelScoreMeta(reco.model_name, reco.score ?? 0)
                          return (
                            <div className="flex items-center gap-2">
                              <span className={`text-sm font-bold tabular-nums ${meta.textClass}`}>
                                {reco.score?.toFixed(0)}/100
                              </span>
                              <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                                {meta.bandLabel}
                              </span>
                            </div>
                          )
                        })()}
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-slate-400 text-sm">
                          {Math.round((reco.confidence ?? 0) * 100)}%
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-slate-500 text-sm">
                          {new Date(reco.generated_at).toLocaleDateString('en-GB', {
                            day: 'numeric', month: 'short'
                          })}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <Link
                          href={`/ai/${reco.id}`}
                          className="flex items-center gap-1 text-blue-400 hover:text-blue-300 text-xs font-medium transition-colors"
                        >
                          Review
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3">
                            <path d="M9 18l6-6-6-6"/>
                          </svg>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={page} page_size={20} total={pending.count}
            baseUrl={`/governance`} searchParams={{ tab: 'pending' }} />
        </>
      )}

      {/* Audit log tab */}
      {tab === 'audit' && (
        <>
          {auditLog.data.length === 0 ? (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
              <p className="text-slate-500 text-sm">No decisions recorded yet.</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
              <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="text-white font-semibold text-sm">Immutable Decision Audit Log</h3>
                  <span className="text-slate-500 text-xs">{auditLog.count} decisions recorded</span>
                </div>
                <ExportCsvButton
                  filename={`governance-audit-page-${page}.csv`}
                  headers={['Decision', 'Entity', 'Model', 'Score', 'Reviewer', 'Role', 'Decided At', 'Justification', 'Override Reason']}
                  rows={auditLog.data.map((log) => [
                    log.decision,
                    log.entity_name,
                    MODEL_LABELS[log.model_name] ?? log.model_name,
                    log.score ?? '',
                    log.decider_name,
                    log.decider_role,
                    log.decided_at,
                    log.justification,
                    log.override_reason ?? '',
                  ])}
                />
              </div>
              <div className="divide-y divide-white/5">
                {auditLog.data.map((log) => {
                  const style = DECISION_STYLES[log.decision as keyof typeof DECISION_STYLES]
                  return (
                    <div key={log.id} className="px-6 py-4 space-y-2">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${style?.bg} ${style?.border} ${style?.text}`}>
                            {style?.label}
                          </span>
                          <span className="text-slate-300 text-sm">{log.entity_name}</span>
                          <span className="text-slate-600 text-xs">
                            {MODEL_LABELS[log.model_name] ?? log.model_name}
                          </span>
                          {log.score != null && (
                            <span className={`text-xs font-medium tabular-nums ${
                              log.score >= 70 ? 'text-red-400' :
                              log.score >= 50 ? 'text-amber-400' : 'text-emerald-400'
                            }`}>
                              Score: {log.score.toFixed(0)}
                            </span>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-slate-400 text-xs">{log.decider_name}</p>
                          <p className="text-slate-600 text-[10px] capitalize">
                            {log.decider_role?.replace(/_/g, ' ')}
                          </p>
                          <p className="text-slate-700 text-[10px]">
                            {new Date(log.decided_at).toLocaleDateString('en-GB', {
                              day: 'numeric', month: 'short', year: 'numeric',
                              hour: '2-digit', minute: '2-digit'
                            })}
                          </p>
                        </div>
                      </div>
                      <p className="text-slate-400 text-sm">{log.justification}</p>
                      {log.override_reason && (
                        <p className="text-blue-400/70 text-xs">
                          Correction reason: {log.override_reason}
                        </p>
                      )}
                      <Link
                        href={`/ai/${log.recommendation_id}`}
                        className="text-slate-600 hover:text-slate-400 text-xs transition-colors"
                      >
                        View original recommendation →
                      </Link>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          <Pagination page={page} page_size={20} total={auditLog.count}
            baseUrl={`/governance`} searchParams={{ tab: 'audit' }} />
        </>
      )}
    </div>
  )
}