import { createAdminClient } from '@/lib/supabase/admin'
import type { UserProfile, UserRole } from '@/types'

export interface ManagedUserRow extends UserProfile {
  email: string | null
  organization_name: string | null
  unit_name: string | null
  school_name: string | null
}

export async function getManagedUsers(callerRole: UserRole, callerOrgId: string | null) {
  if (callerRole !== 'super_admin' && callerRole !== 'organization_admin') {
    return []
  }

  const supabaseAdmin = createAdminClient()

  let profileQuery = supabaseAdmin
    .from('user_profiles')
    .select('*')
    .order('created_at', { ascending: false })

  if (callerRole === 'organization_admin') {
    if (!callerOrgId) return []
    profileQuery = profileQuery.eq('organization_id', callerOrgId)
  }

  const [profilesRes, authUsersRes, orgsRes, unitsRes, schoolsRes] = await Promise.all([
    profileQuery,
    supabaseAdmin.auth.admin.listUsers({ perPage: 200 }),
    supabaseAdmin.from('organizations').select('id, name'),
    supabaseAdmin.from('organizational_units').select('id, name'),
    supabaseAdmin.from('schools').select('id, name'),
  ])

  const emailMap = new Map(
    (authUsersRes.data?.users ?? []).map((u) => [u.id, u.email ?? null])
  )
  const orgMap = new Map((orgsRes.data ?? []).map((o) => [o.id, o.name]))
  const unitMap = new Map((unitsRes.data ?? []).map((u) => [u.id, u.name]))
  const schoolMap = new Map((schoolsRes.data ?? []).map((s) => [s.id, s.name]))

  return ((profilesRes.data ?? []) as UserProfile[]).map((p) => ({
    ...p,
    email: emailMap.get(p.id) ?? null,
    organization_name: p.organization_id ? (orgMap.get(p.organization_id) ?? null) : null,
    unit_name: p.unit_id ? (unitMap.get(p.unit_id) ?? null) : null,
    school_name: p.school_id ? (schoolMap.get(p.school_id) ?? null) : null,
  })) as ManagedUserRow[]
}

export async function getAdminScopeOptions(callerRole: UserRole, callerOrgId: string | null) {
  const supabaseAdmin = createAdminClient()
  let orgQuery = supabaseAdmin.from('organizations').select('id, name').eq('is_active', true).order('name')
  let unitQuery = supabaseAdmin.from('organizational_units').select('id, name, organization_id').eq('is_active', true).order('name')
  const schoolQuery = supabaseAdmin.from('schools').select('id, name').eq('operational_status', 'active').order('name')

  if (callerRole === 'organization_admin' && callerOrgId) {
    orgQuery = orgQuery.eq('id', callerOrgId)
    unitQuery = unitQuery.eq('organization_id', callerOrgId)
  }

  const [orgs, units, schools] = await Promise.all([orgQuery, unitQuery, schoolQuery])
  return {
    organizations: (orgs.data ?? []) as Array<{ id: string; name: string }>,
    units: (units.data ?? []) as Array<{ id: string; name: string; organization_id: string }>,
    schools: (schools.data ?? []) as Array<{ id: string; name: string }>,
  }
}
