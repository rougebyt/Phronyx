import { describe, expect, it } from 'vitest'
import { validateDelegatedTarget, type ScopeActor, type SchoolScopeNode } from './delegation'
import type { HierarchyUnitNode } from '@/lib/hierarchy/tree'

const units: HierarchyUnitNode[] = [
  { id: 'fed', organization_id: 'org-1', parent_unit_id: null, level_id: 'l0', name: 'Federal', code: 'FED' },
  { id: 'reg-1', organization_id: 'org-1', parent_unit_id: 'fed', level_id: 'l1', name: 'Region 1', code: 'R1' },
  { id: 'reg-2', organization_id: 'org-1', parent_unit_id: 'fed', level_id: 'l1', name: 'Region 2', code: 'R2' },
  { id: 'zone-1a', organization_id: 'org-1', parent_unit_id: 'reg-1', level_id: 'l2', name: 'Zone 1A', code: 'Z1A' },
  { id: 'zone-2a', organization_id: 'org-1', parent_unit_id: 'reg-2', level_id: 'l2', name: 'Zone 2A', code: 'Z2A' },
  { id: 'dist-1a1', organization_id: 'org-1', parent_unit_id: 'zone-1a', level_id: 'l3', name: 'District 1A1', code: 'D1A1' },
  { id: 'other-org', organization_id: 'org-2', parent_unit_id: null, level_id: 'l0', name: 'Other Org', code: 'O2' },
]

const schools: SchoolScopeNode[] = [
  { id: 'sch-1a1', unit_id: 'dist-1a1' },
  { id: 'sch-2a', unit_id: 'zone-2a' },
]

const region1Admin: ScopeActor = {
  id: 'u-reg1',
  role: 'unit_admin',
  organization_id: 'org-1',
  unit_id: 'reg-1',
  school_id: null,
}

const zone1aAdmin: ScopeActor = {
  id: 'u-zone1a',
  role: 'unit_admin',
  organization_id: 'org-1',
  unit_id: 'zone-1a',
  school_id: null,
}

const schoolAdmin: ScopeActor = {
  id: 'u-sch1',
  role: 'institution_admin',
  organization_id: 'org-1',
  unit_id: 'dist-1a1',
  school_id: 'sch-1a1',
}

describe('delegated hierarchy user creation rules', () => {
  it('allows region admin to create zone admin strictly below them', () => {
    const res = validateDelegatedTarget(
      region1Admin,
      { role: 'unit_admin', organization_id: 'org-1', unit_id: 'zone-1a', school_id: null },
      units,
      schools
    )
    expect(res.ok).toBe(true)
  })

  it('prevents unit_admin from creating peer unit_admin on their own unit or sibling branch', () => {
    const peerSameUnit = validateDelegatedTarget(
      zone1aAdmin,
      { role: 'unit_admin', organization_id: 'org-1', unit_id: 'zone-1a', school_id: null },
      units,
      schools
    )
    expect(peerSameUnit.ok).toBe(false)

    const siblingZone = validateDelegatedTarget(
      zone1aAdmin,
      { role: 'unit_admin', organization_id: 'org-1', unit_id: 'zone-2a', school_id: null },
      units,
      schools
    )
    expect(siblingZone.ok).toBe(false)

    const parentRegion = validateDelegatedTarget(
      zone1aAdmin,
      { role: 'unit_admin', organization_id: 'org-1', unit_id: 'reg-1', school_id: null },
      units,
      schools
    )
    expect(parentRegion.ok).toBe(false)
  })

  it('prevents zone admin from assigning teachers to schools in another region', () => {
    const crossBranch = validateDelegatedTarget(
      zone1aAdmin,
      { role: 'teacher', organization_id: 'org-1', unit_id: 'zone-2a', school_id: 'sch-2a' },
      units,
      schools
    )
    expect(crossBranch.ok).toBe(false)
  })

  it('allows institution_admin to create teachers for their own school only', () => {
    const ownTeacher = validateDelegatedTarget(
      schoolAdmin,
      { role: 'teacher', organization_id: null, unit_id: null, school_id: 'sch-1a1' },
      units,
      schools
    )
    expect(ownTeacher.ok).toBe(true)

    const nonTeacher = validateDelegatedTarget(
      schoolAdmin,
      { role: 'analyst', organization_id: 'org-1', unit_id: 'dist-1a1', school_id: 'sch-1a1' },
      units,
      schools
    )
    expect(nonTeacher.ok).toBe(false)
  })
})
