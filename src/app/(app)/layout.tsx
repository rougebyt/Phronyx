import { redirect } from 'next/navigation'
import { getCallerAuthSession } from '@/lib/auth/permissions'
import { AppShell } from '@/components/layout/app-shell'
import { Providers } from '@/components/layout/providers'

interface AppLayoutProps {
  children: React.ReactNode
}

export default async function AppLayout({ children }: AppLayoutProps) {
  const session = await getCallerAuthSession()
  if (!session) redirect('/sign-in')

  return (
    <Providers>
      <AppShell
        role={session.profile.role}
        fullName={session.profile.full_name}
        capabilities={session.capabilities}
      >
        {children}
      </AppShell>
    </Providers>
  )
}
