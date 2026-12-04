import { createClient } from '@/lib/supabase/server'
import { DATA_MODE, DATA_MODE_LABEL } from '@/config/data-mode'

async function getAllStudentGenderRows(supabase: Awaited<ReturnType<typeof createClient>>) {
  const rows: Array<{ gender: string }> = []
  const pageSize = 500
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('students')
      .select('gender')
      .eq('data_mode', DATA_MODE)
      .range(from, from + pageSize - 1)

    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) return rows
  }
}

async function getAllRecommendationStatuses(supabase: Awaited<ReturnType<typeof createClient>>) {
  const rows: Array<{ status: string }> = []
  const pageSize = 500
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('ai_recommendations')
      .select('status')
      .eq('data_mode', DATA_MODE)
      .range(from, from + pageSize - 1)

    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) return rows
  }
}

export default async function AnalyticsPage() {
  const supabase = await createClient()

  const [schools, teachers, students, recommendationRows] = await Promise.all([
    supabase.from('schools').select('id, school_type, operational_status', { count: 'exact' }).eq('data_mode', DATA_MODE),
    supabase.from('teachers').select('id, gender, qualification_level', { count: 'exact' }).eq('data_mode', DATA_MODE),
    getAllStudentGenderRows(supabase),
    getAllRecommendationStatuses(supabase),
  ])

  const genderCounts = (rows: Array<{ gender: string }>) => ({
    female: rows.filter((row) => row.gender === 'female').length,
    male: rows.filter((row) => row.gender === 'male').length,
    notSpecified: rows.filter((row) => row.gender === 'not_specified').length,
  })

  const studentGender = genderCounts(students)
  const teacherGender = genderCounts((teachers.data ?? []) as Array<{ gender: string }>)

  return (
    <div className="space-y-6 max-w-7xl">
      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>Analytics</h2>
        <p className="text-slate-500 text-sm mt-1">Cross-module summary for {DATA_MODE_LABEL[DATA_MODE]}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          ['Schools', schools.count ?? 0, 'Institutions in the selected data mode'],
          ['Teachers', teachers.count ?? 0, 'Teachers in the selected data mode'],
          ['Students', students.length, 'Student records in the selected data mode'],
          ['AI recommendations', recommendationRows.length, 'Advisory records in the selected data mode'],
        ].map(([label, value, description]) => (
          <div key={String(label)} className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
            <p className="text-3xl font-bold text-white tabular-nums">{value}</p>
            <p className="text-slate-300 text-sm font-medium mt-1">{label}</p>
            <p className="text-slate-600 text-xs mt-1">{description}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Student gender</h3>
          <div className="space-y-3">
            {[['Female', studentGender.female], ['Male', studentGender.male], ['Not specified', studentGender.notSpecified]].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between text-sm">
                <span className="text-slate-400">{label}</span><span className="text-white font-medium">{value}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Teacher gender</h3>
          <div className="space-y-3">
            {[['Female', teacherGender.female], ['Male', teacherGender.male], ['Not specified', teacherGender.notSpecified]].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between text-sm">
                <span className="text-slate-400">{label}</span><span className="text-white font-medium">{value}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Recommendation status</h3>
          <div className="space-y-3">
            {['pending_review', 'approved', 'overridden', 'dismissed', 'expired'].map((status) => (
              <div key={status} className="flex items-center justify-between text-sm">
                <span className="text-slate-400 capitalize">{status.replace('_', ' ')}</span>
                <span className="text-white font-medium">{recommendationRows.filter((row) => row.status === status).length}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
