'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

interface SearchResponse {
  schools: {
    id: string
    name: string
    emis_code: string | null
    school_type: string
    operational_status: string
  }[]
  students: {
    id: string
    full_name: string
    grade_level: number
    enrollment_status: string
    school_name: string | null
  }[]
  teachers: {
    id: string
    full_name: string
    subject_specialization: string
    school_name: string | null
  }[]
  units: {
    id: string
    name: string
    code: string | null
    level_label: string | null
  }[]
}

interface FlatResult {
  key: string
  category: 'School' | 'Student' | 'Teacher' | 'Hierarchy Unit'
  title: string
  subtitle: string
  href: string
}

const EMPTY_RESULTS: SearchResponse = {
  schools: [],
  students: [],
  teachers: [],
  units: [],
}

export function GlobalSearch() {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResponse>(EMPTY_RESULTS)
  const [loading, setLoading] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(0)

  // Keyboard shortcut: Ctrl+K / Cmd+K
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 10)
    return () => window.clearTimeout(timer)
  }, [open])

  // Debounced fetch from /api/search
  useEffect(() => {
    if (!open) return
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        })
        if (res.ok) {
          const data = (await res.json()) as SearchResponse
          setResults(data)
          setSelectedIndex(0)
        }
      } catch {
        // Ignore aborts / transient network failures
      } finally {
        setLoading(false)
      }
    }, 220)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [open, query])

  const flatResults: FlatResult[] = useMemo(() => {
    if (query.trim().length < 2) return []
    return [
      ...results.schools.map((s) => ({
        key: `school-${s.id}`,
        category: 'School' as const,
        title: s.name,
        subtitle: [s.emis_code ? `Code ${s.emis_code}` : null, s.school_type]
          .filter(Boolean)
          .join(' · '),
        href: `/schools/${s.id}`,
      })),
      ...results.students.map((s) => ({
        key: `student-${s.id}`,
        category: 'Student' as const,
        title: s.full_name,
        subtitle: [`Grade ${s.grade_level}`, s.school_name].filter(Boolean).join(' · '),
        href: `/students/${s.id}`,
      })),
      ...results.teachers.map((t) => ({
        key: `teacher-${t.id}`,
        category: 'Teacher' as const,
        title: t.full_name,
        subtitle: [t.subject_specialization, t.school_name].filter(Boolean).join(' · '),
        href: `/teachers/${t.id}`,
      })),
      ...results.units.map((u) => ({
        key: `unit-${u.id}`,
        category: 'Hierarchy Unit' as const,
        title: u.name,
        subtitle: [u.level_label, u.code ? `Code ${u.code}` : null].filter(Boolean).join(' · '),
        href: '/access?tab=hierarchy',
      })),
    ]
  }, [query, results])

  function closeModal() {
    setOpen(false)
    setQuery('')
    setResults(EMPTY_RESULTS)
    setSelectedIndex(0)
  }

  function navigateTo(href: string) {
    closeModal()
    router.push(href)
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (flatResults.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev + 1) % flatResults.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev - 1 + flatResults.length) % flatResults.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const chosen = flatResults[selectedIndex]
      if (chosen) navigateTo(chosen.href)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-400 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-slate-200"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
        </svg>
        <span className="hidden sm:inline">Search anything...</span>
        <kbd className="hidden md:inline-block rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
          Ctrl+K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-xs p-4 pt-[12vh]"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#0d1117] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 text-slate-400 shrink-0">
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  const val = e.target.value
                  setQuery(val)
                  if (val.trim().length < 2) {
                    setResults(EMPTY_RESULTS)
                    setSelectedIndex(0)
                  }
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Search schools, EMIS code, students, teachers, or hierarchy units..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
              {loading && (
                <span className="text-[11px] text-slate-500 shrink-0">Searching...</span>
              )}
              <button
                type="button"
                onClick={closeModal}
                className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-white"
              >
                ESC
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-500">
                  Type at least 2 characters to search across schools, students, teachers, and hierarchy units.
                </div>
              ) : flatResults.length === 0 && !loading ? (
                <div className="px-4 py-8 text-center text-xs text-slate-500">
                  No matching records found in your scope for &ldquo;{query.trim()}&rdquo;.
                </div>
              ) : (
                <div className="space-y-1">
                  {flatResults.map((item, idx) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => navigateTo(item.href)}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                        idx === selectedIndex
                          ? 'bg-blue-600/20 border border-blue-500/30'
                          : 'hover:bg-white/5 border border-transparent'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{item.title}</p>
                        {item.subtitle && (
                          <p className="text-xs text-slate-500 truncate capitalize">{item.subtitle}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-400">
                        {item.category}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
