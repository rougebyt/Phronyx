import { fetchAllRows } from '@/lib/supabase/paginate'
import { DATA_MODE } from '@/config/data-mode'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import {
  buildScopedUnitOptions,
  buildUnitPath,
  collectDescendantUnitIds,
  type HierarchyLevelNode,
  type HierarchyUnitNode,
  type UnitOptionWithPath,
} from '@/lib/hierarchy/tree'
import {
  hasCapability,
  resolveEffectiveCapabilities,
  type Capability,
} from '@/lib/auth/capabilities'
import { isUserWithinCallerSubtree, type ScopeActor } from './delegation'
import type { UserProfile, UserRole } from '@/types'

export interface ManagedUserRow extends UserProfile {
  email: string | null
  organization_name: string | null
  unit_name: string | null
  unit_path: string | null
  school_name: string | null
  effective_capabilities: Capability[]
  has_custom_overrides: boolean
}

export interface OrgRoleTemplateRow {
  organization_id: string
  role: UserRole
  capabilities: Capability[]
}

export interface HierarchyOverviewData {
  organizations: Array<{ id: string; name: string; code: string | null }>
  levels: HierarchyLevelNode[]
  units: UnitOptionWithPath[]
}

export async function getOwnScopeLabels(profile: {
  organization_id: string | null
  unit_id: string | null
  school_id: string | null
}) {
  const supabase = await createClient()
  const [orgRes, unitsRes, schoolRes] = await Promise.all([
    profile.organization_id
      ? supabase.from('organizations').select('name').eq('id', profile.organization_id).maybeSingle()
      : Promise.resolve({ data: null }),
    profile.unit_id
      ? fetchAllRows((from, to) => supabase.from('organizational_units').select('id, organization_id, parent_unit_id, level_id, name, code').order('id').range(from, to)).then((data) => ({ data }))
      : Promise.resolve({ data: [] }),
    profile.school_id
      ? supabase.from('schools').select('name').eq('id', profile.school_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  let unitPath: string | null = null
  if (profile.unit_id && unitsRes.data && unitsRes.data.length > 0) {
    const unitMap = new Map((unitsRes.data as HierarchyUnitNode[]).map((u) => [u.id, u]))
    unitPath = buildUnitPath(profile.unit_id, unitMap).path || null
  }

  return {
    organization_name: orgRes.data?.name ?? null,
    unit_path: unitPath,
    school_name: schoolRes.data?.name ?? null,
  }
}

async function listAuthEmails(supabaseAdmin: ReturnType<typeof createAdminClient>) {
  const emails = new Map<string, string | null>()
  const perPage = 1000
  for (let page = 1; ; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage })
    if (error) throw new Error(error.message)
    for (const user of data.users) emails.set(user.id, user.email ?? null)
    if (data.users.length < perPage) return emails
  }
}

export async function getSettingsAdminData(
  caller: ScopeActor,
  callerCapabilities: readonly Capability[] = []
) {
  const supabaseAdmin = createAdminClient()

  const [orgs, levelRows, unitRows, schools, rawTemplates] = await Promise.all([
    fetchAllRows((from, to) => supabaseAdmin.from('organizations').select('id, name, code').eq('is_active', true).order('name').order('id').range(from, to)),
    fetchAllRows((from, to) => supabaseAdmin.from('organizational_levels').select('id, organization_id, name, label, sort_order').eq('is_active', true).order('sort_order').order('id').range(from, to)),
    fetchAllRows((from, to) => supabaseAdmin.from('organizational_units').select('id, organization_id, parent_unit_id, level_id, name, code, is_active').eq('is_active', true).order('id').range(from, to)),
    fetchAllRows((from, to) => supabaseAdmin.from('schools').select('id, name, unit_id').eq('operational_status', 'active').eq('data_mode', DATA_MODE).order('name').order('id').range(from, to)),
    fetchAllRows((from, to) => supabaseAdmin.from('organization_role_templates').select('organization_id, role, capabilities').order('id').range(from, to)),
  ])
  const levels = levelRows as HierarchyLevelNode[]
  const units = unitRows as HierarchyUnitNode[]

  const unitById = new Map(units.map((u) => [u.id, u]))
  const orgMap = new Map(orgs.map((o) => [o.id, o.name]))
  const schoolMap = new Map(schools.map((s) => [s.id, s.name]))
  const templateMap = new Map<string, string[]>(
    rawTemplates.map((t) => [`${t.organization_id}:${t.role}`, t.capabilities ?? []])
  )

  const orgFilter = caller.role === 'super_admin' ? null : caller.organization_id
  const unitFilter =
    caller.role === 'super_admin' || caller.role === 'organization_admin'
      ? null
      : caller.unit_id

  const hierarchyUnits = buildScopedUnitOptions(units, levels, {
    organizationId: orgFilter,
    rootUnitId: unitFilter,
    includeRoot: true,
  })

  const assignableUnits =
    caller.role === 'unit_admin' && caller.unit_id
      ? buildScopedUnitOptions(units, levels, {
          organizationId: caller.organization_id,
          rootUnitId: caller.unit_id,
          includeRoot: true,
        })
      : hierarchyUnits

  const allowedSchoolUnitIds =
    caller.role === 'unit_admin' && caller.unit_id
      ? collectDescendantUnitIds(units, caller.unit_id, { includeRoot: true })
      : null

  const scopedSchools = schools.filter((s) => {
    if (caller.role === 'institution_admin') return s.id === caller.school_id
    if (allowedSchoolUnitIds) return allowedSchoolUnitIds.has(s.unit_id)
    if (orgFilter) return unitById.get(s.unit_id)?.organization_id === orgFilter
    return true
  })

  const scopedOrgs = orgFilter ? orgs.filter((o) => o.id === orgFilter) : orgs
  const scopedLevels = orgFilter ? levels.filter((l) => l.organization_id === orgFilter) : levels
  const scopedOrgIds = new Set(scopedOrgs.map((o) => o.id))

  const orgRoleTemplates: OrgRoleTemplateRow[] = rawTemplates
    .filter((t) => scopedOrgIds.has(t.organization_id))
    .map((t) => ({
      organization_id: t.organization_id,
      role: t.role,
      capabilities: resolveEffectiveCapabilities({
        role: t.role,
        orgTemplateCapabilities: t.capabilities,
      }),
    }))

  let managedUsers: ManagedUserRow[] = []
  if (hasCapability(callerCapabilities, 'users:manage')) {
    const [profiles, emailMap] = await Promise.all([
      fetchAllRows((from, to) =>
        supabaseAdmin.from('user_profiles').select('*').order('created_at', { ascending: false }).order('id').range(from, to)
      ),
      listAuthEmails(supabaseAdmin),
    ])

    managedUsers = (profiles as UserProfile[])
      .filter((p) =>
        isUserWithinCallerSubtree(
          caller,
          {
            id: p.id,
            role: p.role as UserRole,
            organization_id: p.organization_id,
            unit_id: p.unit_id,
            school_id: p.school_id,
          },
          units,
          schools
        )
      )
      .map((p) => {
        const orgTmpl = p.organization_id
          ? templateMap.get(`${p.organization_id}:${p.role}`) ?? null
          : null
        const grants = p.capability_grants ?? []
        const revokes = p.capability_revokes ?? []
        return {
          ...p,
          email: emailMap.get(p.id) ?? null,
          organization_name: p.organization_id ? (orgMap.get(p.organization_id) ?? null) : null,
          unit_name: p.unit_id ? (unitById.get(p.unit_id)?.name ?? null) : null,
          unit_path: p.unit_id ? (buildUnitPath(p.unit_id, unitById).path || null) : null,
          school_name: p.school_id ? (schoolMap.get(p.school_id) ?? null) : null,
          effective_capabilities: resolveEffectiveCapabilities({
            role: p.role,
            orgTemplateCapabilities: orgTmpl,
            grants,
            revokes,
          }),
          has_custom_overrides: grants.length > 0 || revokes.length > 0,
        }
      })
  }

  return {
    managedUsers,
    scopeOptions: {
      organizations: scopedOrgs,
      levels: scopedLevels,
      units: assignableUnits,
      hierarchyUnits,
      orgRoleTemplates,
      schools: scopedSchools.map((s) => ({
        id: s.id,
        name: s.name,
        unit_id: s.unit_id,
        organization_id: unitById.get(s.unit_id)?.organization_id ?? null,
      })),
    },
  }
}
