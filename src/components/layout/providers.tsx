'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { useEffect, useState, type ReactNode } from 'react'

interface ProvidersProps {
  children: ReactNode
}

export function Providers({ children }: ProvidersProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Data in this system changes via sync/import, not real-time user edits
            // 5 min stale time is appropriate for dashboard data
            staleTime: 5 * 60 * 1000,
            // Retry once on failure - Supabase edge can have cold starts
            retry: 1,
            // Don't refetch on window focus - prevents noisy re-renders on dashboards
            refetchOnWindowFocus: false,
          },
          mutations: {
            retry: 0,
          },
        },
      })
  )

  useEffect(() => {
    // Purge legacy v1 SW cache that served stale _next/static JS/CSS chunks
    if (typeof window !== 'undefined') {
      if ('caches' in window) {
        caches.delete('education-platform-v1').catch(() => {})
      }
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((reg) => {
            reg.update().catch(() => {})
          })
        }).catch(() => {})
      }
    }
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {process.env.NODE_ENV === 'development' && (
        <ReactQueryDevtools initialIsOpen={false} />
      )}
    </QueryClientProvider>
  )
}