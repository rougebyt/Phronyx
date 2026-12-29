import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Publicly reachable routes without an active session.
// Public sign-up remains intentionally disabled.
const PUBLIC_ROUTES = ['/sign-in', '/forgot-password', '/reset-password', '/auth/callback']
const AUTH_ENTRY_ROUTES = ['/sign-in', '/forgot-password']

function matchesRoute(pathname: string, routes: string[]): boolean {
  return routes.some((route) => pathname === route || pathname.startsWith(`${route}/`))
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user && !matchesRoute(pathname, PUBLIC_ROUTES)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const signInUrl = new URL('/sign-in', request.url)
    if (pathname !== '/') signInUrl.searchParams.set('redirectTo', pathname + request.nextUrl.search)
    return NextResponse.redirect(signInUrl)
  }

  if (user) {
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('must_change_credentials')
      .eq('id', user.id)
      .maybeSingle()

    if (profile?.must_change_credentials && pathname !== '/setup') {
      return NextResponse.redirect(new URL('/setup', request.url))
    }

    if (!profile?.must_change_credentials && pathname === '/setup') {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }

    if (matchesRoute(pathname, AUTH_ENTRY_ROUTES)) {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
