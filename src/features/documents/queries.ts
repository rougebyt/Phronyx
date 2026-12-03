import { createClient } from '@/lib/supabase/server'

export const DOCUMENT_BUCKET = 'education-documents'

export interface DocumentRecord {
  id: string
  name: string
  size: number
  created_at: string
  metadata: Record<string, string>
}

export async function listDocuments(school_id: string): Promise<DocumentRecord[]> {
  const supabase = await createClient()

  const { data, error } = await supabase.storage
    .from(DOCUMENT_BUCKET)
    .list(`schools/${school_id}`, {
      limit: 100,
      sortBy: { column: 'created_at', order: 'desc' },
    })

  if (error) return []

  return (data ?? [])
    .filter((f) => f.name !== '.emptyFolderPlaceholder')
    .map((f) => ({
      id: f.id ?? f.name,
      name: f.name,
      size: f.metadata?.size ?? 0,
      created_at: f.created_at ?? '',
      metadata: f.metadata ?? {},
    }))
}

export async function getDocumentUrl(school_id: string, filename: string): Promise<string | null> {
  const supabase = await createClient()

  const { data } = await supabase.storage
    .from(DOCUMENT_BUCKET)
    .createSignedUrl(`schools/${school_id}/${filename}`, 3600)

  return data?.signedUrl ?? null
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function getFileIcon(filename: string): 'pdf' | 'image' | 'spreadsheet' | 'doc' | 'generic' {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  if (ext === 'pdf') return 'pdf'
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return 'image'
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'spreadsheet'
  if (['doc', 'docx'].includes(ext)) return 'doc'
  return 'generic'
}
