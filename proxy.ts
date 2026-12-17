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
  let cabecerasDeSesion: Record<string, string> = {};

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
          // Sin caché para cualquier respuesta que escriba la sesión.
          cabecerasDeSesion = headers ?? {};
          Object.entries(cabecerasDeSesion).forEach(([nombre, valor]) =>
            supabaseResponse.headers.set(nombre, valor)
          );
        },
      },
    }
  );

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  // Para diagnosticar sesiones que se traban: por qué se rechazó la cookie.
  // Sin sesión alguna es el caso normal de un visitante, no se loguea.
  if (error && error.name !== "AuthSessionMissingError") {
    console.log(`[proxy] sesión rechazada: ${error.name} ${error.status ?? ""} ${error.code ?? ""}`);
  }

  // Un redirect o un 401 son respuestas nuevas: hay que pasarles las cookies
  // que Supabase quiso escribir (sesión renovada, o borrado de una muerta con
  // un código que no está en CODIGOS_SESION_ROTA). Si se pierden, el navegador
  // sigue mandando la cookie vieja.
  const conSesion = (respuesta: NextResponse) => {
    supabaseResponse.cookies.getAll().forEach((cookie) => respuesta.cookies.set(cookie));
    Object.entries(cabecerasDeSesion).forEach(([nombre, valor]) =>
      respuesta.headers.set(nombre, valor)
    );
    return respuesta;
  };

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
      return conSesion(NextResponse.json({ error: "No autorizado" }, { status: 401 }));
    case "redirect": {
      const url = request.nextUrl.clone();
      url.pathname = decision.to;
      return conSesion(NextResponse.redirect(url));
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
