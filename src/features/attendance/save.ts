import { z } from 'zod'
import { requireAuthorizedCapability } from '@/lib/auth/permissions'
import { DATA_MODE } from '@/config/data-mode'

export const SubmitAttendanceSchema = z.object({
  school_id: z.string().uuid(),
  grade_level: z.number().int().min(1).max(12),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  records: z.array(z.object({
    student_id: z.string().uuid(),
    status: z.enum(['present', 'absent', 'late', 'excused']),
    notes: z.string().optional(),
  })).min(1).max(2000),
})

export type AttendanceSubmission = z.infer<typeof SubmitAttendanceSchema>

export async function saveAttendance(
  input: unknown,
  source: 'manual' | 'offline_sync'
): Promise<{ error: string | null; count: number; status: number }> {
  const parsed = SubmitAttendanceSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid attendance data', count: 0, status: 400 }
  }

  const auth = await requireAuthorizedCapability('attendance:record')
  if (auth.error !== null) {
    return { error: auth.error, count: 0, status: auth.error === 'Unauthorized' ? 401 : 403 }
  }

  const { school_id, event_date, records } = parsed.data
  const rows = records.map((r) => ({
    student_id: r.student_id,
    school_id,
    event_date,
    status: r.status,
    notes: r.notes ?? null,
    recorded_by: auth.userId,
    source,
    data_mode: DATA_MODE,
  }))

  const { error } = await auth.supabase
    .from('attendance_events')
    .upsert(rows, { onConflict: 'student_id,event_date', ignoreDuplicates: false })

  if (error) return { error: `Failed to save attendance: ${error.message}`, count: 0, status: 422 }
  return { error: null, count: rows.length, status: 200 }
}
