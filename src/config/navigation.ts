import type { UserRole } from '@/types'

export interface NavItem {
  key: string
  href: string
  icon: string
  roles: UserRole[]
}

export const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    href: '/dashboard',
    icon: 'grid',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'kebele_officer', 'school_admin', 'teacher', 'analyst', 'auditor'],
  },
  {
    key: 'schools',
    href: '/schools',
    icon: 'building',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'kebele_officer', 'school_admin', 'analyst', 'auditor'],
  },
  {
    key: 'teachers',
    href: '/teachers',
    icon: 'users',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'school_admin', 'analyst', 'auditor'],
  },
  {
    key: 'students',
    href: '/students',
    icon: 'graduation-cap',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'kebele_officer', 'school_admin', 'teacher', 'analyst', 'auditor'],
  },
  {
    key: 'attendance',
    href: '/attendance',
    icon: 'calendar-check',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'kebele_officer', 'school_admin', 'teacher'],
  },
  {
    key: 'inventory',
    href: '/inventory',
    icon: 'package',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'school_admin', 'analyst', 'auditor'],
  },
  {
    key: 'documents',
    href: '/documents',
    icon: 'folder',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'school_admin'],
  },
  {
    key: 'analytics',
    href: '/analytics',
    icon: 'bar-chart',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'analyst', 'auditor'],
  },
  {
    key: 'aiInsights',
    href: '/ai',
    icon: 'sparkles',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'analyst'],
  },
  {
    key: 'governance',
    href: '/governance',
    icon: 'shield-check',
    roles: ['super_admin', 'zone_admin', 'woreda_admin', 'auditor'],
  },
  {
    key: 'monitoring',
    href: '/monitoring',
    icon: 'activity',
    roles: ['super_admin', 'analyst'],
  },
  {
    key: 'settings',
    href: '/settings',
    icon: 'settings',
    roles: ['super_admin'],
  },
]

export function getVisibleNavItems(role: UserRole | undefined): NavItem[] {
  if (!role) return []
  return NAV_ITEMS.filter((item) => item.roles.includes(role))
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin:    'Super Administrator',
  zone_admin:     'Zone Administrator',
  woreda_admin:   'Woreda Administrator',
  kebele_officer: 'Kebele Officer',
  school_admin:   'School Administrator',
  teacher:        'Teacher',
  analyst:        'Analyst',
  auditor:        'Auditor',
}
