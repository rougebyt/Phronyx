import type { UserRole } from '@/types'

export interface NavItem {
  key: string
  href: string
  icon: string
  roles: UserRole[]
}

const UNIT_ROLES: UserRole[] = ['super_admin', 'organization_admin', 'unit_admin', 'institution_admin', 'analyst', 'auditor']

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard',  href: '/dashboard',  icon: 'grid',           roles: [...UNIT_ROLES, 'teacher'] },
  { key: 'schools',    href: '/schools',    icon: 'building',       roles: [...UNIT_ROLES] },
  { key: 'teachers',   href: '/teachers',   icon: 'users',          roles: ['super_admin','organization_admin','unit_admin','institution_admin','analyst','auditor'] },
  { key: 'students',   href: '/students',   icon: 'graduation-cap', roles: [...UNIT_ROLES, 'teacher'] },
  { key: 'attendance', href: '/attendance', icon: 'calendar-check', roles: ['super_admin','organization_admin','unit_admin','institution_admin','teacher'] },
  { key: 'inventory',  href: '/inventory',  icon: 'package',        roles: ['super_admin','organization_admin','unit_admin','institution_admin','analyst','auditor'] },
  { key: 'documents',  href: '/documents',  icon: 'folder',         roles: ['super_admin','organization_admin','unit_admin','institution_admin'] },
  { key: 'analytics',  href: '/analytics',  icon: 'bar-chart',      roles: ['super_admin','organization_admin','unit_admin','analyst','auditor'] },
  { key: 'aiInsights', href: '/ai',         icon: 'sparkles',       roles: ['super_admin','organization_admin','unit_admin','analyst'] },
  { key: 'simulation', href: '/simulation', icon: 'beaker',         roles: ['super_admin','organization_admin','unit_admin'] },
  { key: 'governance', href: '/governance', icon: 'shield-check',   roles: ['super_admin','organization_admin','unit_admin','auditor'] },
  { key: 'monitoring', href: '/monitoring', icon: 'activity',       roles: ['super_admin','analyst'] },
  { key: 'settings',   href: '/settings',   icon: 'settings',       roles: ['super_admin','organization_admin','unit_admin','institution_admin','teacher','analyst','auditor'] },
]

export function getVisibleNavItems(role: UserRole | undefined): NavItem[] {
  if (!role) return []
  return NAV_ITEMS.filter((item) => item.roles.includes(role))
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