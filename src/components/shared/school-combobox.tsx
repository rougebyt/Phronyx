'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

export interface SchoolComboboxOption {
  id: string
  name: string
}

interface SchoolComboboxProps {
  schools: SchoolComboboxOption[]
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (schoolId: string) => void
  placeholder?: string
  emptyLabel?: string
  className?: string
  autoSubmitOnSelect?: boolean
}

export function SchoolCombobox({
  schools,
  name = 'school_id',
  value,
  defaultValue = '',
  onChange,
  placeholder = 'Select school...',
  emptyLabel = 'All schools',
  className = '',
  autoSubmitOnSelect = false,
}: SchoolComboboxProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const [internalValue, setInternalValue] = useState(defaultValue)
  const [open, setOpen] = useState(false)
  const [filterText, setFilterText] = useState('')

  const selectedId = value !== undefined ? value : internalValue
  const selectedSchool = useMemo(
    () => schools.find((s) => s.id === selectedId) ?? null,
    [schools, selectedId]
  )

  const filteredSchools = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return schools
    return schools.filter((s) => s.name.toLowerCase().includes(q))
  }, [schools, filterText])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus()
    }, 10)

    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    function onEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onEscape)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('mousedown', onClickOutside)
      document.removeEventListener('keydown', onEscape)
    }
  }, [open])

  function chooseSchool(id: string) {
    if (value === undefined) {
      setInternalValue(id)
    }
    setOpen(false)
    setFilterText('')
    onChange?.(id)

    if (autoSubmitOnSelect && containerRef.current) {
      const form = containerRef.current.closest('form')
      if (form) {
        window.setTimeout(() => form.requestSubmit(), 0)
      }
    }
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <input type="hidden" name={name} value={selectedId} />
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-left transition-all hover:border-white/20 focus:outline-none focus:border-blue-500/50"
      >
        <span className={`truncate ${selectedSchool ? 'text-white' : 'text-slate-400'}`}>
          {selectedSchool ? selectedSchool.name : placeholder}
        </span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 rounded-xl border border-white/10 bg-[#0d1117] shadow-2xl overflow-hidden min-w-56">
          <div className="border-b border-white/5 p-2">
            <input
              ref={searchInputRef}
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter schools..."
              className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500/50"
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1">
            <button
              type="button"
              onClick={() => chooseSchool('')}
              className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                !selectedId
                  ? 'bg-blue-600/20 text-blue-400 font-medium'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              {emptyLabel}
            </button>
            {filteredSchools.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500">
                No matching schools
              </p>
            ) : (
              filteredSchools.map((school) => {
                const isSelected = school.id === selectedId
                return (
                  <button
                    key={school.id}
                    type="button"
                    onClick={() => chooseSchool(school.id)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-xs truncate transition-colors ${
                      isSelected
                        ? 'bg-blue-600/20 text-blue-400 font-medium'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {school.name}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
