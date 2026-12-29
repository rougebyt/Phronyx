import { enforcePageCapability } from '@/lib/auth/permissions'
import { getModelHealth, getBiasSnapshot, getDriftLogs, getModelMetrics } from '@/features/monitoring/queries'

const MODEL_LABELS: Record<string, string> = {
  dropout_indicator:       'Dropout Indicator',
  school_performance:      'School Performance',
  equity_gap_analyzer:     'Equity Gap Analyzer',
  resource_allocation:     'Resource Allocation',
  teacher_demand_forecast: 'Teacher Demand',
}

const ALGO_LABELS: Record<string, string> = {
  xgboost:                  'XGBoost',
  xgboost_regressor:        'XGBoost Regressor',
  lightgbm_regressor:       'LightGBM Regressor',
  random_forest_regressor:  'Random Forest',
  constrained_linear_regressor: 'Linear Regression',
  rule_based_index:         'Rule-Based Index',
}

const FEATURE_LABELS: Record<string, string> = {
  distance_to_school_km: 'Distance to school',
  attendance_rate_30d: 'Attendance (30 days)',
  avg_score_current_term: 'Average exam score',
  student_teacher_ratio: 'Students per teacher',
  qualified_teachers_ratio: 'Qualified teacher share',
  textbook_per_student: 'Textbooks per student',
  school_attendance_rate_30d: 'School attendance',
  has_electricity: 'Electricity',
  has_water: 'Water',
  has_latrine: 'Latrine',
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function MetricBar({ value, max = 1, color = 'blue' }: { value: number; max?: number; color?: string }) {
  const pct = Math.max(0, Math.min((value / max) * 100, 100))
  return (
    <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full ${
          color === 'green'  ? 'bg-emerald-500' :
          color === 'amber'  ? 'bg-amber-500' :
          color === 'red'    ? 'bg-red-500' : 'bg-blue-500'
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export default async function MonitoringPage() {
  await enforcePageCapability('monitoring:view')
  const [models, bias, driftLogs, modelMetrics] = await Promise.all([
    getModelHealth(),
    getBiasSnapshot(),
    getDriftLogs(),
    getModelMetrics(),
  ])

  const activeModels   = models.filter((m) => m.is_active)
  const inactiveModels = models.filter((m) => !m.is_active)

  return (
    <div className="space-y-6 max-w-7xl">

      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
          AI Monitoring
        </h2>
        <p className="text-slate-500 text-sm mt-1">
          Model health, bias detection, and drift monitoring
        </p>
      </div>

      {/* Active model health */}
      <div className="space-y-3">
        <h3 className="text-white font-semibold text-sm">Active Models</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {activeModels.map((model) => {
            const m = model.metrics ?? {}
            const isRule = model.algorithm === 'rule_based_index'
            const isRegression = model.algorithm.includes('regressor')
            const r2 = num(m.r2)
            const mae = num(m.mae)
            const bars: Array<{ label: string; value: number | null; percent: boolean }> = isRule
              ? []
              : isRegression
                ? [{ label: 'R² Score', value: r2, percent: false }]
                : [
                    { label: 'ROC AUC', value: model.roc_auc, percent: false },
                    { label: 'Precision', value: num(m.precision), percent: true },
                    { label: 'Recall', value: num(m.recall), percent: true },
                    { label: 'F1 Score', value: model.f1_score, percent: true },
                  ]
            const weights = isRule && m.weights && typeof m.weights === 'object'
              ? Object.entries(m.weights as Record<string, number>).sort((a, b) => b[1] - a[1])
              : []
            return (
              <div key={model.id} className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-white font-semibold text-sm">
                      {MODEL_LABELS[model.model_name] ?? model.model_name}
                    </p>
                    <p className="text-slate-500 text-xs mt-0.5">
                      {ALGO_LABELS[model.algorithm] ?? model.algorithm} · v{model.model_version}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2.5 py-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span className="text-emerald-400 text-[10px] font-medium">Active</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {bars.filter((bar) => bar.value !== null).map((bar) => (
                    <div key={bar.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">{bar.label}</span>
                        <span className="text-slate-300 font-medium">
                          {bar.percent ? `${(bar.value! * 100).toFixed(1)}%` : bar.value!.toFixed(2)}
                        </span>
                      </div>
                      <MetricBar value={bar.value!} color="blue" />
                    </div>
                  ))}
                  {mae !== null && (
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">Average error</span>
                      <span className="text-slate-300 font-medium">{(mae * 100).toFixed(1)} points</span>
                    </div>
                  )}
                  {weights.map(([feature, weight]) => (
                    <div key={feature} className="flex justify-between text-xs">
                      <span className="text-slate-500">{FEATURE_LABELS[feature] ?? feature.replace(/_/g, ' ')}</span>
                      <span className="text-slate-300 font-medium">{weight} pts</span>
                    </div>
                  ))}
                  {typeof m.validation === 'string' && (
                    <p className="text-slate-600 text-[11px]">Validated on {m.validation}</p>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-white/5">
                  <span>{isRule ? 'Baseline from' : 'Trained on'} {model.training_rows?.toLocaleString() ?? 'N/A'} rows · {model.training_source}</span>
                  <span>{new Date(model.training_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Bias snapshot */}
      <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-white font-semibold text-sm">Dropout Score by Gender</h3>
            <p className="text-slate-500 text-xs mt-0.5">
              Dropout Indicator - {bias.total_analyzed.toLocaleString()} students compared. Gender is not a model input.
            </p>
          </div>
          {bias.gap !== null && Math.abs(bias.gap) > 10 && (
            <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 rounded-full px-3 py-1">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-amber-400">
                <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
              </svg>
              <span className="text-amber-400 text-[10px] font-medium">Gap Detected</span>
            </div>
          )}
        </div>

        {bias.total_analyzed === 0 ? (
          <p className="text-slate-600 text-sm">No dropout scores available. Run the offline inference job first.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: `Female Students (${bias.female_count.toLocaleString()})`, value: bias.female_avg, color: 'pink', note: 'Avg dropout risk score' },
              { label: `Male Students (${bias.male_count.toLocaleString()})`,   value: bias.male_avg,   color: 'blue', note: 'Avg dropout risk score' },
              { label: 'Gender Gap', value: bias.gap, color: bias.gap !== null && Math.abs(bias.gap) > 10 ? 'amber' : 'slate', note: 'Female minus male', signed: true },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-white/5 bg-white/[0.02] p-4 text-center">
                <p className={`text-3xl font-bold tabular-nums ${
                  item.color === 'pink'  ? 'text-pink-400' :
                  item.color === 'blue'  ? 'text-blue-400' :
                  item.color === 'amber' ? 'text-amber-400' : 'text-slate-400'
                }`}>
                  {item.value !== null ? `${item.signed && item.value > 0 ? '+' : ''}${item.value}` : 'N/A'}
                </p>
                <p className="text-slate-500 text-xs mt-1">{item.label}</p>
                <p className="text-slate-700 text-[10px] mt-0.5">{item.note}</p>
              </div>
            ))}
          </div>
        )}

        {bias.gap !== null && (
          <p className="text-slate-600 text-xs">
            {Math.abs(bias.gap) > 10
              ? `⚠️ Gap of ${Math.abs(bias.gap)} points detected. Female students are scoring ${bias.gap > 0 ? 'higher' : 'lower'} risk than males. Review the underlying attendance and exam data.`
              : `✓ The ${Math.abs(bias.gap)} point difference is within the expected range.`
            }
          </p>
        )}
      </div>

      {/* Drift logs */}
      <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
          <h3 className="text-white font-semibold text-sm">Feature Drift Log</h3>
          <span className="text-slate-500 text-xs">{driftLogs.length} entries</span>
        </div>
        {driftLogs.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-slate-500 text-sm">No drift logs yet.</p>
            <p className="text-slate-600 text-xs mt-1">Run the inference pipeline to record feature PSI drift checks.</p>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {driftLogs.slice(0, 15).map((log) => (
              <div key={log.id} className="px-6 py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-slate-300 text-sm">
                    {MODEL_LABELS[(log.model_registry as { model_name?: string } | null)?.model_name ?? ''] ?? 'N/A'}
                    <span className="text-slate-600 mx-2">·</span>
                    {log.metric_name}
                  </p>
                  {log.baseline_value != null && log.observed_value != null && (
                    <p className="text-slate-600 text-xs mt-0.5">
                      Baseline: {Number(log.baseline_value).toFixed(3)} · Observed: {Number(log.observed_value).toFixed(3)}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  {log.drift_score != null && (
                    <span className={`text-xs font-medium tabular-nums ${
                      log.drift_score > 0.25 ? 'text-red-400' :
                      log.drift_score > 0.1 ? 'text-amber-400' : 'text-emerald-400'
                    }`}>
                      Drift: {Number(log.drift_score).toFixed(3)}
                    </span>
                  )}
                  {log.severity && (
                    <span className={`border text-[10px] px-2 py-0.5 rounded-full capitalize ${
                      log.severity === 'high' || log.severity === 'critical'
                        ? 'bg-red-500/10 border-red-500/20 text-red-400'
                        : log.severity === 'medium'
                        ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                        : 'bg-white/5 border-white/10 text-slate-400'
                    }`}>
                      {log.severity}
                    </span>
                  )}
                  <span className="text-slate-600 text-xs">
                    {new Date(log.detected_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Runtime inference metrics */}
      {modelMetrics.length > 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
            <h3 className="text-white font-semibold text-sm">Inference Run Metrics</h3>
            <span className="text-slate-500 text-xs">{modelMetrics.length} recent measurements</span>
          </div>
          <div className="divide-y divide-white/5">
            {modelMetrics.slice(0, 15).map((m) => (
              <div key={m.id} className="px-6 py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-300 font-medium">
                    {MODEL_LABELS[(m.model_registry as { model_name?: string } | null)?.model_name ?? ''] ?? 'N/A'}
                  </span>
                  <span className="text-slate-600 mx-2">·</span>
                  <span className="text-slate-400">{m.metric_name.replace(/_/g, ' ')}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-white font-semibold tabular-nums">
                    {Number(m.metric_value).toFixed(3)}
                  </span>
                  <span className="text-slate-600">
                    {new Date(m.measured_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inactive models */}
      {inactiveModels.length > 0 && (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
          <h3 className="text-slate-500 text-sm font-medium mb-3">Previous Model Versions</h3>
          <div className="space-y-2">
            {inactiveModels.map((model) => (
              <div key={model.id} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
                <div>
                  <span className="text-slate-500 text-sm">{MODEL_LABELS[model.model_name] ?? model.model_name}</span>
                  <span className="text-slate-700 text-xs ml-2">v{model.model_version}</span>
                </div>
                <span className="text-slate-700 text-xs">
                  Retired · {new Date(model.training_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}