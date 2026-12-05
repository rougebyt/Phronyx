import { describe, expect, it } from 'vitest'
import {
  buildScopedUnitOptions,
  collectDescendantUnitIds,
  type HierarchyLevelNode,
  type HierarchyUnitNode,
} from './tree'

const levels: HierarchyLevelNode[] = [
  { id: 'lvl-0', organization_id: 'org-1', name: 'federal', label: 'Federal', sort_order: 0 },
  { id: 'lvl-1', organization_id: 'org-1', name: 'region', label: 'Region', sort_order: 1 },
  { id: 'lvl-2', organization_id: 'org-1', name: 'zone', label: 'Zone', sort_order: 2 },
  { id: 'lvl-3', organization_id: 'org-1', name: 'district', label: 'District', sort_order: 3 },
]

const units: HierarchyUnitNode[] = [
  { id: 'fed', organization_id: 'org-1', parent_unit_id: null, level_id: 'lvl-0', name: 'Federal Ministry', code: 'FED' },
  { id: 'reg-a', organization_id: 'org-1', parent_unit_id: 'fed', level_id: 'lvl-1', name: 'Region A', code: 'REG-A' },
  { id: 'reg-b', organization_id: 'org-1', parent_unit_id: 'fed', level_id: 'lvl-1', name: 'Region B', code: 'REG-B' },
  { id: 'zone-a1', organization_id: 'org-1', parent_unit_id: 'reg-a', level_id: 'lvl-2', name: 'Zone A1', code: 'ZA1' },
  { id: 'zone-b1', organization_id: 'org-1', parent_unit_id: 'reg-b', level_id: 'lvl-2', name: 'Zone B1', code: 'ZB1' },
  { id: 'dist-a1', organization_id: 'org-1', parent_unit_id: 'zone-a1', level_id: 'lvl-3', name: 'District 1', code: 'DA1' },
  { id: 'dist-b1', organization_id: 'org-1', parent_unit_id: 'zone-b1', level_id: 'lvl-3', name: 'District 1', code: 'DB1' },
]

describe('hierarchy tree helpers', () => {
  it('isolates subtree descendants across sibling branches at the same level', () => {
    const zoneA1Scope = collectDescendantUnitIds(units, 'zone-a1')
    expect([...zoneA1Scope]).toEqual(['zone-a1', 'dist-a1'])
    expect(zoneA1Scope.has('zone-b1')).toBe(false)
    expect(zoneA1Scope.has('dist-b1')).toBe(false)
    expect(zoneA1Scope.has('reg-a')).toBe(false)
  })

  it('can exclude root unit for strict downward delegation', () => {
    const strictChildren = collectDescendantUnitIds(units, 'reg-a', { includeRoot: false })
    expect(strictChildren.has('reg-a')).toBe(false)
    expect(strictChildren.has('zone-a1')).toBe(true)
    expect(strictChildren.has('dist-a1')).toBe(true)
  })

  it('builds disambiguated full paths even when leaf names match across regions', () => {
    const allOptions = buildScopedUnitOptions(units, levels, { organizationId: 'org-1' })
    const paths = allOptions.map((o) => o.path)
    expect(paths).toContain('Federal Ministry / Region A / Zone A1 / District 1')
    expect(paths).toContain('Federal Ministry / Region B / Zone B1 / District 1')
  })
})
