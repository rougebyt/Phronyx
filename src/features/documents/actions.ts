'use server'

import { requireAuthorizedCapability } from '@/lib/auth/permissions'
import { revalidatePath } from 'next/cache'
import { DOCUMENT_BUCKET } from './queries'

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
const ALLOWED_TYPES = [
  'application/pdf',
  'image/jpeg', 'image/png', 'image/webp',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
]

export type DocumentUploadState = {
  error: string | null
  success: boolean
  filename?: string
}

export async function uploadDocumentAction(
  _prev: DocumentUploadState,
  formData: FormData
): Promise<DocumentUploadState> {
  const auth = await requireAuthorizedCapability('documents:write')
  if (auth.error !== null) return { error: auth.error, success: false }
  const supabase = auth.supabase

  const school_id = formData.get('school_id') as string
  const file = formData.get('file') as File | null

  if (!school_id) return { error: 'School ID required', success: false }
  if (!file || file.size === 0) return { error: 'No file selected', success: false }
  if (file.size > MAX_FILE_SIZE) return { error: 'File too large - maximum 10MB', success: false }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { error: 'File type not allowed. Accepted: PDF, images, Excel, Word, CSV', success: false }
  }

  const sanitized = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const timestamp = Date.now()
  const path = `schools/${school_id}/${timestamp}_${sanitized}`

  const arrayBuffer = await file.arrayBuffer()
  const buffer = new Uint8Array(arrayBuffer)

  const { error } = await supabase.storage
    .from(DOCUMENT_BUCKET)
    .upload(path, buffer, {
      contentType: file.type,
      upsert: false,
    })

  if (error) return { error: `Upload failed: ${error.message}`, success: false }

  revalidatePath('/documents')

  return { error: null, success: true, filename: sanitized }
}

export async function deleteDocumentAction(school_id: string, filename: string): Promise<void> {
  const auth = await requireAuthorizedCapability('documents:write')
  if (auth.error !== null) return
  const supabase = auth.supabase

  await supabase.storage
    .from(DOCUMENT_BUCKET)
    .remove([`schools/${school_id}/${filename}`])
  revalidatePath('/documents')
}
