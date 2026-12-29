import Link from 'next/link'
import { enforcePageCapability } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { getSettingsAdminData } from '@/features/settings/queries'
import { UserManagement } from '@/features/settings/user-management'
import { RoleTemplateManager } from '@/features/settings/role-template-manager'
import { HierarchyManager } from '@/features/settings/hierarchy-manager'

interface AccessPageProps {
  searchParams: Promise<{ tab?: string }>
}

export default async function UsersAndAccessPage({ searchParams }: AccessPageProps) {
  const { userId, profile, capabilities } = await enforcePageCapability([
    'users:manage',
    'hierarchy:manage',
  ])

  const canManageUsers = hasCapability(capabilities, 'users:manage')
  const canManageHierarchy = hasCapability(capabilities, 'hierarchy:manage')
  const canViewHierarchy = canManageHierarchy || profile.role === 'unit_admin'

  const sp = await searchParams
  const requestedTab = sp.tab ?? (canManageUsers ? 'users' : 'hierarchy')
  const activeTab =
    requestedTab === 'templates' && canManageHierarchy
      ? 'templates'
      : requestedTab === 'hierarchy' && canViewHierarchy
        ? 'hierarchy'
        : canManageUsers
          ? 'users'
          : 'hierarchy'

  const { adminData, loadError } = await getSettingsAdminData(
    {
      id: userId,
      role: profile.role,
      organization_id: profile.organization_id,
      unit_id: profile.unit_id,
      school_id: profile.school_id,
    },
    capabilities
  ).then((adminData) => ({ adminData, loadError: null as string | null })).catch((err: unknown) => ({
    loadError: err instanceof Error ? err.message : 'Unknown error',
    adminData: {
    managedUsers: [],
    scopeOptions: {
      organizations: [],
      levels: [],
      units: [],
      hierarchyUnits: [],
      orgRoleTemplates: [],
      schools: [],
    },
    },
  }))

  const tabs = [
    ...(canManageUsers ? [{ key: 'users', label: `Users & Permissions (${adminData.managedUsers.length})` }] : []),
    ...(canManageHierarchy ? [{ key: 'templates', label: 'Role Policy Templates' }] : []),
    ...(canViewHierarchy ? [{ key: 'hierarchy', label: `Organizational Hierarchy (${adminData.scopeOptions.hierarchyUnits.length})` }] : []),
  ]

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
          Users &amp; Access
        </h2>
        <p className="text-slate-500 text-sm mt-1">
          Manage delegated accounts, tailor role policy templates, and administer organizational branches
        </p>
      </div>

      {loadError && (
        <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          Could not load access data: {loadError}
        </p>
      )}

      {/* Tabs */}
      <div className="flex items-center flex-wrap gap-1 bg-white/5 rounded-xl p-1 w-fit">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/access?tab=${t.key}`}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === t.key
                ? 'bg-blue-600 text-white'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {activeTab === 'users' && canManageUsers && (
        <UserManagement
          users={adminData.managedUsers}
          currentUserId={userId}
          callerRole={profile.role}
          callerCapabilities={capabilities}
          callerOrgId={profile.organization_id}
          callerUnitId={profile.unit_id}
          callerSchoolId={profile.school_id}
          organizations={adminData.scopeOptions.organizations}
          units={adminData.scopeOptions.units}
          schools={adminData.scopeOptions.schools}
          orgRoleTemplates={adminData.scopeOptions.orgRoleTemplates}
        />
      )}

      {activeTab === 'templates' && canManageHierarchy && (
        <RoleTemplateManager
          callerRole={profile.role}
          callerCapabilities={capabilities}
          organizations={adminData.scopeOptions.organizations}
          savedTemplates={adminData.scopeOptions.orgRoleTemplates}
        />
      )}

      {activeTab === 'hierarchy' && canViewHierarchy && (
        <HierarchyManager
          canEdit={canManageHierarchy}
          organizations={adminData.scopeOptions.organizations}
          levels={adminData.scopeOptions.levels}
          units={adminData.scopeOptions.hierarchyUnits}
        />
      )}
    </div>
  )
}
