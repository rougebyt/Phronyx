import Link from 'next/link'
import { enforcePageCapability } from '@/lib/auth/permissions'
import {
  getGovernanceSummary,
  getPendingRecommendations,
  getAuditLog,
} from '@/features/governance/queries'
import { getSchoolsForAttendance } from '@/features/attendance/queries'
import { getModelScoreMeta } from '@/features/ai-core/model-meta'
import { PendingQueueTable } from '@/features/governance/pending-queue-table'
import { DebouncedSearchInput } from '@/components/shared/debounced-search-input'
import { SchoolCombobox } from '@/components/shared/school-combobox'
import { Pagination } from '@/components/shared/pagination'
import { ExportCsvButton } from '@/components/shared/export-csv-button'
import type { GovernanceSort, TriageTier } from '@/features/governance/triage'

interface GovernancePageProps {
  searchParams: Promise<{
    tab?: string
    page?: string
    model?: string
    tier?: string
    school_id?: string
    search?: string
    sort?: string
    decision?: string
  }>
}

const DECISION_STYLES = {
  approved:   { label: 'Acknowledged & Acted', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400' },
  overridden: { label: 'Assessment Corrected',  bg: 'bg-blue-500/10',    border: 'border-blue-500/20',    text: 'text-blue-400'    },
  dismissed:  { label: 'No Action Taken',        bg: 'bg-white/5',        border: 'border-white/10',       text: 'text-slate-400'   },
}

const MODEL_LABELS: Record<string, string> = {
  dropout_indicator:       'Dropout Risk',
  school_performance:      'School Performance',
  equity_gap_analyzer:     'Equity Gap',
  resource_allocation:     'Resource Allocation',
  teacher_demand_forecast: 'Teacher Demand',
}

const VALID_TIERS: TriageTier[] = ['urgent', 'watch', 'routine']
const VALID_SORTS: GovernanceSort[] = ['urgency', 'score_desc', 'score_asc', 'newest']
const VALID_DECISIONS = ['approved', 'overridden', 'dismissed'] as const

export default async function GovernancePage({ searchParams }: GovernancePageProps) {
  await enforcePageCapability('governance:view')
  const sp = await searchParams
  const tab = sp.tab === 'audit' ? 'audit' : 'pending'
  const page = Math.max(1, parseInt(sp.page ?? '1') || 1)
  const tier = VALID_TIERS.includes(sp.tier as TriageTier) ? (sp.tier as TriageTier) : undefined
  const sort = VALID_SORTS.includes(sp.sort as GovernanceSort) ? (sp.sort as GovernanceSort) : 'urgency'
  const decision = VALID_DECISIONS.includes(sp.decision as (typeof VALID_DECISIONS)[number])
    ? (sp.decision as (typeof VALID_DECISIONS)[number])
    : undefined

  const [summary, schools, pending, auditLog] = await Promise.all([
    getGovernanceSummary(),
    tab === 'pending' ? getSchoolsForAttendance().catch(() => []) : Promise.resolve([]),
    tab === 'pending'
      ? getPendingRecommendations({
          page,
          page_size: 20,
          model: sp.model || undefined,
          tier,
          school_id: sp.school_id || undefined,
          search: sp.search || undefined,
          sort,
        })
      : Promise.resolve({ data: [], count: 0, page: 1, page_size: 20 }),
    tab === 'audit'
      ? getAuditLog({
          page,
          page_size: 20,
          decision,
          model: sp.model || undefined,
          search: sp.search || undefined,
        })
      : Promise.resolve({ data: [], count: 0, page: 1, page_size: 20 }),
  ])

  const pendingSearchParams: Record<string, string> = {
    tab: 'pending',
    ...(sp.model && { model: sp.model }),
    ...(tier && { tier }),
    ...(sp.school_id && { school_id: sp.school_id }),
    ...(sp.search && { search: sp.search }),
    ...(sort !== 'urgency' && { sort }),
  }

  const auditSearchParams: Record<string, string> = {
    tab: 'audit',
    ...(sp.model && { model: sp.model }),
    ...(decision && { decision }),
    ...(sp.search && { search: sp.search }),
  }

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
            }`}>{card.value.toLocaleString()}</p>
            <p className="text-slate-400 text-xs mt-1">{card.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-white/5 rounded-xl p-1 w-fit">
        {[
          { key: 'pending', label: `Pending Review (${summary.pending.toLocaleString()})` },
          { key: 'audit',   label: `Audit Log (${summary.total.toLocaleString()})` },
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
          {/* Clickable triage buckets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                key: 'urgent' as const,
                label: 'Urgent Priority',
                sub: '70+ risk/shortage/equity or <50 school perf',
                count: summary.urgent,
                activeClass: 'border-red-500/40 bg-red-500/15',
                textClass: 'text-red-400',
              },
              {
                key: 'watch' as const,
                label: 'Watchlist',
                sub: 'Moderate scores (50–69)',
                count: summary.watch,
                activeClass: 'border-amber-500/40 bg-amber-500/15',
                textClass: 'text-amber-400',
              },
              {
                key: 'routine' as const,
                label: 'Routine / Strong',
                sub: '<50 risk/need or 70+ school performance',
                count: summary.routine,
                activeClass: 'border-emerald-500/40 bg-emerald-500/15',
                textClass: 'text-emerald-400',
              },
            ].map((bucket) => {
              const isSelected = tier === bucket.key
              const targetHref = isSelected
                ? '/governance?tab=pending'
                : `/governance?tab=pending&tier=${bucket.key}`
              return (
                <Link
                  key={bucket.key}
                  href={targetHref}
                  className={`rounded-xl border px-4 py-3 transition-colors ${
                    isSelected
                      ? bucket.activeClass
                      : 'border-white/5 bg-[#0d1117] hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${bucket.textClass}`}>
                      {bucket.label}
                    </span>
                    <span className="text-sm font-bold tabular-nums text-white">
                      {bucket.count.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{bucket.sub}</p>
                </Link>
              )
            })}
          </div>

          {/* Pending filters */}
          <form method="GET" className="flex items-center gap-3 flex-wrap">
            <input type="hidden" name="tab" value="pending" />
            <DebouncedSearchInput
              defaultValue={sp.search ?? ''}
              placeholder="Search student or school name / EMIS..."
            />
            <SchoolCombobox
              schools={schools}
              defaultValue={sp.school_id ?? ''}
              placeholder="All Schools"
              emptyLabel="All Schools"
              autoSubmitOnSelect
              className="min-w-44"
            />
            <select
              name="model"
              defaultValue={sp.model ?? ''}
              className="bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50"
            >
              <option value="">All Models</option>
              {Object.entries(MODEL_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
            <select
              name="tier"
              defaultValue={tier ?? ''}
              className="bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50"
            >
              <option value="">All Priority Tiers</option>
              <option value="urgent">Urgent Priority</option>
              <option value="watch">Watchlist (50–69)</option>
              <option value="routine">Routine / Strong</option>
            </select>
            <select
              name="sort"
              defaultValue={sort}
              className="bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50"
            >
              <option value="urgency">Sort: Most Urgent First</option>
              <option value="score_desc">Sort: Score High &rarr; Low</option>
              <option value="score_asc">Sort: Score Low &rarr; High</option>
              <option value="newest">Sort: Newest Generated</option>
            </select>
            <button
              type="submit"
              className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-sm px-4 py-2.5 rounded-xl transition-all"
            >
              Apply
            </button>
          </form>

          {pending.data.length === 0 ? (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-10 h-10 text-slate-700 mx-auto mb-3">
                <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              <p className="text-slate-400 text-sm font-medium">No matching pending recommendations</p>
              <p className="text-slate-600 text-xs mt-1">
                Try adjusting your model, priority tier, school, or search filters.
              </p>
            </div>
          ) : (
            <PendingQueueTable rows={pending.data} />
          )}

          <Pagination
            page={page}
            page_size={20}
            total={pending.count}
            baseUrl="/governance"
            searchParams={pendingSearchParams}
          />
        </>
      )}

      {/* Audit log tab */}
      {tab === 'audit' && (
        <>
          <form method="GET" className="flex items-center gap-3 flex-wrap">
            <input type="hidden" name="tab" value="audit" />
            <DebouncedSearchInput
              defaultValue={sp.search ?? ''}
              placeholder="Search entity name or audit justification..."
            />
            <select
              name="decision"
              defaultValue={decision ?? ''}
              className="bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50"
            >
              <option value="">All Decisions</option>
              <option value="approved">Acknowledged &amp; Acted</option>
              <option value="overridden">Assessment Corrected</option>
              <option value="dismissed">No Action Taken</option>
            </select>
            <select
              name="model"
              defaultValue={sp.model ?? ''}
              className="bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-slate-300 focus:outline-none focus:border-blue-500/50"
            >
              <option value="">All Models</option>
              {Object.entries(MODEL_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
            <button
              type="submit"
              className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-sm px-4 py-2.5 rounded-xl transition-all"
            >
              Apply
            </button>
          </form>

          {auditLog.data.length === 0 ? (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
              <p className="text-slate-500 text-sm">No matching audit decisions found.</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
              <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="text-white font-semibold text-sm">Immutable Decision Audit Log</h3>
                  <span className="text-slate-500 text-xs">{auditLog.count.toLocaleString()} decisions recorded</span>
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
                  const scoreMeta = log.score != null ? getModelScoreMeta(log.model_name, log.score) : null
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
                          {log.score != null && scoreMeta && (
                            <span className={`text-xs font-medium tabular-nums ${scoreMeta.textClass}`}>
                              Score: {log.score.toFixed(0)} ({scoreMeta.bandLabel})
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
                        View original recommendation &rarr;
                      </Link>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <Pagination
            page={page}
            page_size={20}
            total={auditLog.count}
            baseUrl="/governance"
            searchParams={auditSearchParams}
          />
        </>
      )}
    </div>
  )
}
