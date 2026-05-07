'use client'

import { useActionState, useState } from 'react'
import { submitDecisionAction, type DecisionState } from './actions'
import { AI_ADVISORY_DISCLAIMER } from '@/config/data-mode'

const initial: DecisionState = { error: null, success: false }

interface DecisionFormProps {
  recommendationId: string
  locale: string
}

export function DecisionForm({ recommendationId, locale }: DecisionFormProps) {
  const [state, formAction, isPending] = useActionState(submitDecisionAction, initial)
  const [decision, setDecision] = useState<'approved' | 'overridden' | 'dismissed' | null>(null)

  if (state.success) {
    return (
      <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 space-y-2">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5 text-emerald-400">
            <path d="M20 6L9 17l-5-5"/>
          </svg>
          <p className="text-emerald-400 font-semibold text-sm">Decision recorded</p>
        </div>
        <p className="text-slate-400 text-xs">
          Your decision has been logged to the immutable audit trail. This record cannot be modified.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 space-y-5">
      <div>
        <p className="text-white font-semibold text-sm mb-1">Human Review Required</p>
        <p className="text-slate-500 text-xs leading-relaxed">{AI_ADVISORY_DISCLAIMER.en}</p>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="recommendation_id" value={recommendationId} />
        {decision && <input type="hidden" name="decision" value={decision} />}

        {/* Decision buttons */}
        <div className="space-y-2">
          <p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Your Decision</p>
          <div className="flex items-center gap-2">
            {([
              { value: 'approved',   label: 'Acknowledge & Act', color: 'emerald' },
              { value: 'overridden', label: 'Correct Assessment',  color: 'blue'    },
              { value: 'dismissed',  label: 'No Action Needed',   color: 'slate'   },
            ] as const).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDecision(opt.value)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-all ${
                  decision === opt.value
                    ? opt.color === 'emerald' ? 'bg-emerald-600 border-emerald-500 text-white' :
                      opt.color === 'blue'    ? 'bg-blue-600 border-blue-500 text-white' :
                      'bg-slate-600 border-slate-500 text-white'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200 hover:bg-white/10'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Override reason — only when overriding */}
        {decision === 'overridden' && (
          <div className="space-y-1.5">
            <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">
              Override Reason <span className="text-red-400">*</span>
            </label>
            <input
              name="override_reason"
              required
              placeholder="Explain why you are overriding this recommendation..."
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 transition-all"
            />
          </div>
        )}

        {/* Justification — always required */}
        <div className="space-y-1.5">
          <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">
            Justification <span className="text-red-400">*</span>
          </label>
          <textarea
            name="justification"
            required
            rows={3}
            placeholder="Provide your reasoning for this decision. This becomes part of the permanent audit record..."
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 transition-all resize-none"
          />
          <p className="text-slate-700 text-[10px]">Minimum 10 characters. This record is immutable once submitted.</p>
        </div>

        {state.error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
            <p className="text-red-400 text-sm">{state.error}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isPending || !decision}
          className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/30 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition-all text-sm flex items-center justify-center gap-2"
        >
          {isPending ? (
            <>
              <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
              </svg>
              Submitting...
            </>
          ) : (
            <>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>
              </svg>
              Submit Decision
            </>
          )}
        </button>
      </form>
    </div>
  )
}