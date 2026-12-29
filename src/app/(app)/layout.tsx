import { redirect } from 'next/navigation'
import { getCallerAuthSession } from '@/lib/auth/permissions'
import { AppShell } from '@/components/layout/app-shell'
import { DATA_MODE, isValidDataMode } from '@/config/data-mode'

interface AppLayoutProps {
  children: React.ReactNode
}

export default async function AppLayout({ children }: AppLayoutProps) {
  const session = await getCallerAuthSession()
  if (!session) redirect('/sign-in')

  const { data: runtimeMode, error } = await session.supabase.rpc('current_data_mode')
  if (!isValidDataMode(DATA_MODE) || (!error && runtimeMode && runtimeMode !== DATA_MODE)) {
    return (
      <div className="min-h-screen bg-[#080d18] flex items-center justify-center p-6">
        <div role="alert" className="max-w-lg rounded-2xl border border-amber-500/30 bg-[#0d1117] p-6 space-y-2">
          <h1 className="text-white font-semibold">Data mode mismatch</h1>
          <p className="text-slate-400 text-sm">
            The app is configured for <strong className="text-white">{DATA_MODE}</strong> but the database is in{' '}
            <strong className="text-white">{runtimeMode ?? 'an unknown mode'}</strong>. Set{' '}
            <code>NEXT_PUBLIC_DATA_MODE</code> and <code>platform_runtime_config.active_data_mode</code> to the same value.
          </p>
        </div>
      </div>
    )
  }

  return (
    <AppShell
      role={session.profile.role}
      fullName={session.profile.full_name}
      capabilities={session.capabilities}
    >
      {children}
    </AppShell>
  )
}
