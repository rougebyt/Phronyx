'use client'

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ExportCsvButton } from '@/components/shared/export-csv-button'
import type { GradeGenderPoint, SubjectPerformancePoint, UnitRollupRow } from './queries'

interface AnalyticsChartsProps {
  enrollmentByGrade: GradeGenderPoint[]
  subjectPerformance: SubjectPerformancePoint[]
  unitRollups: UnitRollupRow[]
}

const tooltipStyle = {
  backgroundColor: '#0d1117',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#f8fafc',
}

export function AnalyticsCharts({
  enrollmentByGrade,
  subjectPerformance,
  unitRollups,
}: AnalyticsChartsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Enrollment by Grade & Gender */}
        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
          <div>
            <h3 className="text-white font-semibold text-sm">Enrollment by Grade &amp; Gender</h3>
            <p className="text-slate-500 text-xs mt-0.5">Active students across grades 1–12</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={enrollmentByGrade} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="grade" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }} />
                <Bar dataKey="female" name="Female" stackId="a" fill="#ec4899" fillOpacity={0.85} />
                <Bar dataKey="male" name="Male" stackId="a" fill="#3b82f6" fillOpacity={0.85} />
                <Bar dataKey="other" name="Not specified" stackId="a" fill="#64748b" fillOpacity={0.6} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Subject Performance */}
        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
          <div>
            <h3 className="text-white font-semibold text-sm">Academic Performance by Subject</h3>
            <p className="text-slate-500 text-xs mt-0.5">Average score and pass rate (score ≥ 50)</p>
          </div>
          {subjectPerformance.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-slate-600 text-sm">
              No academic outcome records available.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectPerformance} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }} />
                  <Bar dataKey="avg_score" name="Avg Score" fill="#8b5cf6" fillOpacity={0.85} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="pass_rate" name="Pass Rate %" fill="#10b981" fillOpacity={0.85} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Hierarchical Unit Comparison */}
      {unitRollups.length > 0 && (
        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h3 className="text-white font-semibold text-sm">Organizational Unit Rollup</h3>
              <p className="text-slate-500 text-xs mt-0.5">
                Aggregated enrollment, staffing, and attendance across hierarchy units
              </p>
            </div>
            <ExportCsvButton
              filename="analytics-unit-rollup.csv"
              headers={['Unit', 'Level', 'Schools', 'Students', 'Teachers', 'Student/Teacher Ratio', '30d Attendance %', 'Gender Parity']}
              rows={unitRollups.map((u) => [
                u.unit_name,
                u.level_label,
                u.school_count,
                u.total_enrolled,
                u.total_teachers,
                u.student_teacher_ratio ?? '',
                u.avg_attendance_pct ?? '',
                u.gender_parity_index ?? '',
              ])}
            />
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={unitRollups} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="unit_name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }} />
                <Bar dataKey="total_enrolled" name="Enrolled Students" fill="#3b82f6" fillOpacity={0.85} radius={[6, 6, 0, 0]} />
                <Bar dataKey="total_teachers" name="Active Teachers" fill="#10b981" fillOpacity={0.85} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto pt-2 border-t border-white/5">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/5">
                  {['Unit', 'Level', 'Schools', 'Students', 'Teachers', 'Ratio', '30d Attendance', 'Gender Parity'].map((h) => (
                    <th key={h} className="py-2.5 pr-4 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {unitRollups.map((u) => (
                  <tr key={u.unit_id}>
                    <td className="py-2.5 pr-4 text-white font-medium">{u.unit_name}</td>
                    <td className="py-2.5 pr-4 text-slate-400 capitalize text-xs">{u.level_label}</td>
                    <td className="py-2.5 pr-4 text-slate-300 tabular-nums">{u.school_count}</td>
                    <td className="py-2.5 pr-4 text-slate-300 tabular-nums">{u.total_enrolled.toLocaleString()}</td>
                    <td className="py-2.5 pr-4 text-slate-300 tabular-nums">{u.total_teachers.toLocaleString()}</td>
                    <td className="py-2.5 pr-4 text-slate-300 tabular-nums">
                      {u.student_teacher_ratio != null ? `${u.student_teacher_ratio}:1` : 'N/A'}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300 tabular-nums">
                      {u.avg_attendance_pct != null ? `${u.avg_attendance_pct}%` : 'N/A'}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300 tabular-nums">
                      {u.gender_parity_index != null ? u.gender_parity_index.toFixed(2) : 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
