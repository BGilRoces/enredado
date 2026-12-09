import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { APP_SLUG } from "@/lib/app-config";
import { decideAuthRedirect, isSelfAuthenticated } from "@/lib/auth/decide-redirect";

/**
 * Mide cuánto tarda el proxy (sobre todo el round-trip a Supabase Auth) y lo
 * deja en el log del contenedor, para diagnosticar navegación lenta: si el
 * click llega al servidor y cuánto tarda. Es un panel de pocos usuarios, así
 * que el volumen de log es chico.
 */
export async function proxy(request: NextRequest) {
  const inicio = Date.now();
  const respuesta = await decidir(request);
  console.log(`[proxy] ${request.method} ${request.nextUrl.pathname} ${Date.now() - inicio}ms`);
  return respuesta;
}

async function decidir(request: NextRequest) {
  // El servidor MCP valida su propio token (ADR-0017): no gastar un round-trip
  // a Supabase Auth en cada request para una sesión que no usa.
  if (isSelfAuthenticated(request.nextUrl.pathname)) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  // Cookie de sesión rota (el refresh token ya no existe en Supabase Auth,
  // p.ej. por refrescos concurrentes o una sesión revocada): sin esto el
  // navegador se queda con la cookie mala y el panel se traba hasta borrar
  // las cookies a mano. Se borran acá y se manda al login.
  if (error && esErrorDeSesionRota(error)) {
    return limpiarSesionRota(request);
  }

  const decision = decideAuthRedirect({
    hasSession: user !== null,
    belongsToThisApp: user?.app_metadata?.app === APP_SLUG,
    pathname: request.nextUrl.pathname,
  });

  switch (decision.action) {
    case "json-401":
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    case "redirect": {
      const url = request.nextUrl.clone();
      url.pathname = decision.to;
      return NextResponse.redirect(url);
    }
    case "allow":
      return supabaseResponse;
  }
}

const CODIGOS_SESION_ROTA = new Set([
  "refresh_token_not_found",
  "refresh_token_already_used",
  "session_not_found",
  "session_expired",
]);

function esErrorDeSesionRota(error: { code?: string }): boolean {
  return error.code !== undefined && CODIGOS_SESION_ROTA.has(error.code);
}

function limpiarSesionRota(request: NextRequest) {
  const esApi = request.nextUrl.pathname.startsWith("/api/");
  let respuesta: NextResponse;
  if (esApi) {
    respuesta = NextResponse.json({ error: "No autorizado" }, { status: 401 });
  } else if (request.nextUrl.pathname === "/login") {
    respuesta = NextResponse.next({ request });
  } else {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    respuesta = NextResponse.redirect(url);
  }
  for (const { name } of request.cookies.getAll()) {
    if (name.startsWith("sb-")) respuesta.cookies.set(name, "", { maxAge: 0, path: "/" });
  }
  return respuesta;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
