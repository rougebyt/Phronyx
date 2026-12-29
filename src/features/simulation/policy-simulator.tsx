'use client'

import { useState } from 'react'
import { runSimulation, type SimulationInput, type SimulationOutput, type InterventionParams } from './engine'

interface SimulatorProps {
  input: SimulationInput
}

const DEFAULT_PARAMS: InterventionParams = {
  additional_teachers:      0,
  additional_textbooks:     0,
  attendance_intervention:  false,
  electricity_intervention: false,
  water_intervention:       false,
}

export function PolicySimulator({ input }: SimulatorProps) {
  const [params, setParams] = useState<InterventionParams>(DEFAULT_PARAMS)
  const [result, setResult] = useState<SimulationOutput | null>(null)

  function update(key: keyof InterventionParams, value: number | boolean) {
    const next = { ...params, [key]: value }
    setParams(next)
    const hasAnyIntervention =
      next.additional_teachers > 0 ||
      next.additional_textbooks > 0 ||
      next.attendance_intervention ||
      next.electricity_intervention ||
      next.water_intervention

    if (hasAnyIntervention) {
      setResult(runSimulation(input, next))
    } else {
      setResult(null)
    }
  }

  const deltaColor = (delta: number) =>
    delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-red-400' : 'text-slate-400'

  const deltaSign = (delta: number) => delta > 0 ? '+' : ''

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

      {/* ── Left: Controls ── */}
      <div className="space-y-5">
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-white font-semibold text-sm">Configure Interventions</p>
            <span className="text-[10px] px-2 py-0.5 rounded-full border border-white/10 bg-white/5 text-slate-400">
              {input.performance_curves ? 'Precomputed model projections' : 'Projections unavailable'}
            </span>
          </div>

          {/* Current state */}
          <div className="grid grid-cols-2 gap-3 p-3 bg-white/[0.02] rounded-xl border border-white/5">
            <div>
              <p className="text-slate-500 text-[10px] uppercase tracking-wider">Current State</p>
              <div className="mt-2 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Student/Teacher</span>
                  <span className="text-slate-300">{input.current_student_teacher_ratio != null ? `${input.current_student_teacher_ratio.toFixed(1)}:1` : 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Textbook stock</span>
                  <span className="text-slate-300">{input.current_textbook_stock}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Attendance rate</span>
                  <span className="text-slate-300">{input.current_attendance_rate != null ? `${(input.current_attendance_rate * 100).toFixed(0)}%` : 'N/A'}</span>
                </div>
              </div>
            </div>
            <div>
              <p className="text-slate-500 text-[10px] uppercase tracking-wider">AI Scores</p>
              <div className="mt-2 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Performance</span>
                  <span className={`font-medium ${
                    input.current_performance_score >= 70 ? 'text-emerald-400' :
                    input.current_performance_score >= 50 ? 'text-amber-400' : 'text-red-400'
                  }`}>{input.current_performance_score.toFixed(0)}/100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Resource Priority</span>
                  <span className={`font-medium ${
                    input.current_resource_priority_score >= 70 ? 'text-red-400' :
                    input.current_resource_priority_score >= 50 ? 'text-amber-400' : 'text-emerald-400'
                  }`}>{input.current_resource_priority_score.toFixed(0)}/100</span>
                </div>
              </div>
            </div>
          </div>
          {!input.performance_curves && !input.resource_curves && (
            <p className="text-amber-400 text-xs">
              This school has no stored projections yet. Rerun the offline training and inference jobs.
            </p>
          )}

          {/* Teacher slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="sim-teachers" className="text-slate-300 text-sm font-medium">Additional Teachers</label>
              <span className="text-blue-400 font-bold text-sm tabular-nums">+{params.additional_teachers}</span>
            </div>
            <input
              id="sim-teachers" type="range" min={0} max={20} step={1}
              value={params.additional_teachers}
              onChange={(e) => update('additional_teachers', parseInt(e.target.value))}
              className="w-full h-2 bg-white/10 rounded-full appearance-none cursor-pointer accent-blue-500"
            />
            <div className="flex justify-between text-[10px] text-slate-700">
              <span>0</span><span>5</span><span>10</span><span>15</span><span>20</span>
            </div>
          </div>

          {/* Textbooks slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="sim-textbooks" className="text-slate-300 text-sm font-medium">Additional Textbooks</label>
              <span className="text-blue-400 font-bold text-sm tabular-nums">+{params.additional_textbooks}</span>
            </div>
            <input
              id="sim-textbooks" type="range" min={0} max={500} step={25}
              value={params.additional_textbooks}
              onChange={(e) => update('additional_textbooks', parseInt(e.target.value))}
              className="w-full h-2 bg-white/10 rounded-full appearance-none cursor-pointer accent-blue-500"
            />
            <div className="flex justify-between text-[10px] text-slate-700">
              <span>0</span><span>125</span><span>250</span><span>375</span><span>500</span>
            </div>
          </div>

          {/* Toggle interventions */}
          <div className="space-y-3">
            <p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Program Interventions</p>
            {[
              { key: 'attendance_intervention' as const,  label: 'Attendance Outreach Program',   desc: 'Community engagement assumed to raise attendance by 10 points', disabled: input.current_attendance_rate == null, reason: 'No recent attendance data' },
              { key: 'electricity_intervention' as const, label: 'Connect Electricity',            desc: 'Grid or solar connection', disabled: input.has_electricity !== false, reason: input.has_electricity ? 'Already available at this school' : 'Electricity status unknown' },
              { key: 'water_intervention' as const,       label: 'Connect Water Supply',           desc: 'Borehole or pipeline', disabled: input.has_water !== false, reason: input.has_water ? 'Already available at this school' : 'Water status unknown' },
            ].map((item) => (
              <label
                key={item.key}
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                  item.disabled
                    ? 'border-white/5 bg-white/[0.01] opacity-40 cursor-not-allowed'
                    : params[item.key]
                    ? 'border-blue-500/30 bg-blue-500/10'
                    : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                }`}
              >
                <input
                  type="checkbox"
                  checked={params[item.key] as boolean}
                  disabled={item.disabled}
                  onChange={(e) => !item.disabled && update(item.key, e.target.checked)}
                  className="mt-0.5 accent-blue-500 shrink-0"
                />
                <div>
                  <p className="text-slate-200 text-sm font-medium">{item.label}</p>
                  <p className="text-slate-600 text-xs mt-0.5">
                    {item.disabled ? item.reason : item.desc}
                  </p>
                </div>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right: Results ── */}
      <div className="space-y-4">
        {!result ? (
          <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center h-full flex flex-col items-center justify-center">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-10 h-10 text-slate-700 mb-3">
              <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
            </svg>
            <p className="text-slate-500 text-sm">Adjust interventions to see projected impact</p>
            <p className="text-slate-700 text-xs mt-1">Uses projections computed in advance by the offline scoring job</p>
          </div>
        ) : (
          <>
            {/* Summary scores */}
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
              <p className="text-white font-semibold text-sm mb-4">Projected Outcome</p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  {
                    label:    'Performance Score',
                    current:  input.current_performance_score,
                    projected:result.projected_performance_score,
                    delta:    result.overall_performance_delta,
                  },
                  {
                    label:    'Resource Priority',
                    current:  input.current_resource_priority_score,
                    projected:result.projected_resource_score,
                    delta:    result.overall_resource_delta,
                    inverted: true, // lower is better for resource priority
                  },
                ].map((metric) => (
                  <div key={metric.label} className="space-y-2">
                    <p className="text-slate-500 text-xs">{metric.label}</p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-slate-500 text-lg tabular-nums line-through">
                        {metric.current.toFixed(0)}
                      </span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-slate-600">
                        <path d="M5 12h14M12 5l7 7-7 7"/>
                      </svg>
                      <span className="text-white text-2xl font-bold tabular-nums">
                        {metric.projected.toFixed(0)}
                      </span>
                    </div>
                    <span className={`text-sm font-medium ${
                      metric.inverted
                        ? deltaColor(-metric.delta)
                        : deltaColor(metric.delta)
                    }`}>
                      {deltaSign(metric.delta)}{metric.delta.toFixed(1)} points
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-slate-500 text-xs mt-4 pt-4 border-t border-white/5">{result.summary}</p>
            </div>

            {/* Individual intervention results */}
            <div className="space-y-3">
              {result.interventions.map((intervention, i) => (
                <div key={i} className="rounded-2xl border border-white/5 bg-[#0d1117] p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-white text-sm font-medium">{intervention.intervention_type}</p>
                      <p className="text-slate-500 text-xs mt-0.5">{intervention.delta_description}</p>
                    </div>
                    <div className={`text-xs font-medium px-2 py-1 rounded-lg border ${
                      intervention.confidence === 'high'   ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                      intervention.confidence === 'medium' ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' :
                      'bg-white/5 border-white/10 text-slate-500'
                    }`}>
                      {intervention.confidence} confidence
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-slate-500">{intervention.current_value}</span>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3 h-3 text-slate-600">
                      <path d="M5 12h14M12 5l7 7-7 7"/>
                    </svg>
                    <span className="text-slate-200 font-medium">{intervention.projected_value}</span>
                    <span className={`ml-auto font-medium ${deltaColor(intervention.performance_delta)}`}>
                      {deltaSign(intervention.performance_delta)}{intervention.performance_delta.toFixed(1)} pts
                    </span>
                  </div>

                  <p className="text-slate-600 text-xs leading-relaxed">{intervention.reasoning}</p>
                </div>
              ))}
            </div>

            {/* Uncertainty disclaimer */}
            <div className="rounded-xl border border-amber-500/15 bg-amber-500/5 px-4 py-3">
              <p className="text-amber-400/80 text-xs leading-relaxed">{result.uncertainty_note}</p>
            </div>
          </>
        )}
      </div>
    </div>
  )
}