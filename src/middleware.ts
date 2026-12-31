import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import createIntlMiddleware from 'next-intl/middleware'
import { serverEnv } from './config/env'
import { canAccessAdminPath, minRoleForApiRequest } from './lib/admin/permissions'
import { hasMinRole } from './lib/admin/roles'
import { isEmailAllowed } from './lib/admin/access'
import { resolverRolDeUsuario } from './lib/admin/roleCache'
import { necesitaDesafioMfa } from './lib/admin/mfa'
import { routing } from './i18n/routing'

const intlMiddleware = createIntlMiddleware(routing)

const METODOS_DE_ESCRITURA = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Una escritura al panel cuyo `Origin` no es el host de la propia petición
 * no viene de nuestras pantallas. Sin cabecera `Origin` se deja pasar (clientes
 * que no son navegador); `null` o un valor ilegible se rechazan.
 */
function origenAjeno(request: NextRequest): boolean {
  const { pathname } = request.nextUrl
  const esRutaDelPanel = ['/api/admin', '/api/tickets'].some(
    (base) => pathname === base || pathname.startsWith(`${base}/`)
  )
  if (!esRutaDelPanel || !METODOS_DE_ESCRITURA.has(request.method)) return false

  const origin = request.headers.get('origin')
  if (origin === null) return false

  try {
    const origenUrl = new URL(origin)
    // Host real de la petición: `nextUrl.host` no sirve porque Next lo arma con
    // el hostname configurado y normaliza 127.x y [::1] a `localhost`.
    const reenviado = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
    const hostEsperado =
      reenviado || request.headers.get('host')?.trim() || request.nextUrl.host
    // Se normaliza con el protocolo del Origin: minúsculas y sin puerto por defecto.
    return new URL(`${origenUrl.protocol}//${hostEsperado}`).host !== origenUrl.host
  } catch {
    return true
  }
}

async function runSupabaseAuth(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabase = createServerClient(
    serverEnv.SUPABASE_URL,
    serverEnv.SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl
  const isApi = pathname.startsWith('/api/')

  const unauthorized = (status: number, message: string) => {
    if (isApi) {
      return NextResponse.json({ error: message }, { status })
    }
    const loginUrl = new URL('/admin/login', request.url)
    if (status === 403) loginUrl.searchParams.set('error', 'unauthorized')
    return NextResponse.redirect(loginUrl)
  }

  if (pathname === '/admin/login' && user) {
    if (!isEmailAllowed(user.email, serverEnv.ADMIN_ALLOWED_EMAILS)) {
      return response
    }

    const loginRole = await resolverRolDeUsuario(user.id, () =>
      supabase.from('user_roles').select('role').eq('id', user.id).maybeSingle()
    )

    if (loginRole) {
      return NextResponse.redirect(new URL('/admin', request.url))
    }

    // Usuario autenticado sin rol: dejar ver el login con el error en vez de
    // rebotarlo a /admin, que volvería a redirigir aquí (bucle).
    return response
  }

  const isProtectedAdminPage = pathname.startsWith('/admin') && pathname !== '/admin/login'
  const isProtectedAdminApi =
    pathname.startsWith('/api/admin') || pathname.startsWith('/api/tickets')

  if (!isProtectedAdminPage && !isProtectedAdminApi) {
    return response
  }

  if (!user) {
    return unauthorized(401, 'No autenticado')
  }

  if (!isEmailAllowed(user.email, serverEnv.ADMIN_ALLOWED_EMAILS)) {
    return unauthorized(403, 'Acceso no autorizado')
  }

  const role = await resolverRolDeUsuario(user.id, () =>
    supabase.from('user_roles').select('role').eq('id', user.id).maybeSingle()
  )

  if (!role) {
    return unauthorized(403, 'Sin rol de administración')
  }

  // MFA (T-19): solo para `owner`, y solo si ya enroló un factor — Supabase
  // sube `nextLevel` a aal2 únicamente en ese caso. Cubre páginas y API: sin
  // esto, un owner con MFA enrolado y la sesión en aal1 (solo contraseña)
  // podía llamar a /api/admin a mano. El desafío se resuelve en el cliente
  // con supabase-js, sin pasar por /api/admin, así que no hay bucle. Tampoco
  // bloquea la propia página del desafío (sería un bucle de redirección).
  if (role === 'owner' && pathname !== '/admin/mfa-challenge') {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal && necesitaDesafioMfa(aal)) {
      if (isProtectedAdminApi) return unauthorized(403, 'Completa la verificación en dos pasos')
      return NextResponse.redirect(new URL('/admin/mfa-challenge', request.url))
    }
  }

  if (isProtectedAdminApi) {
    const minRole = minRoleForApiRequest(pathname, request.method)
    if (!hasMinRole(role, minRole)) {
      return unauthorized(403, 'Permisos insuficientes')
    }
    return response
  }

  if (!canAccessAdminPath(pathname, role)) {
    return NextResponse.redirect(new URL('/admin', request.url))
  }

  return response
}

// Rutas fuera del árbol src/app/[locale]/ — next-intl no debe reescribirlas
// (con localePrefix:'as-needed' igual reescribe internamente a /es/<path>
// para el locale por defecto, y como esa ruta no existe bajo [locale], da 404).
const NON_LOCALIZED_PREFIXES = [
  '/status',
  '/onboarding',
  '/proposal',
  '/certificates',
  '/auth',
]

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // /admin y /api/* nunca deben pasar por el locale routing — son rutas
  // absolutas, no localizadas. El early-return es la barrera real, no
  // solo el matcher.
  if (pathname.startsWith('/admin') || pathname.startsWith('/api/')) {
    if (origenAjeno(request)) {
      return NextResponse.json({ error: 'Origen no permitido' }, { status: 403 })
    }
    return runSupabaseAuth(request)
  }

  if (NON_LOCALIZED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return NextResponse.next()
  }

  return intlMiddleware(request)
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/api/admin/:path*',
    '/api/tickets/:path*',
    '/((?!_next|.*\\..*).*)',
  ],
}
