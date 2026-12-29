'use server'

import { revalidatePath } from 'next/cache'
import { saveAttendance } from './save'

export type SubmitAttendanceState = {
  error: string | null
  success: boolean
  submitted_count: number
}

export async function submitAttendanceAction(
  _prev: SubmitAttendanceState,
  formData: FormData
): Promise<SubmitAttendanceState> {
  let records: unknown
  try {
    records = JSON.parse(String(formData.get('records') ?? '[]'))
  } catch {
    return { error: 'Invalid attendance data', success: false, submitted_count: 0 }
  }

  const result = await saveAttendance({
    school_id: formData.get('school_id'),
    grade_level: parseInt(String(formData.get('grade_level') ?? '')),
    event_date: formData.get('event_date'),
    records,
  }, 'manual')

  if (result.error) return { error: result.error, success: false, submitted_count: 0 }
  revalidatePath('/attendance')
  return { error: null, success: true, submitted_count: result.count }
}
