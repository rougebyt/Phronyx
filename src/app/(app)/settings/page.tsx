import { createClient } from '@/lib/supabase/server'
import { DATA_MODE, DATA_MODE_LABEL, AI_ADVISORY_DISCLAIMER } from '@/config/data-mode'
import { getManagedUsers, getAdminScopeOptions } from '@/features/settings/queries'
import { UserManagement } from '@/features/settings/user-management'
import type { UserRole } from '@/types'

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = user
    ? await supabase.from('user_profiles').select('full_name, role, organization_id, unit_id, school_id, is_active').eq('id', user.id).single()
    : { data: null }

  const role = profile?.role as UserRole | undefined
  const canManageUsers = role === 'super_admin' || role === 'organization_admin'
  const [managedUsers, scopeOptions] =
    canManageUsers && role
      ? await Promise.all([
          getManagedUsers(role, profile?.organization_id ?? null).catch(() => []),
          getAdminScopeOptions(role, profile?.organization_id ?? null).catch(() => ({
            organizations: [],
            units: [],
            schools: [],
          })),
        ])
      : [[], { organizations: [], units: [], schools: [] }]

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>Settings</h2>
        <p className="text-slate-500 text-sm mt-1">Current session and platform configuration</p>
      </div>

      <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
        <h3 className="text-white font-semibold text-sm">Account</h3>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          <div><dt className="text-slate-600 text-xs">Name</dt><dd className="text-slate-200 text-sm mt-1">{profile?.full_name ?? 'N/A'}</dd></div>
          <div><dt className="text-slate-600 text-xs">Email</dt><dd className="text-slate-200 text-sm mt-1">{user?.email ?? 'N/A'}</dd></div>
          <div><dt className="text-slate-600 text-xs">Role</dt><dd className="text-slate-200 text-sm mt-1 capitalize">{profile?.role?.replace('_', ' ') ?? 'N/A'}</dd></div>
          <div><dt className="text-slate-600 text-xs">Status</dt><dd className="text-slate-200 text-sm mt-1">{profile?.is_active ? 'Active' : 'Inactive'}</dd></div>
        </dl>
      </section>

      <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-4">
        <h3 className="text-white font-semibold text-sm">Data mode</h3>
        <div className="flex items-center gap-3">
          <span className={`w-2 h-2 rounded-full ${DATA_MODE === 'demo' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
          <p className="text-slate-200 text-sm">{DATA_MODE_LABEL[DATA_MODE]}</p>
        </div>
        <p className="text-slate-500 text-xs">Configured with NEXT_PUBLIC_DATA_MODE. Operational and demo records remain isolated by application filters and database policies.</p>
      </section>

      <section className="rounded-2xl border border-amber-500/10 bg-amber-500/[0.03] p-6">
        <h3 className="text-amber-300 font-semibold text-sm">AI advisory policy</h3>
        <p className="text-slate-400 text-sm mt-2">{AI_ADVISORY_DISCLAIMER}</p>
      </section>

      {canManageUsers && user && role && (
        <UserManagement
          users={managedUsers}
          currentUserId={user.id}
          callerRole={role}
          callerOrgId={profile?.organization_id ?? null}
          organizations={scopeOptions.organizations}
          units={scopeOptions.units}
          schools={scopeOptions.schools}
        />
      )}
    </div>
  )
}
