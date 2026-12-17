import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

type CookieAEscribir = { name: string; value: string; options: object };
const supabase = vi.hoisted(() => ({
  usuario: null as null | { app_metadata: { app: string } },
  cookies: [] as CookieAEscribir[],
  error: null as null | { name: string; code: string },
}));

// Simula a @supabase/ssr escribiendo cookies (sesión renovada o descartada)
// mientras resuelve getUser().
vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    { cookies }: { cookies: { setAll(c: CookieAEscribir[], h: Record<string, string>): void } },
  ) => ({
    auth: {
      getUser: async () => {
        cookies.setAll(supabase.cookies, { "Cache-Control": "private, no-store" });
        return { data: { user: supabase.usuario }, error: supabase.error };
      },
    },
  }),
}));

const pedir = (ruta: string) => proxy(new NextRequest(`https://panel.test${ruta}`));

describe("proxy: cookies de sesión", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    supabase.usuario = null;
    // Un código que el proxy no tiene en su lista de sesiones rotas.
    supabase.error = { name: "AuthApiError", code: "validation_failed" };
    supabase.cookies = [{ name: "sb-auth-token", value: "", options: { maxAge: 0, path: "/" } }];
  });

  it.each(["/", "/api/drive/miniatura"])("borra la sesión muerta aunque no deje pasar %s", async (ruta) => {
    const respuesta = await pedir(ruta);

    expect(respuesta.headers.get("set-cookie")).toMatch(/sb-auth-token=;.*Max-Age=0/);
    expect(respuesta.headers.get("cache-control")).toBe("private, no-store");
  });

  it("guarda la sesión renovada al redirigir desde /login", async () => {
    supabase.usuario = { app_metadata: { app: "enredado" } };
    supabase.error = null;
    supabase.cookies = [{ name: "sb-auth-token", value: "nueva", options: { path: "/" } }];

    const respuesta = await pedir("/login");

    expect(respuesta.status).toBe(307);
    expect(respuesta.headers.get("set-cookie")).toContain("sb-auth-token=nueva");
  });
});
