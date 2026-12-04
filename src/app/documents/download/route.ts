import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { DOCUMENT_BUCKET } from '@/features/documents/queries'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const schoolId = searchParams.get('school_id') ?? ''
  const file = searchParams.get('file') ?? ''

  if (!UUID_REGEX.test(schoolId)) {
    return NextResponse.json({ error: 'Invalid school_id' }, { status: 400 })
  }
  if (!file || file.includes('/') || file.includes('\\') || file.includes('..')) {
    return NextResponse.json({ error: 'Invalid file parameter' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data, error } = await supabase.storage
    .from(DOCUMENT_BUCKET)
    .createSignedUrl(`schools/${schoolId}/${file}`, 300, { download: file })

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: 'Document not found or inaccessible' }, { status: 404 })
  }

  return NextResponse.redirect(data.signedUrl)
}
