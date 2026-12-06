import {
  DEFAULT_ROLE_CAPABILITIES,
  hasCapability,
  type Capability,
} from '@/lib/auth/capabilities'
import type { UserRole } from '@/types'

export interface NavItem {
  key: string
  href: string
  icon: string
  roles: UserRole[]
  requiredAny?: Capability[]
}

const UNIT_ROLES: UserRole[] = [
  'super_admin',
  'organization_admin',
  'unit_admin',
  'institution_admin',
  'analyst',
  'auditor',
]

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard',  href: '/dashboard',  icon: 'grid',           roles: [...UNIT_ROLES, 'teacher'] },
  { key: 'schools',    href: '/schools',    icon: 'building',       roles: [...UNIT_ROLES], requiredAny: ['schools:view'] },
  { key: 'teachers',   href: '/teachers',   icon: 'users',          roles: ['super_admin','organization_admin','unit_admin','institution_admin','analyst','auditor'], requiredAny: ['teachers:view'] },
  { key: 'students',   href: '/students',   icon: 'graduation-cap', roles: [...UNIT_ROLES, 'teacher'], requiredAny: ['students:view'] },
  { key: 'attendance', href: '/attendance', icon: 'calendar-check', roles: ['super_admin','organization_admin','unit_admin','institution_admin','teacher'], requiredAny: ['attendance:view', 'attendance:record'] },
  { key: 'inventory',  href: '/inventory',  icon: 'package',        roles: ['super_admin','organization_admin','unit_admin','institution_admin','analyst','auditor'], requiredAny: ['inventory:view'] },
  { key: 'documents',  href: '/documents',  icon: 'folder',         roles: ['super_admin','organization_admin','unit_admin','institution_admin'], requiredAny: ['documents:view'] },
  { key: 'analytics',  href: '/analytics',  icon: 'bar-chart',      roles: ['super_admin','organization_admin','unit_admin','analyst','auditor'], requiredAny: ['analytics:view'] },
  { key: 'aiInsights', href: '/ai',         icon: 'sparkles',       roles: ['super_admin','organization_admin','unit_admin','analyst'], requiredAny: ['ai:view'] },
  { key: 'simulation', href: '/simulation', icon: 'beaker',         roles: ['super_admin','organization_admin','unit_admin','analyst'], requiredAny: ['simulation:run'] },
  { key: 'governance', href: '/governance', icon: 'shield-check',   roles: ['super_admin','organization_admin','unit_admin','auditor'], requiredAny: ['governance:view'] },
  { key: 'monitoring', href: '/monitoring', icon: 'activity',       roles: ['super_admin','analyst'], requiredAny: ['monitoring:view'] },
  { key: 'access',     href: '/access',     icon: 'user-shield',    roles: ['super_admin','organization_admin','unit_admin','institution_admin'], requiredAny: ['users:manage', 'hierarchy:manage'] },
  { key: 'settings',   href: '/settings',   icon: 'settings',       roles: ['super_admin','organization_admin','unit_admin','institution_admin','teacher','analyst','auditor'] },
]

export function getVisibleNavItems(
  role: UserRole | undefined | null,
  capabilities?: readonly Capability[] | null
): NavItem[] {
  if (!role) return []
  const effective =
    capabilities && capabilities.length > 0
      ? capabilities
      : DEFAULT_ROLE_CAPABILITIES[role] ?? []

  return NAV_ITEMS.filter((item) => {
    if (!item.requiredAny || item.requiredAny.length === 0) return true
    return item.requiredAny.some((cap) => hasCapability(effective, cap))
  })
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Administrator',
  organization_admin: 'Organization Administrator',
  unit_admin: 'Organizational Unit Administrator',
  institution_admin: 'Institution Administrator',
  teacher: 'Teacher',
  analyst: 'Analyst',
  auditor: 'Auditor',
}
