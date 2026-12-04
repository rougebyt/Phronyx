import { createClient } from '@/lib/supabase/server'
import type { UserProfile, UserRole } from '@/types'

export async function getCurrentAuthorizedContext(allowedRoles: UserRole[]): Promise<
  | {
      supabase: Awaited<ReturnType<typeof createClient>>
      userId: string
      profile: UserProfile
      error: null
    }
  | {
      supabase: null
      userId: null
      profile: null
      error: string
    }
> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { supabase: null, userId: null, profile: null, error: 'Unauthorized' }
  }

  const { data: profile, error } = await supabase
    .from('user_profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  if (error || !profile || !profile.is_active) {
    return { supabase: null, userId: null, profile: null, error: 'Active user profile not found' }
  }

  if (!allowedRoles.includes(profile.role as UserRole)) {
    return { supabase: null, userId: null, profile: null, error: 'Insufficient permissions for this action' }
  }

  return {
    supabase,
    userId: user.id,
    profile: profile as UserProfile,
    error: null,
  }
}

export async function getCurrentUserRole(): Promise<UserRole | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile?.is_active) return null
  return profile.role as UserRole
}
