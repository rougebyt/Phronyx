import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import createMiddleware from 'next-intl/middleware'
import { routing } from '@/i18n/routing'

const intlMiddleware = createMiddleware(routing)

// Only these routes are accessible without authentication
// No sign-up — this is a closed government system
const PUBLIC_ROUTES = ['/sign-in', '/forgot-password', '/reset-password']

function isPublicRoute(pathname: string): boolean {
  const stripped = pathname.replace(/^\/(en|om)/, '') || '/'
  return PUBLIC_ROUTES.some((route) => stripped.startsWith(route))
}

function getLocaleFromPathname(pathname: string): string {
  const segment = pathname.split('/').at(1) ?? ''
  return routing.locales.includes(segment as 'en' | 'om') ? segment : 'en'
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  const intlResponse = intlMiddleware(request)
  let supabaseResponse = intlResponse ?? NextResponse.next({ request })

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
          supabaseResponse = intlResponse ?? NextResponse.next({ request })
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

  const locale = getLocaleFromPathname(pathname)

  if (!user && !isPublicRoute(pathname)) {
    const signInUrl = new URL(`/${locale}/sign-in`, request.url)
    signInUrl.searchParams.set('redirectTo', pathname)
    return NextResponse.redirect(signInUrl)
  }

  if (user && isPublicRoute(pathname)) {
    return NextResponse.redirect(new URL(`/${locale}/dashboard`, request.url))
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}