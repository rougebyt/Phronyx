import type { UserRole } from '@/types'

export const ALL_CAPABILITIES = [
  'schools:view',
  'schools:create',
  'schools:edit',
  'quality:recalculate',
  'teachers:view',
  'teachers:write',
  'students:view',
  'students:write',
  'academics:write',
  'attendance:view',
  'attendance:record',
  'inventory:view',
  'inventory:write',
  'documents:view',
  'documents:write',
  'analytics:view',
  'reports:export',
  'ai:view',
  'simulation:run',
  'monitoring:view',
  'governance:view',
  'governance:decide',
  'users:manage',
  'hierarchy:manage',
] as const

export type Capability = (typeof ALL_CAPABILITIES)[number]

const CAPABILITY_SET = new Set<string>(ALL_CAPABILITIES)

export interface CapabilityMeta {
  key: Capability
  label: string
  description: string
  group:
    | 'Directory & Facilities'
    | 'Staff & Students'
    | 'Attendance & Documents'
    | 'Analytics & AI'
    | 'Governance & Exports'
    | 'Administration'
}

export const CAPABILITY_CATALOG: CapabilityMeta[] = [
  { key: 'schools:view', label: 'View Schools', description: 'Browse schools and school detail profiles', group: 'Directory & Facilities' },
  { key: 'schools:create', label: 'Create Schools', description: 'Register new schools under hierarchy units', group: 'Directory & Facilities' },
  { key: 'schools:edit', label: 'Edit Schools', description: 'Update school metadata and facility flags', group: 'Directory & Facilities' },
  { key: 'quality:recalculate', label: 'Recalculate Quality', description: 'Trigger live school data quality scoring', group: 'Directory & Facilities' },
  { key: 'inventory:view', label: 'View Inventory', description: 'Inspect school textbook and resource stock levels', group: 'Directory & Facilities' },
  { key: 'inventory:write', label: 'Manage Inventory', description: 'Log resource restocks, issues, and adjustments', group: 'Directory & Facilities' },

  { key: 'teachers:view', label: 'View Teachers', description: 'Browse teacher rosters and assignments', group: 'Staff & Students' },
  { key: 'teachers:write', label: 'Manage Teachers', description: 'Add and edit teacher records and postings', group: 'Staff & Students' },
  { key: 'students:view', label: 'View Students', description: 'Browse enrolled student rosters and profiles', group: 'Staff & Students' },
  { key: 'students:write', label: 'Manage Students', description: 'Register, edit, and bulk-import student records', group: 'Staff & Students' },
  { key: 'academics:write', label: 'Record Grades & Outcomes', description: 'Enter student term academic scores and grades', group: 'Staff & Students' },

  { key: 'attendance:view', label: 'View Attendance', description: 'Open attendance history and class rosters', group: 'Attendance & Documents' },
  { key: 'attendance:record', label: 'Record Attendance', description: 'Submit and update daily student attendance', group: 'Attendance & Documents' },
  { key: 'documents:view', label: 'View Documents', description: 'Browse and download school documents', group: 'Attendance & Documents' },
  { key: 'documents:write', label: 'Manage Documents', description: 'Upload and delete school documents', group: 'Attendance & Documents' },

  { key: 'analytics:view', label: 'View Analytics', description: 'Inspect system metrics, subject scores, and breakdowns', group: 'Analytics & AI' },
  { key: 'ai:view', label: 'View AI Insights', description: 'Inspect SHAP drivers and AI predictions', group: 'Analytics & AI' },
  { key: 'simulation:run', label: 'Run Policy Simulation', description: 'Model what-if resource and attendance scenarios', group: 'Analytics & AI' },
  { key: 'monitoring:view', label: 'View AI Monitoring', description: 'Inspect model PSI drift logs and training metrics', group: 'Analytics & AI' },

  { key: 'governance:view', label: 'View Governance', description: 'Inspect pending AI queues and immutable audit logs', group: 'Governance & Exports' },
  { key: 'governance:decide', label: 'Approve / Override AI Decisions', description: 'Submit human review decisions and batch triage', group: 'Governance & Exports' },
  { key: 'reports:export', label: 'Export CSV Reports', description: 'Download CSV exports from analytics and governance', group: 'Governance & Exports' },

  { key: 'users:manage', label: 'Manage Subordinate Users', description: 'Create accounts, set permissions, and reset passwords', group: 'Administration' },
  { key: 'hierarchy:manage', label: 'Manage Hierarchy & Templates', description: 'Create organizational units and edit role policy templates', group: 'Administration' },
]

export const DEFAULT_ROLE_CAPABILITIES: Record<UserRole, Capability[]> = {
  super_admin: [...ALL_CAPABILITIES],
  organization_admin: ALL_CAPABILITIES.filter((c) => c !== 'monitoring:view'),
  unit_admin: ALL_CAPABILITIES.filter(
    (c) => c !== 'monitoring:view' && c !== 'hierarchy:manage'
  ),
  institution_admin: [
    'schools:view',
    'schools:edit',
    'quality:recalculate',
    'inventory:view',
    'inventory:write',
    'teachers:view',
    'teachers:write',
    'students:view',
    'students:write',
    'academics:write',
    'attendance:view',
    'attendance:record',
    'documents:view',
    'documents:write',
    'reports:export',
    'users:manage',
  ],
  teacher: [
    'students:view',
    'academics:write',
    'attendance:view',
    'attendance:record',
  ],
  analyst: [
    'schools:view',
    'teachers:view',
    'students:view',
    'inventory:view',
    'analytics:view',
    'reports:export',
    'ai:view',
    'simulation:run',
    'monitoring:view',
  ],
  auditor: [
    'schools:view',
    'teachers:view',
    'students:view',
    'inventory:view',
    'analytics:view',
    'reports:export',
    'governance:view',
  ],
}

export function isValidCapability(value: string): value is Capability {
  return CAPABILITY_SET.has(value)
}

export function normalizeCapabilities(list: readonly string[] | null | undefined): Capability[] {
  if (!list || list.length === 0) return []
  return Array.from(new Set(list.filter(isValidCapability)))
}

/**
 * Resolve final active capabilities for a user:
 * super_admin always holds every capability.
 * Otherwise: ((orgTemplate ?? systemDefault) ∪ grants) \ revokes.
 */
export function resolveEffectiveCapabilities(params: {
  role: UserRole
  orgTemplateCapabilities?: readonly string[] | null
  grants?: readonly string[] | null
  revokes?: readonly string[] | null
}): Capability[] {
  if (params.role === 'super_admin') {
    return [...ALL_CAPABILITIES]
  }

  const base =
    params.orgTemplateCapabilities && params.orgTemplateCapabilities.length > 0
      ? normalizeCapabilities(params.orgTemplateCapabilities)
      : [...(DEFAULT_ROLE_CAPABILITIES[params.role] ?? [])]

  const effective = new Set<Capability>(base)
  for (const grant of normalizeCapabilities(params.grants)) {
    effective.add(grant)
  }
  for (const revoke of normalizeCapabilities(params.revokes)) {
    effective.delete(revoke)
  }

  return ALL_CAPABILITIES.filter((cap) => effective.has(cap))
}

/**
 * Compute minimal (grants, revokes) diff between a desired set of capabilities and the active baseline template.
 */
export function computeCapabilityOverrides(params: {
  role: UserRole
  desiredCapabilities: readonly string[]
  orgTemplateCapabilities?: readonly string[] | null
}): { grants: Capability[]; revokes: Capability[] } {
  if (params.role === 'super_admin') {
    return { grants: [], revokes: [] }
  }

  const baseline = new Set<Capability>(
    params.orgTemplateCapabilities && params.orgTemplateCapabilities.length > 0
      ? normalizeCapabilities(params.orgTemplateCapabilities)
      : DEFAULT_ROLE_CAPABILITIES[params.role] ?? []
  )
  const desired = new Set<Capability>(normalizeCapabilities(params.desiredCapabilities))

  const grants: Capability[] = []
  const revokes: Capability[] = []

  for (const cap of desired) {
    if (!baseline.has(cap)) grants.push(cap)
  }
  for (const cap of baseline) {
    if (!desired.has(cap)) revokes.push(cap)
  }

  return { grants, revokes }
}

/**
 * Guardrail: validate that every capability granted to a subordinate is held by the creator,
 * unless the creator is super_admin.
 */
export function validateCreatorCapabilityDelegation(params: {
  creatorRole: UserRole
  creatorCapabilities: readonly Capability[]
  targetRole: UserRole
  targetEffectiveCapabilities: readonly Capability[]
}): { ok: true } | { ok: false; reason: string } {
  if (params.creatorRole === 'super_admin') {
    return { ok: true }
  }

  if (params.targetRole === 'super_admin') {
    return { ok: false, reason: 'Only Super Administrators can assign the Super Administrator role.' }
  }

  const creatorSet = new Set<Capability>(params.creatorCapabilities)
  const unauthorized = params.targetEffectiveCapabilities.filter((cap) => !creatorSet.has(cap))

  if (unauthorized.length > 0) {
    return {
      ok: false,
      reason: `You cannot grant permissions you do not hold (${unauthorized.slice(0, 3).join(', ')}).`,
    }
  }

  return { ok: true }
}

export function hasCapability(
  capabilities: readonly string[] | null | undefined,
  capability: Capability
): boolean {
  if (!capabilities) return false
  return capabilities.includes(capability)
}
