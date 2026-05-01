import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Sidebar } from '@/components/layout/sidebar'
import { TopBar } from '@/components/layout/topbar'
import { Providers } from '@/components/layout/providers'

interface AppLayoutProps {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

export default async function AppLayout({ children, params }: AppLayoutProps) {
  const { locale } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/${locale}/sign-in`)

  return (
    <Providers>
      <div className="flex h-screen bg-[#080d18] text-white overflow-hidden">
        <Sidebar locale={locale} />
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <TopBar locale={locale} />
          <main className="flex-1 overflow-y-auto p-6">
            {children}
          </main>
        </div>
      </div>
    </Providers>
  )
}
