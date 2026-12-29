'use server'

import { requireAuthorizedCapability } from '@/lib/auth/permissions'
import { revalidatePath } from 'next/cache'
import { DOCUMENT_BUCKET } from './constants'

export async function deleteDocumentAction(
  school_id: string,
  filename: string
): Promise<{ error: string | null }> {
  const auth = await requireAuthorizedCapability('documents:write')
  if (auth.error !== null) return { error: auth.error }
  if (!filename || filename.includes('/') || filename.includes('..')) {
    return { error: 'Invalid file name' }
  }

  const { data, error } = await auth.supabase.storage
    .from(DOCUMENT_BUCKET)
    .remove([`schools/${school_id}/${filename}`])
  if (error) return { error: error.message }
  if (!data || data.length === 0) return { error: 'Document not found or inaccessible' }
  revalidatePath('/documents')
  return { error: null }
}
