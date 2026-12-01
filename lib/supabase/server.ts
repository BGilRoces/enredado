import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";

/** Cliente de Supabase para Server Components / Route Handlers, con la sesión de la cookie del request. */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // setAll llamado desde un Server Component — se ignora, el
            // middleware ya se encarga de refrescar la cookie de sesión.
          }
        },
      },
    }
  );
}

/**
 * Usuario de la sesión, resuelto una sola vez por request. Cada
 * `supabase.auth.getUser()` es un round-trip a Supabase Auth (y puede
 * refrescar el token), y una misma página lo pedía 3 veces (AppShell, la
 * página y obtenerCuentaIdPermitida): más lento y, con un token vencido,
 * refrescos concurrentes del mismo refresh token.
 */
export const getUsuario = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});
