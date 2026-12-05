import { collectDescendantUnitIds, type HierarchyUnitNode } from '@/lib/hierarchy/tree'
import type { UserRole } from '@/types'

export interface ScopeActor {
  id: string
  role: UserRole
  organization_id: string | null
  unit_id: string | null
  school_id: string | null
}

export interface SchoolScopeNode {
  id: string
  unit_id: string
  organization_id?: string | null
}

export interface TargetAssignment {
  role: UserRole
  organization_id: string | null
  unit_id: string | null
  school_id: string | null
}

export function getCreatableRoles(callerRole: UserRole): UserRole[] {
  switch (callerRole) {
    case 'super_admin':
      return ['super_admin', 'organization_admin', 'unit_admin', 'institution_admin', 'teacher', 'analyst', 'auditor']
    case 'organization_admin':
      return ['unit_admin', 'institution_admin', 'teacher', 'analyst', 'auditor']
    case 'unit_admin':
      return ['unit_admin', 'institution_admin', 'teacher', 'analyst', 'auditor']
    case 'institution_admin':
      return ['teacher']
    default:
      return []
  }
}

export function canAccessUserManagement(role: UserRole | undefined | null): boolean {
  return !!role && getCreatableRoles(role).length > 0
}

/**
 * Validate whether `caller` is permitted to assign or manage `target` within the multi-branch tree.
 */
export function validateDelegatedTarget(
  caller: ScopeActor,
  target: TargetAssignment,
  units: HierarchyUnitNode[],
  schools: SchoolScopeNode[]
): { ok: true; normalized: TargetAssignment } | { ok: false; reason: string } {
  const allowedRoles = getCreatableRoles(caller.role)
  if (!allowedRoles.includes(target.role)) {
    return { ok: false, reason: `Your role (${caller.role}) cannot manage accounts with role "${target.role}".` }
  }

  const unitById = new Map(units.map((u) => [u.id, u]))
  const schoolById = new Map(schools.map((s) => [s.id, s]))

  // Validate structural consistency of chosen unit and school
  let resolvedOrgId = target.organization_id
  let resolvedUnitId = target.unit_id
  const resolvedSchoolId = target.school_id

  if (resolvedSchoolId) {
    const school = schoolById.get(resolvedSchoolId)
    if (!school) return { ok: false, reason: 'Selected school does not exist or is inactive.' }
    const schoolUnit = unitById.get(school.unit_id)
    if (!schoolUnit) return { ok: false, reason: 'Selected school has no valid organizational unit.' }
    if (resolvedUnitId && resolvedUnitId !== school.unit_id) {
      const descendants = collectDescendantUnitIds(units, resolvedUnitId, { includeRoot: true })
      if (!descendants.has(school.unit_id)) {
        return { ok: false, reason: 'Selected school does not belong to the chosen organizational unit.' }
      }
    }
    resolvedUnitId = resolvedUnitId ?? school.unit_id
    resolvedOrgId = resolvedOrgId ?? schoolUnit.organization_id
  }

  if (resolvedUnitId) {
    const unit = unitById.get(resolvedUnitId)
    if (!unit) return { ok: false, reason: 'Selected organizational unit does not exist.' }
    if (resolvedOrgId && unit.organization_id !== resolvedOrgId) {
      return { ok: false, reason: 'Selected organizational unit belongs to a different organization.' }
    }
    resolvedOrgId = resolvedOrgId ?? unit.organization_id
  }

  // Enforce role-specific required scope fields
  if (target.role === 'organization_admin' && !resolvedOrgId) {
    return { ok: false, reason: 'Organization administrators require an organization scope.' }
  }
  if (target.role === 'unit_admin' && !resolvedUnitId) {
    return { ok: false, reason: 'Unit administrators require an organizational unit scope.' }
  }
  if ((target.role === 'institution_admin' || target.role === 'teacher') && !resolvedSchoolId) {
    return { ok: false, reason: `${target.role.replace('_', ' ')} accounts require a school assignment.` }
  }

  // Enforce caller subtree boundaries
  if (caller.role === 'organization_admin') {
    if (!caller.organization_id) {
      return { ok: false, reason: 'Caller has no organization scope assigned.' }
    }
    if (resolvedOrgId !== caller.organization_id) {
      return { ok: false, reason: 'You can only manage accounts inside your own organization.' }
    }
    resolvedOrgId = caller.organization_id
  }

  if (caller.role === 'unit_admin') {
    if (!caller.unit_id) {
      return { ok: false, reason: 'Caller has no organizational unit scope assigned.' }
    }
    const callerUnit = unitById.get(caller.unit_id)
    if (!callerUnit) {
      return { ok: false, reason: 'Caller organizational unit not found.' }
    }

    const strictDescendants = collectDescendantUnitIds(units, caller.unit_id, { includeRoot: false })
    const subtreeWithSelf = collectDescendantUnitIds(units, caller.unit_id, { includeRoot: true })

    if (target.role === 'unit_admin') {
      if (!resolvedUnitId || !strictDescendants.has(resolvedUnitId)) {
        return {
          ok: false,
          reason: 'Unit administrators can only assign unit_admin accounts to child units strictly beneath their own unit.',
        }
      }
    } else if (resolvedSchoolId) {
      const school = schoolById.get(resolvedSchoolId)!
      if (!subtreeWithSelf.has(school.unit_id)) {
        return { ok: false, reason: 'Selected school is outside your organizational subtree.' }
      }
    } else if (!resolvedUnitId || !subtreeWithSelf.has(resolvedUnitId)) {
      return { ok: false, reason: 'Selected organizational unit is outside your subtree.' }
    }

    resolvedOrgId = callerUnit.organization_id
  }

  if (caller.role === 'institution_admin') {
    if (!caller.school_id) {
      return { ok: false, reason: 'Caller has no school scope assigned.' }
    }
    if (resolvedSchoolId !== caller.school_id) {
      return { ok: false, reason: 'Institution administrators can only manage teachers for their own school.' }
    }
    const school = schoolById.get(caller.school_id)
    const schoolUnit = school ? unitById.get(school.unit_id) : undefined
    resolvedOrgId = caller.organization_id ?? schoolUnit?.organization_id ?? resolvedOrgId
    resolvedUnitId = caller.unit_id ?? school?.unit_id ?? resolvedUnitId
  }

  return {
    ok: true,
    normalized: {
      role: target.role,
      organization_id: resolvedOrgId,
      unit_id: resolvedUnitId,
      school_id: resolvedSchoolId,
    },
  }
}

export function isUserWithinCallerSubtree(
  caller: ScopeActor,
  targetUser: ScopeActor,
  units: HierarchyUnitNode[],
  schools: SchoolScopeNode[]
): boolean {
  if (targetUser.id === caller.id) return false
  const validation = validateDelegatedTarget(caller, targetUser, units, schools)
  return validation.ok
}
