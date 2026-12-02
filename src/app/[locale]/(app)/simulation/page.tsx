import { getSchoolsForSimulation, getSchoolSimulationInput } from '@/features/simulation/queries'
import { PolicySimulator } from '@/features/simulation/policy-simulator'
import { AI_ADVISORY_DISCLAIMER } from '@/config/data-mode'

interface SimulationPageProps {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ school_id?: string }>
}

export default async function SimulationPage({ params, searchParams }: SimulationPageProps) {
  const { locale } = await params
  const sp = await searchParams

  const schools = await getSchoolsForSimulation()
  const selectedSchoolId = sp.school_id ?? ''

  const simulationInput = selectedSchoolId
    ? await getSchoolSimulationInput(selectedSchoolId).catch(() => null)
    : null

  return (
    <div className="space-y-6 max-w-7xl">

      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
          Policy Simulation
        </h2>
        <p className="text-slate-500 text-sm mt-1">
          What-if analysis — project the impact of interventions before committing resources
        </p>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-3 bg-blue-500/5 border border-blue-500/15 rounded-xl px-4 py-3">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-blue-400 shrink-0 mt-0.5">
          <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
        </svg>
        <p className="text-blue-400/80 text-xs leading-relaxed">{AI_ADVISORY_DISCLAIMER.en}</p>
      </div>

      {/* School selector */}
      <form method="GET" className="flex items-center gap-3">
        <select
          name="school_id"
          defaultValue={selectedSchoolId}
          className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50 transition-all flex-1 max-w-sm"
        >
          <option value="">Select a school to simulate...</option>
          {schools.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <button
          type="submit"
          className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors"
        >
          Load School
        </button>
      </form>

      {/* Simulation UI */}
      {simulationInput ? (
        <>
          <div className="flex items-center gap-3 pb-2 border-b border-white/5">
            <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/20 flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4 text-blue-400">
                <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4"/>
              </svg>
            </div>
            <div>
              <p className="text-white font-semibold text-sm">{simulationInput.school_name}</p>
              <p className="text-slate-500 text-xs">
                {simulationInput.total_enrolled} students · {simulationInput.total_teachers} teachers
              </p>
            </div>
          </div>
          <PolicySimulator input={simulationInput} />
        </>
      ) : selectedSchoolId ? (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-10 text-center">
          <p className="text-slate-500 text-sm">Could not load simulation data for this school.</p>
          <p className="text-slate-600 text-xs mt-1">Ensure the school has aggregate feature data available.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-12 text-center">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-12 h-12 text-slate-700 mx-auto mb-4">
            <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
          </svg>
          <p className="text-slate-400 text-sm font-medium">Select a school to begin simulation</p>
          <p className="text-slate-600 text-xs mt-1 max-w-sm mx-auto">
            Choose a school above to model the projected impact of teacher redistribution,
            textbook supply, attendance outreach, and infrastructure interventions.
          </p>
        </div>
      )}
    </div>
  )
}