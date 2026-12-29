import { createClient } from '@/lib/supabase/server'
import { DOCUMENT_BUCKET } from './constants'

export { DOCUMENT_BUCKET }

export interface DocumentRecord {
  id: string
  name: string
  size: number
  created_at: string
  metadata: Record<string, string>
}

export async function listDocuments(school_id: string): Promise<DocumentRecord[]> {
  const supabase = await createClient()
  const records: DocumentRecord[] = []
  const limit = 100
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await supabase.storage
      .from(DOCUMENT_BUCKET)
      .list(`schools/${school_id}`, {
        limit,
        offset,
        sortBy: { column: 'created_at', order: 'desc' },
      })
    if (error) throw new Error(`Failed to load documents: ${error.message}`)
    for (const f of data ?? []) {
      if (f.name === '.emptyFolderPlaceholder') continue
      records.push({
        id: f.id ?? f.name,
        name: f.name,
        size: f.metadata?.size ?? 0,
        created_at: f.created_at ?? '',
        metadata: f.metadata ?? {},
      })
    }
    if (!data || data.length < limit) return records
  }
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
