'use server'

import { fetchAllRows } from '@/lib/supabase/paginate'
import { DATA_MODE } from '@/config/data-mode'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAuthorizedCapability } from '@/lib/auth/permissions'
import {
  computeCapabilityOverrides,
  normalizeCapabilities,
  resolveEffectiveCapabilities,
  validateCreatorCapabilityDelegation,
  type Capability,
} from '@/lib/auth/capabilities'
import type { HierarchyUnitNode } from '@/lib/hierarchy/tree'
import {
  isUserWithinCallerSubtree,
  validateDelegatedTarget,
  type SchoolScopeNode,
  type ScopeActor,
} from './delegation'
import type { UserRole } from '@/types'

const ALL_ROLES: [UserRole, ...UserRole[]] = [
  'super_admin',
  'organization_admin',
  'unit_admin',
  'institution_admin',
  'teacher',
  'analyst',
  'auditor',
]

const CreateUserSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  password: z.string().min(12, 'Temporary password must be at least 12 characters'),
  role: z.enum(ALL_ROLES),
  organization_id: z.string().uuid().nullable(),
  unit_id: z.string().uuid().nullable(),
  school_id: z.string().uuid().nullable(),
})

const UpdateUserSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(ALL_ROLES),
  organization_id: z.string().uuid().nullable(),
  unit_id: z.string().uuid().nullable(),
  school_id: z.string().uuid().nullable(),
})

const ResetUserPasswordSchema = z.object({
  user_id: z.string().uuid(),
  temporary_password: z.string().min(12, 'Temporary password must be at least 12 characters'),
})

const CreateUnitSchema = z.object({
  organization_id: z.string().uuid('Select an organization'),
  parent_unit_id: z.string().uuid().nullable(),
  level_id: z.string().uuid('Select a hierarchy level'),
  name: z.string().trim().min(2, 'Unit name is required'),
  code: z.string().trim().optional(),
})

const UpdateOrgTemplateSchema = z.object({
  organization_id: z.string().uuid('Select an organization'),
  role: z.enum([
    'organization_admin',
    'unit_admin',
    'institution_admin',
    'teacher',
    'analyst',
    'auditor',
  ]),
})

export type ManageUserState = {
  error: string | null
  success: boolean
}

function optionalUuid(value: FormDataEntryValue | null): string | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  return raw || null
}

function parseCapabilitiesJson(raw: FormDataEntryValue | null): Capability[] | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    return normalizeCapabilities(parsed.map(String))
  } catch {
    return null
  }
}

async function loadHierarchyContext(supabaseAdmin: ReturnType<typeof createAdminClient>) {
  const [units, schools] = await Promise.all([
    fetchAllRows((from, to) =>
      supabaseAdmin
        .from('organizational_units')
        .select('id, organization_id, parent_unit_id, level_id, name, code, is_active')
        .eq('is_active', true)
        .order('id')
        .range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabaseAdmin
        .from('schools')
        .select('id, unit_id')
        .eq('operational_status', 'active')
        .eq('data_mode', DATA_MODE)
        .order('id')
        .range(from, to)
    ),
  ])

  return {
    units: units as HierarchyUnitNode[],
    schools: schools as SchoolScopeNode[],
  }
}

async function loadOrgRoleTemplate(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  organizationId: string | null,
  role: UserRole
): Promise<string[] | null> {
  if (!organizationId || role === 'super_admin') return null
  const { data, error } = await supabaseAdmin
    .from('organization_role_templates')
    .select('capabilities')
    .eq('organization_id', organizationId)
    .eq('role', role)
    .maybeSingle()

  if (error || !data || !Array.isArray(data.capabilities)) return null
  return data.capabilities as string[]
}

function toScopeActor(userId: string, profile: {
  role: UserRole
  organization_id: string | null
  unit_id: string | null
  school_id: string | null
}): ScopeActor {
  return {
    id: userId,
    role: profile.role,
    organization_id: profile.organization_id,
    unit_id: profile.unit_id,
    school_id: profile.school_id,
  }
}

export async function createManagedUserAction(
  _prev: ManageUserState,
  formData: FormData
): Promise<ManageUserState> {
  const auth = await requireAuthorizedCapability('users:manage')
  if (auth.error !== null) {
    return { error: auth.error, success: false }
  }

  const parsed = CreateUserSchema.safeParse({
    full_name: formData.get('full_name'),
    email: formData.get('email'),
    password: formData.get('password'),
    role: formData.get('role'),
    organization_id: optionalUuid(formData.get('organization_id')),
    unit_id: optionalUuid(formData.get('unit_id')),
    school_id: optionalUuid(formData.get('school_id')),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid user details', success: false }
  }

  let supabaseAdmin
  try {
    supabaseAdmin = createAdminClient()
  } catch {
    return { error: 'Admin service role key is not configured on this server.', success: false }
  }

  const { units, schools } = await loadHierarchyContext(supabaseAdmin)
  const caller = toScopeActor(auth.userId, auth.profile)
  const validation = validateDelegatedTarget(
    caller,
    {
      role: parsed.data.role,
      organization_id: parsed.data.organization_id,
      unit_id: parsed.data.unit_id,
      school_id: parsed.data.school_id,
    },
    units,
    schools
  )

  if (!validation.ok) {
    return { error: validation.reason, success: false }
  }

  const orgTemplate = await loadOrgRoleTemplate(
    supabaseAdmin,
    validation.normalized.organization_id,
    validation.normalized.role
  )

  const desiredCaps = parseCapabilitiesJson(formData.get('capabilities_json'))
  const { grants, revokes } = desiredCaps
    ? computeCapabilityOverrides({
        role: validation.normalized.role,
        desiredCapabilities: desiredCaps,
        orgTemplateCapabilities: orgTemplate,
      })
    : { grants: [], revokes: [] }

  const effectiveTargetCaps = resolveEffectiveCapabilities({
    role: validation.normalized.role,
    orgTemplateCapabilities: orgTemplate,
    grants,
    revokes,
  })

  const delegationCheck = validateCreatorCapabilityDelegation({
    creatorRole: auth.profile.role,
    creatorCapabilities: auth.capabilities,
    targetRole: validation.normalized.role,
    targetEffectiveCapabilities: effectiveTargetCaps,
  })
  if (!delegationCheck.ok) {
    return { error: delegationCheck.reason, success: false }
  }

  const { data: createdAuth, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.full_name },
  })

  if (authError || !createdAuth.user) {
    return { error: authError?.message ?? 'Failed to create authentication account', success: false }
  }

  const { error: profileError } = await supabaseAdmin.from('user_profiles').insert({
    id: createdAuth.user.id,
    full_name: parsed.data.full_name,
    role: validation.normalized.role,
    organization_id: validation.normalized.organization_id,
    unit_id: validation.normalized.unit_id,
    school_id: validation.normalized.school_id,
    capability_grants: grants,
    capability_revokes: revokes,
    is_active: true,
    must_change_credentials: true,
  })

  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id)
    return { error: `Failed to create profile: ${profileError.message}`, success: false }
  }

  revalidatePath('/access')
  revalidatePath('/settings')
  return { error: null, success: true }
}

export async function updateManagedUserAction(
  _prev: ManageUserState,
  formData: FormData
): Promise<ManageUserState> {
  const auth = await requireAuthorizedCapability('users:manage')
  if (auth.error !== null) {
    return { error: auth.error, success: false }
  }

  const parsed = UpdateUserSchema.safeParse({
    user_id: formData.get('user_id'),
    role: formData.get('role'),
    organization_id: optionalUuid(formData.get('organization_id')),
    unit_id: optionalUuid(formData.get('unit_id')),
    school_id: optionalUuid(formData.get('school_id')),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid role assignment', success: false }
  }

  let supabaseAdmin
  try {
    supabaseAdmin = createAdminClient()
  } catch {
    return { error: 'Admin service role key is not configured on this server.', success: false }
  }

  const { data: target } = await supabaseAdmin
    .from('user_profiles')
    .select('id, role, organization_id, unit_id, school_id, capability_grants, capability_revokes')
    .eq('id', parsed.data.user_id)
    .maybeSingle()

  if (!target) return { error: 'Target user not found.', success: false }

  const { units, schools } = await loadHierarchyContext(supabaseAdmin)
  const caller = toScopeActor(auth.userId, auth.profile)

  if (!isUserWithinCallerSubtree(caller, target as ScopeActor, units, schools)) {
    return { error: 'You are not authorized to modify this user.', success: false }
  }

  const validation = validateDelegatedTarget(
    caller,
    {
      role: parsed.data.role,
      organization_id: parsed.data.organization_id,
      unit_id: parsed.data.unit_id,
      school_id: parsed.data.school_id,
    },
    units,
    schools
  )
  if (!validation.ok) {
    return { error: validation.reason, success: false }
  }

  const orgTemplate = await loadOrgRoleTemplate(
    supabaseAdmin,
    validation.normalized.organization_id,
    validation.normalized.role
  )

  const desiredCaps = parseCapabilitiesJson(formData.get('capabilities_json'))
  const existingGrants = (target.capability_grants as string[] | undefined) ?? []
  const existingRevokes = (target.capability_revokes as string[] | undefined) ?? []

  const { grants, revokes } = desiredCaps
    ? computeCapabilityOverrides({
        role: validation.normalized.role,
        desiredCapabilities: desiredCaps,
        orgTemplateCapabilities: orgTemplate,
      })
    : { grants: existingGrants, revokes: existingRevokes }

  const effectiveTargetCaps = resolveEffectiveCapabilities({
    role: validation.normalized.role,
    orgTemplateCapabilities: orgTemplate,
    grants,
    revokes,
  })

  const delegationCheck = validateCreatorCapabilityDelegation({
    creatorRole: auth.profile.role,
    creatorCapabilities: auth.capabilities,
    targetRole: validation.normalized.role,
    targetEffectiveCapabilities: effectiveTargetCaps,
  })
  if (!delegationCheck.ok) {
    return { error: delegationCheck.reason, success: false }
  }

  const { error } = await supabaseAdmin
    .from('user_profiles')
    .update({
      role: validation.normalized.role,
      organization_id: validation.normalized.organization_id,
      unit_id: validation.normalized.unit_id,
      school_id: validation.normalized.school_id,
      capability_grants: grants,
      capability_revokes: revokes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.data.user_id)

  if (error) {
    return { error: `Failed to update user: ${error.message}`, success: false }
  }

  revalidatePath('/access')
  revalidatePath('/settings')
  return { error: null, success: true }
}

export async function resetManagedUserPasswordAction(
  _prev: ManageUserState,
  formData: FormData
): Promise<ManageUserState> {
  const auth = await requireAuthorizedCapability('users:manage')
  if (auth.error !== null) {
    return { error: auth.error, success: false }
  }

  const parsed = ResetUserPasswordSchema.safeParse({
    user_id: formData.get('user_id'),
    temporary_password: formData.get('temporary_password'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid temporary password', success: false }
  }

  let supabaseAdmin
  try {
    supabaseAdmin = createAdminClient()
  } catch {
    return { error: 'Admin service role key is not configured on this server.', success: false }
  }

  const { data: target } = await supabaseAdmin
    .from('user_profiles')
    .select('id, role, organization_id, unit_id, school_id')
    .eq('id', parsed.data.user_id)
    .maybeSingle()

  if (!target) return { error: 'Target user not found.', success: false }

  const { units, schools } = await loadHierarchyContext(supabaseAdmin)
  const caller = toScopeActor(auth.userId, auth.profile)

  if (!isUserWithinCallerSubtree(caller, target as ScopeActor, units, schools)) {
    return { error: 'You are not authorized to reset credentials for this user.', success: false }
  }

  const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(parsed.data.user_id, {
    password: parsed.data.temporary_password,
  })
  if (authError) {
    return { error: authError.message || 'Failed to reset user password', success: false }
  }

  await supabaseAdmin
    .from('user_profiles')
    .update({ must_change_credentials: true, updated_at: new Date().toISOString() })
    .eq('id', parsed.data.user_id)

  revalidatePath('/access')
  return { error: null, success: true }
}

export async function toggleUserActiveAction(
  targetUserId: string,
  nextActive: boolean
): Promise<{ error: string | null }> {
  const auth = await requireAuthorizedCapability('users:manage')
  if (auth.error !== null) return { error: auth.error }
  if (targetUserId === auth.userId) return { error: 'You cannot change your own account status' }

  let supabaseAdmin
  try {
    supabaseAdmin = createAdminClient()
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Admin client unavailable' }
  }

  const { data: target } = await supabaseAdmin
    .from('user_profiles')
    .select('id, role, organization_id, unit_id, school_id')
    .eq('id', targetUserId)
    .maybeSingle()

  if (!target) return { error: 'User not found' }

  const { units, schools } = await loadHierarchyContext(supabaseAdmin)
  const caller = toScopeActor(auth.userId, auth.profile)

  if (!isUserWithinCallerSubtree(caller, target as ScopeActor, units, schools)) {
    return { error: 'This user is outside your scope' }
  }

  const { error } = await supabaseAdmin
    .from('user_profiles')
    .update({ is_active: nextActive, updated_at: new Date().toISOString() })
    .eq('id', targetUserId)
  if (error) return { error: error.message }

  revalidatePath('/access')
  return { error: null }
}

export async function createOrganizationalUnitAction(
  _prev: ManageUserState,
  formData: FormData
): Promise<ManageUserState> {
  const auth = await requireAuthorizedCapability('hierarchy:manage')
  if (auth.error !== null) {
    return { error: auth.error, success: false }
  }

  const parsed = CreateUnitSchema.safeParse({
    organization_id: formData.get('organization_id'),
    parent_unit_id: optionalUuid(formData.get('parent_unit_id')),
    level_id: formData.get('level_id'),
    name: formData.get('name'),
    code: formData.get('code') || undefined,
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid organizational unit details', success: false }
  }

  if (auth.profile.role !== 'super_admin' && auth.profile.organization_id !== parsed.data.organization_id) {
    return { error: 'You can only add units inside your own organization.', success: false }
  }

  const { error } = await auth.supabase.from('organizational_units').insert({
    organization_id: parsed.data.organization_id,
    parent_unit_id: parsed.data.parent_unit_id,
    level_id: parsed.data.level_id,
    name: parsed.data.name,
    code: parsed.data.code || null,
    is_active: true,
  })

  if (error) {
    return { error: `Failed to create organizational unit: ${error.message}`, success: false }
  }

  revalidatePath('/access')
  revalidatePath('/schools')
  revalidatePath('/analytics')
  return { error: null, success: true }
}

export async function updateOrgRoleTemplateAction(
  _prev: ManageUserState,
  formData: FormData
): Promise<ManageUserState> {
  const auth = await requireAuthorizedCapability('hierarchy:manage')
  if (auth.error !== null) {
    return { error: auth.error, success: false }
  }

  const parsed = UpdateOrgTemplateSchema.safeParse({
    organization_id: formData.get('organization_id'),
    role: formData.get('role'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid policy template input', success: false }
  }

  if (auth.profile.role !== 'super_admin' && auth.profile.organization_id !== parsed.data.organization_id) {
    return { error: 'You can only update role templates inside your own organization.', success: false }
  }

  const desiredCaps = parseCapabilitiesJson(formData.get('capabilities_json')) ?? []
  const delegationCheck = validateCreatorCapabilityDelegation({
    creatorRole: auth.profile.role,
    creatorCapabilities: auth.capabilities,
    targetRole: parsed.data.role,
    targetEffectiveCapabilities: desiredCaps,
  })
  if (!delegationCheck.ok) {
    return { error: delegationCheck.reason, success: false }
  }

  const { error } = await auth.supabase
    .from('organization_role_templates')
    .upsert(
      {
        organization_id: parsed.data.organization_id,
        role: parsed.data.role,
        capabilities: desiredCaps,
        updated_by: auth.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,role' }
    )

  if (error) {
    return { error: `Failed to save role policy template: ${error.message}`, success: false }
  }

  revalidatePath('/access')
  revalidatePath('/', 'layout')
  return { error: null, success: true }
}
