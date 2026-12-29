'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ALLOWED_DOCUMENT_TYPES, DOCUMENT_BUCKET, MAX_DOCUMENT_SIZE } from './constants'

type UploadState = { error: string | null; success: boolean; filename?: string }

export function DocumentUploader({ school_id }: { school_id: string }) {
  const router = useRouter()
  const [state, setState] = useState<UploadState>({ error: null, success: false })
  const [isPending, setIsPending] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Upload straight to Storage so files bypass the serverless request body limit.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const file = fileRef.current?.files?.[0]
    const fail = (error: string) => setState({ error, success: false })
    if (!file || file.size === 0) return fail('No file selected')
    if (file.size > MAX_DOCUMENT_SIZE) return fail('File too large - maximum 10MB')
    if (!ALLOWED_DOCUMENT_TYPES.includes(file.type)) {
      return fail('File type not allowed. Accepted: PDF, images, Excel, Word, CSV')
    }

    const sanitized = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.')
    setIsPending(true)
    const { error } = await createClient().storage
      .from(DOCUMENT_BUCKET)
      .upload(`schools/${school_id}/${Date.now()}_${sanitized}`, file, { contentType: file.type, upsert: false })
    setIsPending(false)
    if (error) return fail(`Upload failed: ${error.message}`)

    if (fileRef.current) fileRef.current.value = ''
    setState({ error: null, success: true, filename: sanitized })
    router.refresh()
  }

  return (
    <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-5 space-y-4">
      <p className="text-white font-semibold text-sm">Upload Document</p>
      <p className="text-slate-500 text-xs">Accepted: PDF, images, Excel, Word, CSV - max 10MB</p>

      {state.success && (
        <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-emerald-400 shrink-0">
            <path d="M20 6L9 17l-5-5"/>
          </svg>
          <p className="text-emerald-400 text-sm">{state.filename} uploaded successfully.</p>
        </div>
      )}

      {state.error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
          <p className="text-red-400 text-sm">{state.error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          name="file"
          aria-label="Document file"
          accept=".pdf,.jpg,.jpeg,.png,.webp,.xls,.xlsx,.csv,.doc,.docx"
          className="flex-1 text-sm text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border file:border-white/10 file:bg-white/5 file:text-slate-300 file:text-xs file:font-medium hover:file:bg-white/10 file:transition-colors cursor-pointer"
        />
        <button
          type="submit"
          disabled={isPending}
          className="bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/40 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shrink-0"
        >
          {isPending ? (
            <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
            </svg>
          )}
          Upload
        </button>
      </form>
    </div>
  )
}
