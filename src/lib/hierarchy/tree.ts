export interface HierarchyUnitNode {
  id: string
  organization_id: string
  parent_unit_id: string | null
  level_id: string
  name: string
  code: string | null
  is_active?: boolean
}

export interface HierarchyLevelNode {
  id: string
  organization_id: string
  name: string
  label: string
  sort_order: number
}

export interface UnitOptionWithPath {
  id: string
  name: string
  code: string | null
  organization_id: string
  parent_unit_id: string | null
  level_id: string
  level_label: string
  depth: number
  path: string
}

/**
 * Collect the root unit ID and all recursive descendant unit IDs beneath it.
 */
export function collectDescendantUnitIds(
  units: HierarchyUnitNode[],
  rootUnitId: string,
  options: { includeRoot?: boolean } = {}
): Set<string> {
  const { includeRoot = true } = options
  const childrenByParent = new Map<string, string[]>()
  for (const unit of units) {
    if (!unit.parent_unit_id) continue
    const list = childrenByParent.get(unit.parent_unit_id) ?? []
    list.push(unit.id)
    childrenByParent.set(unit.parent_unit_id, list)
  }

  const visited = new Set<string>()
  const queue: string[] = [rootUnitId]
  while (queue.length > 0) {
    const current = queue.shift()!
    if (visited.has(current)) continue
    visited.add(current)
    for (const childId of childrenByParent.get(current) ?? []) {
      queue.push(childId)
    }
  }

  if (!includeRoot) {
    visited.delete(rootUnitId)
  }
  return visited
}

/**
 * Build full parent-to-child breadcrumb path strings (e.g. "State 1 / County 02 / District 05").
 */
export function buildUnitPath(
  unitId: string,
  unitById: Map<string, HierarchyUnitNode>
): { path: string; depth: number } {
  const names: string[] = []
  const seen = new Set<string>()
  let cursor = unitById.get(unitId)

  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id)
    names.unshift(cursor.name)
    cursor = cursor.parent_unit_id ? unitById.get(cursor.parent_unit_id) : undefined
  }

  return {
    path: names.join(' / '),
    depth: Math.max(0, names.length - 1),
  }
}

/**
 * Return unit options filtered to an optional organization or subtree root, sorted by full path.
 */
export function buildScopedUnitOptions(
  units: HierarchyUnitNode[],
  levels: HierarchyLevelNode[],
  filter: {
    organizationId?: string | null
    rootUnitId?: string | null
    includeRoot?: boolean
  } = {}
): UnitOptionWithPath[] {
  const unitById = new Map(units.map((u) => [u.id, u]))
  const levelById = new Map(levels.map((l) => [l.id, l]))

  let allowedIds: Set<string> | null = null
  if (filter.rootUnitId) {
    allowedIds = collectDescendantUnitIds(units, filter.rootUnitId, {
      includeRoot: filter.includeRoot ?? true,
    })
  }

  const options: UnitOptionWithPath[] = []
  for (const unit of units) {
    if (unit.is_active === false) continue
    if (filter.organizationId && unit.organization_id !== filter.organizationId) continue
    if (allowedIds && !allowedIds.has(unit.id)) continue

    const { path, depth } = buildUnitPath(unit.id, unitById)
    const level = levelById.get(unit.level_id)
    options.push({
      id: unit.id,
      name: unit.name,
      code: unit.code,
      organization_id: unit.organization_id,
      parent_unit_id: unit.parent_unit_id,
      level_id: unit.level_id,
      level_label: level?.label ?? 'Unit',
      depth,
      path,
    })
  }

  return options.sort((a, b) => a.path.localeCompare(b.path))
}
