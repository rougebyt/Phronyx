'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

interface DebouncedSearchInputProps {
  paramName?: string
  placeholder?: string
  defaultValue?: string
}

export function DebouncedSearchInput({
  paramName = 'search',
  placeholder = 'Search...',
  defaultValue = '',
}: DebouncedSearchInputProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [value, setValue] = useState(defaultValue)
  const isFirstRender = useRef(true)

  // Keep local draft synchronized on explicit external query resets
  const urlParamValue = searchParams.get(paramName) ?? ''

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    const trimmed = value.trim()
    if (trimmed === urlParamValue.trim()) return

    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams.toString())
      if (trimmed) {
        next.set(paramName, trimmed)
      } else {
        next.delete(paramName)
      }
      next.delete('page')
      const qs = next.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    }, 300)

    return () => window.clearTimeout(timer)
  }, [value, urlParamValue, paramName, pathname, router, searchParams])

  function handleClear() {
    setValue('')
    const next = new URLSearchParams(searchParams.toString())
    next.delete(paramName)
    next.delete('page')
    const qs = next.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  return (
    <div className="relative flex-1 min-w-48">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="M21 21l-4.35-4.35" />
      </svg>
      <input
        name={paramName}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-8 py-2.5 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500/50 transition-all"
      />
      {value && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 p-0.5"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  )
}
