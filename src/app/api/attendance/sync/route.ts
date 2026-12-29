import { NextResponse } from 'next/server'
import { saveAttendance } from '@/features/attendance/save'

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  if (origin && new URL(origin).host !== host) {
    return NextResponse.json({ error: 'Cross-origin request rejected' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const result = await saveAttendance(body, 'offline_sync')
  if (result.error) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ count: result.count })
}
