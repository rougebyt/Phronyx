import { redirect } from 'next/navigation'
import Link from 'next/link'
import { DATA_MODE, DATA_MODE_LABEL, AI_ADVISORY_DISCLAIMER } from '@/config/data-mode'
import { getCallerAuthSession } from '@/lib/auth/permissions'
import { CAPABILITY_CATALOG, hasCapability } from '@/lib/auth/capabilities'
import { getOwnScopeLabels } from '@/features/settings/queries'
import { ChangePasswordForm, ProfileEditorForm } from '@/features/settings/account-settings-forms'

export default async function SettingsPage() {
  const session = await getCallerAuthSession()
  if (!session) redirect('/sign-in')

  const { supabase, profile, capabilities } = session
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const scopeLabels = await getOwnScopeLabels({
    organization_id: profile.organization_id,
    unit_id: profile.unit_id,
    school_id: profile.school_id,
  }).catch(() => ({ organization_name: null, unit_path: null, school_name: null }))

  const activeCapabilityLabels = CAPABILITY_CATALOG.filter((c) =>
    hasCapability(capabilities, c.key)
  )

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
            Settings
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Personal account profile, password security, and workspace configuration
          </p>
        </div>

        {(hasCapability(capabilities, 'users:manage') || hasCapability(capabilities, 'hierarchy:manage')) && (
          <Link
            href="/access"
            className="rounded-xl border border-blue-500/20 bg-blue-500/10 hover:bg-blue-500/20 px-4 py-2 text-xs font-medium text-blue-300 transition-colors"
          >
            Open Users &amp; Access &rarr;
          </Link>
        )}
      </div>

      {/* Personal Account & Organizational Scope */}
      <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-5">
        <h3 className="text-white font-semibold text-sm">My Account &amp; Scope</h3>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
          <div><dt className="text-slate-600 text-xs">Name</dt><dd className="text-slate-200 text-sm mt-1">{profile.full_name}</dd></div>
          <div><dt className="text-slate-600 text-xs">Email</dt><dd className="text-slate-200 text-sm mt-1">{user?.email ?? 'N/A'}</dd></div>
          <div><dt className="text-slate-600 text-xs">Role</dt><dd className="text-slate-200 text-sm mt-1 capitalize">{profile.role.replace(/_/g, ' ')}</dd></div>
          <div><dt className="text-slate-600 text-xs">Organization</dt><dd className="text-slate-200 text-sm mt-1">{scopeLabels.organization_name ?? (profile.role === 'super_admin' ? 'Global' : 'Unassigned')}</dd></div>
          <div><dt className="text-slate-600 text-xs">Hierarchy Unit</dt><dd className="text-slate-200 text-sm mt-1">{scopeLabels.unit_path ?? (profile.role === 'super_admin' ? 'All units' : 'N/A')}</dd></div>
          <div><dt className="text-slate-600 text-xs">School</dt><dd className="text-slate-200 text-sm mt-1">{scopeLabels.school_name ?? 'N/A'}</dd></div>
        </dl>

        <ProfileEditorForm fullName={profile.full_name} />
      </section>

      {/* In-app Password Change */}
      <ChangePasswordForm />

      {/* Read-only summary of caller's active permissions */}
      <section className="rounded-2xl border border-white/5 bg-[#0d1117] p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-white font-semibold text-sm">My Active Permissions</h3>
          <span className="text-xs text-slate-500">{activeCapabilityLabels.length} enabled</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {activeCapabilityLabels.map((cap) => (
            <span
              key={cap.key}
              title={cap.description}
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300"
            >
              {cap.label}
            </span>
          ))}
        </div>
      </section>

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
