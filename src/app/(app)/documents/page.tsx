import { enforcePageCapability } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { getSchoolsForAttendance } from '@/features/attendance/queries'
import { listDocuments, formatFileSize, getFileIcon } from '@/features/documents/queries'
import { DocumentUploader } from '@/features/documents/document-uploader'
import { DocumentDeleteButton } from '@/features/documents/document-delete-button'
import { SchoolCombobox } from '@/components/shared/school-combobox'

interface DocumentsPageProps {

  searchParams: Promise<{ school_id?: string }>
}

const FILE_ICONS = {
  pdf:         { icon: '📄', color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/20' },
  image:       { icon: '🖼',  color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/20' },
  spreadsheet: { icon: '📊', color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
  doc:         { icon: '📝', color: 'text-violet-400',  bg: 'bg-violet-500/10', border: 'border-violet-500/20' },
  generic:     { icon: '📁', color: 'text-slate-400',   bg: 'bg-white/5',       border: 'border-white/10' },
}

export default async function DocumentsPage({ searchParams }: DocumentsPageProps) {
  const { capabilities } = await enforcePageCapability('documents:view')
  const canWrite = hasCapability(capabilities, 'documents:write')
  const sp = await searchParams
  const selectedSchoolId = sp.school_id ?? ''

  const schools = await getSchoolsForAttendance()
  const documents = selectedSchoolId
    ? await listDocuments(selectedSchoolId).catch(() => [])
    : []

  const selectedSchool = schools.find((s) => s.id === selectedSchoolId)

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
          Documents
        </h2>
        <p className="text-slate-500 text-sm mt-1">School documents, circulars, and official records</p>
      </div>

      {/* School selector */}
      <form method="GET" className="flex items-center gap-3 flex-wrap">
        <SchoolCombobox
          schools={schools}
          defaultValue={selectedSchoolId}
          placeholder="Select school..."
          emptyLabel="Clear selection"
          autoSubmitOnSelect
          className="flex-1 min-w-60 max-w-sm"
        />
        <button type="submit" className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-sm px-4 py-2.5 rounded-xl transition-all">
          Load
        </button>
      </form>

      {selectedSchoolId && selectedSchool && (
        <>
          {/* Upload */}
          {canWrite && <DocumentUploader school_id={selectedSchoolId} />}

          {/* File list */}
          {documents.length === 0 ? (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] p-10 text-center">
              <p className="text-slate-500 text-sm">No documents uploaded for {selectedSchool.name} yet.</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/5 bg-[#0d1117] overflow-hidden">
              <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
                <h3 className="text-white font-semibold text-sm">{selectedSchool.name}</h3>
                <span className="text-slate-500 text-xs">{documents.length} file{documents.length !== 1 ? 's' : ''}</span>
              </div>
              <div className="divide-y divide-white/5">
                {documents.map((doc) => {
                  const type = getFileIcon(doc.name)
                  const iconCfg = FILE_ICONS[type]
                  return (
                    <div key={doc.id} className="flex items-center gap-4 px-6 py-4 hover:bg-white/[0.02] transition-colors">
                      <div className={`w-10 h-10 rounded-xl ${iconCfg.bg} border ${iconCfg.border} flex items-center justify-center shrink-0 text-lg`}>
                        {iconCfg.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm truncate">{doc.name}</p>
                        <p className="text-slate-600 text-xs mt-0.5">
                          {formatFileSize(doc.size)} ·{' '}
                          {doc.created_at
                            ? new Date(doc.created_at).toLocaleDateString('en-GB', {
                                day: 'numeric', month: 'short', year: 'numeric'
                              })
                            : 'N/A'}
                        </p>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        <a
                          href={`/documents/download?school_id=${selectedSchoolId}&file=${encodeURIComponent(doc.name)}`}
                          className="flex items-center gap-1.5 text-blue-400 hover:text-blue-300 text-xs transition-colors"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
                            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                          </svg>
                          Download
                        </a>
                        {canWrite && <DocumentDeleteButton schoolId={selectedSchoolId} filename={doc.name} />}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
