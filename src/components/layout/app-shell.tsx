'use client'

import { useState, type ReactNode } from 'react'
import { CapabilitiesProvider } from '@/components/auth/capabilities-context'
import type { Capability } from '@/lib/auth/capabilities'
import type { UserRole } from '@/types'
import { Sidebar } from './sidebar'
import { TopBar } from './topbar'

interface AppShellProps {
  role: UserRole
  fullName: string
  capabilities: Capability[]
  children: ReactNode
}

export function AppShell({
  role,
  fullName,
  capabilities,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <CapabilitiesProvider role={role} fullName={fullName} capabilities={capabilities}>
      <div className="flex h-screen bg-[#080d18] text-white overflow-hidden">
        <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <TopBar onMenuClick={() => setMobileOpen(true)} />
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            {children}
          </main>
        </div>
      </div>
    </CapabilitiesProvider>
  )
}
