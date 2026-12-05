import { createClient } from '@/lib/supabase/server'
import { DATA_MODE, DATA_MODE_LABEL, AI_ADVISORY_DISCLAIMER } from '@/config/data-mode'
import { canAccessUserManagement } from '@/features/settings/delegation'
import { getOwnScopeLabels, getSettingsAdminData } from '@/features/settings/queries'
import { ChangePasswordForm, ProfileEditorForm } from '@/features/settings/account-settings-forms'
import { UserManagement } from '@/features/settings/user-management'
import { HierarchyManager } from '@/features/settings/hierarchy-manager'
import type { UserRole } from '@/types'

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = user
    ? await supabase
        .from('user_profiles')
        .select('full_name, role, organization_id, unit_id, school_id, is_active')
        .eq('id', user.id)
        .single()
    : { data: null }

  const role = profile?.role as UserRole | undefined
  const showUserMgmt = canAccessUserManagement(role)
  const canEditHierarchy = role === 'super_admin' || role === 'organization_admin'
  const showHierarchyTree = canEditHierarchy || role === 'unit_admin'

  const [scopeLabels, adminData] = await Promise.all([
    profile
      ? getOwnScopeLabels({
          organization_id: profile.organization_id,
          unit_id: profile.unit_id,
          school_id: profile.school_id,
        }).catch(() => ({ organization_name: null, unit_path: null, school_name: null }))
      : Promise.resolve({ organization_name: null, unit_path: null, school_name: null }),
    user && role && (showUserMgmt || showHierarchyTree)
      ? getSettingsAdminData({
          id: user.id,
          role,
          organization_id: profile?.organization_id ?? null,
          unit_id: profile?.unit_id ?? null,
          school_id: profile?.school_id ?? null,
        }).catch(() => ({
          managedUsers: [],
          scopeOptions: { organizations: [], levels: [], units: [], hierarchyUnits: [], schools: [] },
        }))
      : Promise.resolve({
          managedUsers: [],
          scopeOptions: { organizations: [], levels: [], units: [], hierarchyUnits: [], schools: [] },
        }),
  ])

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
          Settings
        </h2>
        <p className="text-slate-500 text-sm mt-1">Account, security, hierarchy scope, and platform configuration</p>
      </div>

      {/* Account & Scope */}
      <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-5">
        <h3 className="text-white font-semibold text-sm">Account &amp; Organizational Scope</h3>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
          <div><dt className="text-slate-600 text-xs">Name</dt><dd className="text-slate-200 text-sm mt-1">{profile?.full_name ?? 'N/A'}</dd></div>
          <div><dt className="text-slate-600 text-xs">Email</dt><dd className="text-slate-200 text-sm mt-1">{user?.email ?? 'N/A'}</dd></div>
          <div><dt className="text-slate-600 text-xs">Role</dt><dd className="text-slate-200 text-sm mt-1 capitalize">{profile?.role?.replace(/_/g, ' ') ?? 'N/A'}</dd></div>
          <div><dt className="text-slate-600 text-xs">Organization</dt><dd className="text-slate-200 text-sm mt-1">{scopeLabels.organization_name ?? (role === 'super_admin' ? 'Global' : 'Unassigned')}</dd></div>
          <div><dt className="text-slate-600 text-xs">Hierarchy Unit</dt><dd className="text-slate-200 text-sm mt-1">{scopeLabels.unit_path ?? (role === 'super_admin' ? 'All units' : 'N/A')}</dd></div>
          <div><dt className="text-slate-600 text-xs">School</dt><dd className="text-slate-200 text-sm mt-1">{scopeLabels.school_name ?? 'N/A'}</dd></div>
        </dl>

        {profile && <ProfileEditorForm fullName={profile.full_name} />}
      </section>

      {/* In-app Password Change */}
      <ChangePasswordForm />

      {/* Delegated User & Role Management */}
      {showUserMgmt && user && role && (
        <UserManagement
          users={adminData.managedUsers}
          currentUserId={user.id}
          callerRole={role}
          callerOrgId={profile?.organization_id ?? null}
          callerUnitId={profile?.unit_id ?? null}
          callerSchoolId={profile?.school_id ?? null}
          organizations={adminData.scopeOptions.organizations}
          units={adminData.scopeOptions.units}
          schools={adminData.scopeOptions.schools}
        />
      )}

      {/* Hierarchy Explorer & Unit Creator */}
      {showHierarchyTree && (
        <HierarchyManager
          canEdit={canEditHierarchy}
          organizations={adminData.scopeOptions.organizations}
          levels={adminData.scopeOptions.levels}
          units={adminData.scopeOptions.hierarchyUnits}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-3">
          <h3 className="text-white font-semibold text-sm">Data mode</h3>
          <div className="flex items-center gap-3">
            <span className={`w-2 h-2 rounded-full ${DATA_MODE === 'demo' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
            <p className="text-slate-200 text-sm">{DATA_MODE_LABEL[DATA_MODE]}</p>
          </div>
          <p className="text-slate-500 text-xs">
            Configured with NEXT_PUBLIC_DATA_MODE. Operational and demo records remain isolated by application filters and database policies.
          </p>
        </section>

        <section className="rounded-2xl border border-amber-500/10 bg-amber-500/[0.03] p-6">
          <h3 className="text-amber-300 font-semibold text-sm">AI advisory policy</h3>
          <p className="text-slate-400 text-sm mt-2">{AI_ADVISORY_DISCLAIMER}</p>
        </section>
      </div>
    </div>
  )
}
