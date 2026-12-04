'use client'

import { useRouter } from 'next/navigation'

interface SchoolOption {
  id: string
  name: string
}

interface AttendanceClassSelectorProps {
  schools: SchoolOption[]
  selectedSchoolId: string
  selectedGrade: string
  selectedDate: string
  gradeLevels: number[]
  todayDate: string
}

export function AttendanceClassSelector({
  schools,
  selectedSchoolId,
  selectedGrade,
  selectedDate,
  gradeLevels,
  todayDate,
}: AttendanceClassSelectorProps) {
  const router = useRouter()

  function handleSchoolChange(schoolId: string) {
    const params = new URLSearchParams()
    if (schoolId) params.set('school_id', schoolId)
    if (selectedDate) params.set('date', selectedDate)
    router.push(`/attendance${params.toString() ? `?${params.toString()}` : ''}`)
  }

  return (
    <form method="GET" className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 space-y-4">
      <p className="text-white font-semibold text-sm">Select Class</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">School</label>
          <select
            name="school_id"
            value={selectedSchoolId}
            onChange={(e) => handleSchoolChange(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50 transition-all"
          >
            <option value="">Select school...</option>
            {schools.map((school) => (
              <option key={school.id} value={school.id}>{school.name}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">Grade</label>
          <select
            name="grade"
            defaultValue={selectedGrade}
            key={`${selectedSchoolId}-${selectedGrade}`}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50 transition-all disabled:opacity-40"
            disabled={gradeLevels.length === 0}
          >
            <option value="">
              {selectedSchoolId && gradeLevels.length === 0 ? 'No grades found' : 'Select grade...'}
            </option>
            {gradeLevels.map((g) => (
              <option key={g} value={String(g)}>Grade {g}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">Date</label>
          <input
            type="date"
            name="date"
            defaultValue={selectedDate}
            max={todayDate}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50 transition-all"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={!selectedSchoolId || gradeLevels.length === 0}
        className="bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/30 disabled:cursor-not-allowed text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors"
      >
        Load Class
      </button>
    </form>
  )
}
