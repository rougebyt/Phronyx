'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { hasCapability, type Capability } from '@/lib/auth/capabilities'
import type { UserRole } from '@/types'

interface CapabilitiesContextValue {
  role: UserRole | null
  fullName: string | null
  capabilities: Capability[]
  has: (capability: Capability) => boolean
}

const CapabilitiesContext = createContext<CapabilitiesContextValue>({
  role: null,
  fullName: null,
  capabilities: [],
  has: () => false,
})

export function CapabilitiesProvider({
  role,
  fullName,
  capabilities,
  children,
}: {
  role: UserRole | null
  fullName: string | null
  capabilities: Capability[]
  children: ReactNode
}) {
  return (
    <CapabilitiesContext.Provider
      value={{
        role,
        fullName,
        capabilities,
        has: (cap) => hasCapability(capabilities, cap),
      }}
    >
      {children}
    </CapabilitiesContext.Provider>
  )
}

export function useCapabilities() {
  return useContext(CapabilitiesContext)
}
