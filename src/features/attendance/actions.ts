'use server'

import { createClient } from '@/lib/supabase/server'
import { DATA_MODE } from '@/config/data-mode'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

const AttendanceRecordSchema = z.object({
  student_id: z.string().uuid(),
  status: z.enum(['present', 'absent', 'late', 'excused']),
  notes: z.string().optional(),
})

const SubmitAttendanceSchema = z.object({
  school_id: z.string().uuid(),
  grade_level: z.number().int().min(1).max(12),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  records: z.array(AttendanceRecordSchema).min(1),
  locale: z.string().default('en'),
})

export type SubmitAttendanceState = {
  error: string | null
  success: boolean
  submitted_count: number
}

export async function submitAttendanceAction(
  _prev: SubmitAttendanceState,
  formData: FormData
): Promise<SubmitAttendanceState> {
  const raw = {
    school_id: formData.get('school_id'),
    grade_level: parseInt(formData.get('grade_level') as string),
    event_date: formData.get('event_date'),
    locale: formData.get('locale') ?? 'en',
    records: JSON.parse(formData.get('records') as string ?? '[]'),
  }

  const parsed = SubmitAttendanceSchema.safeParse(raw)
  if (!parsed.success) {
    const flattened = parsed.error.flatten()
    const firstError = Object.values(flattened.fieldErrors)[0]?.[0]
    return {
      error: firstError ?? 'Invalid attendance data',
      success: false,
      submitted_count: 0,
    }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Unauthorized', success: false, submitted_count: 0 }
  }

  const { school_id, grade_level, event_date, records } = parsed.data

  // Upsert — if attendance already recorded for this student+date, update it
  const rows = records.map((r) => ({
    student_id: r.student_id,
    school_id,
    event_date,
    status: r.status,
    notes: r.notes ?? null,
    recorded_by: user.id,
    source: 'manual',
    data_mode: DATA_MODE,
  }))

  const { error } = await supabase
    .from('attendance_events')
    .upsert(rows, {
      onConflict: 'student_id,event_date',
      ignoreDuplicates: false,
    })

  if (error) {
    return {
      error: `Failed to save attendance: ${error.message}`,
      success: false,
      submitted_count: 0,
    }
  }

  revalidatePath(`/[locale]/(app)/attendance`, 'page')

  return {
    error: null,
    success: true,
    submitted_count: records.length,
  }
}
