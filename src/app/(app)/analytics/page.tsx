import { enforcePageCapability } from '@/lib/auth/permissions'
import { DATA_MODE, DATA_MODE_LABEL } from '@/config/data-mode'
import { getAnalyticsReportData } from '@/features/analytics/queries'
import { AnalyticsCharts } from '@/features/analytics/analytics-charts'

export default async function AnalyticsPage() {
  await enforcePageCapability('analytics:view')
  const report = await getAnalyticsReportData()

  return (
    <div className="space-y-6 max-w-7xl">
      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
          Analytics
        </h2>
        <p className="text-slate-500 text-sm mt-1">
          Cross-module summary and hierarchy rollups for {DATA_MODE_LABEL[DATA_MODE]}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          ['Schools', report.totals.schools, 'Institutions in the selected data mode'],
          ['Teachers', report.totals.teachers, 'Teachers in the selected data mode'],
          ['Students', report.totals.students, 'Student records in the selected data mode'],
          ['AI recommendations', report.totals.recommendations, 'Advisory records in the selected data mode'],
        ].map(([label, value, description]) => (
          <div key={String(label)} className="rounded-2xl border border-white/5 bg-[#0d1117] p-5">
            <p className="text-3xl font-bold text-white tabular-nums">{Number(value).toLocaleString()}</p>
            <p className="text-slate-300 text-sm font-medium mt-1">{label}</p>
            <p className="text-slate-600 text-xs mt-1">{description}</p>
          </div>
        ))}
      </div>

      <AnalyticsCharts
        enrollmentByGrade={report.enrollmentByGrade}
        subjectPerformance={report.subjectPerformance}
        unitRollups={report.unitRollups}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Student gender</h3>
          <div className="space-y-3">
            {[
              ['Female', report.studentGender.female],
              ['Male', report.studentGender.male],
              ['Not specified', report.studentGender.notSpecified],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between text-sm">
                <span className="text-slate-400">{label}</span>
                <span className="text-white font-medium tabular-nums">{Number(value).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Teacher gender</h3>
          <div className="space-y-3">
            {[
              ['Female', report.teacherGender.female],
              ['Male', report.teacherGender.male],
              ['Not specified', report.teacherGender.notSpecified],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between text-sm">
                <span className="text-slate-400">{label}</span>
                <span className="text-white font-medium tabular-nums">{Number(value).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6">
          <h3 className="text-white font-semibold text-sm mb-4">Recommendation status</h3>
          <div className="space-y-3">
            {report.recommendationStatuses.map(({ status, count }) => (
              <div key={status} className="flex items-center justify-between text-sm">
                <span className="text-slate-400 capitalize">{status.replace('_', ' ')}</span>
                <span className="text-white font-medium tabular-nums">{count.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
