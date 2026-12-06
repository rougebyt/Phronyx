import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  hasCapability,
  resolveEffectiveCapabilities,
  type Capability,
} from './capabilities'
import type { UserProfile, UserRole } from '@/types'

export type { Capability } from './capabilities'

export interface CallerAuthSession {
  supabase: Awaited<ReturnType<typeof createClient>>
  userId: string
  profile: UserProfile
  capabilities: Capability[]
}

export const getCallerAuthSession = cache(
  async (): Promise<CallerAuthSession | null> => {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) return null

    const { data: profile, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()

    if (error || !profile || !profile.is_active) {
      return null
    }

    const typedProfile = profile as UserProfile
    let orgTemplateCapabilities: string[] | null = null

    if (typedProfile.organization_id && typedProfile.role !== 'super_admin') {
      const { data: templateRow } = await supabase
        .from('organization_role_templates')
        .select('capabilities')
        .eq('organization_id', typedProfile.organization_id)
        .eq('role', typedProfile.role)
        .maybeSingle()

      if (templateRow && Array.isArray(templateRow.capabilities)) {
        orgTemplateCapabilities = templateRow.capabilities as string[]
      }
    }

    const capabilities = resolveEffectiveCapabilities({
      role: typedProfile.role,
      orgTemplateCapabilities,
      grants: typedProfile.capability_grants,
      revokes: typedProfile.capability_revokes,
    })

    return {
      supabase,
      userId: user.id,
      profile: typedProfile,
      capabilities,
    }
  }
)

export async function requireAuthorizedCapability(
  capability: Capability
): Promise<
  | (CallerAuthSession & { error: null })
  | {
      supabase: null
      userId: null
      profile: null
      capabilities: null
      error: string
    }
> {
  const session = await getCallerAuthSession()
  if (!session) {
    return {
      supabase: null,
      userId: null,
      profile: null,
      capabilities: null,
      error: 'Unauthorized',
    }
  }

  if (!hasCapability(session.capabilities, capability)) {
    return {
      supabase: null,
      userId: null,
      profile: null,
      capabilities: null,
      error: `Missing required permission: ${capability}`,
    }
  }

  return {
    ...session,
    error: null,
  }
}

export async function enforcePageCapability(
  capabilityOrList: Capability | Capability[]
): Promise<CallerAuthSession> {
  const session = await getCallerAuthSession()
  if (!session) {
    redirect('/sign-in')
  }

  const required = Array.isArray(capabilityOrList)
    ? capabilityOrList
    : [capabilityOrList]

  const allowed = required.some((cap) =>
    hasCapability(session.capabilities, cap)
  )

  if (!allowed) {
    redirect('/dashboard')
  }

  return session
}

export async function getCurrentAuthorizedContext(
  allowedRoles: UserRole[]
): Promise<
  | (CallerAuthSession & { error: null })
  | {
      supabase: null
      userId: null
      profile: null
      capabilities: null
      error: string
    }
> {
  const session = await getCallerAuthSession()
  if (!session) {
    return {
      supabase: null,
      userId: null,
      profile: null,
      capabilities: null,
      error: 'Unauthorized',
    }
  }

  if (!allowedRoles.includes(session.profile.role)) {
    return {
      supabase: null,
      userId: null,
      profile: null,
      capabilities: null,
      error: 'Insufficient permissions for this action',
    }
  }

  return {
    ...session,
    error: null,
  }
}

export async function getCurrentUserRole(): Promise<UserRole | null> {
  const session = await getCallerAuthSession()
  return session?.profile.role ?? null
}
