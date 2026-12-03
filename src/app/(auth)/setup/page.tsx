import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SetupForm } from './setup-form'

export default async function SetupPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/sign-in')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('full_name, role, must_change_credentials')
    .eq('id', user.id)
    .single()

  if (!profile?.must_change_credentials) redirect('/dashboard')
  if (profile.role !== 'super_admin') redirect('/dashboard')

  return (
    <div className="min-h-screen bg-[#0a0f1e] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1117] p-8">
        <h1 className="text-2xl font-bold text-white" style={{ fontFamily: "'DM Serif Display', Georgia, serif" }}>
          Secure the administrator account
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Replace the temporary credentials before using the platform.
        </p>

        <SetupForm email={user.email ?? ''} fullName={profile.full_name} />

        <p className="mt-6 text-xs text-slate-600">
          Restricted setup. No public account registration is enabled.
        </p>
      </div>
    </div>
  )
}

