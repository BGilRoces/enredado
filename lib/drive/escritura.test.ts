import { afterEach, describe, expect, it, vi } from "vitest";
import { asegurarEstructuraDeMarca, escaparQuery, iniciarSubida, listarSubcarpetas } from "./escritura";

afterEach(() => vi.restoreAllMocks());

function respuesta(cuerpo: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(cuerpo), { status: 200, headers: { "content-type": "application/json" }, ...init });
}

describe("escaparQuery", () => {
  it("escapa comillas y barras para la query de Drive", () => {
    expect(escaparQuery("it's a\\b")).toBe("it\\'s a\\\\b");
  });
});

describe("listarSubcarpetas", () => {
  it("pide solo carpetas dentro del padre y devuelve id y nombre", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(respuesta({ files: [{ id: "1", name: "Crudos" }] }));
    expect(await listarSubcarpetas("root", "tok")).toEqual([{ id: "1", nombre: "Crudos" }]);
    const url = decodeURIComponent(String(f.mock.calls[0][0]).replaceAll("+", " "));
    expect(url).toContain("'root' in parents");
    expect(url).toContain("mimeType = 'application/vnd.google-apps.folder'");
  });

  it("avisa que hay que reconectar si el token es de solo lectura", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      respuesta({ error: { message: "Request had insufficient authentication scopes." } }, { status: 403 }),
    );
    await expect(listarSubcarpetas("root", "tok")).rejects.toThrow(/Reconectalo en Configuración/);
  });
});

describe("iniciarSubida", () => {
  it("abre la sesión con el Origin de la página y la carpeta destino, y devuelve la URL", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 200, headers: { location: "https://upload.example/sesion" } }));
    const url = await iniciarSubida({ nombre: "a.mp4", mimeType: "video/mp4", tamano: 1234, carpetaId: "carp", origen: "https://panel.example" }, "tok");
    expect(url).toBe("https://upload.example/sesion");
    const init = f.mock.calls[0][1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers.Origin).toBe("https://panel.example");
    expect(headers["X-Upload-Content-Length"]).toBe("1234");
    expect(JSON.parse(String(init.body))).toEqual({ name: "a.mp4", parents: ["carp"] });
  });

  it("falla si Google no devuelve la URL de la sesión", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 200 }));
    await expect(iniciarSubida({ nombre: "a", mimeType: "", tamano: 1, carpetaId: "c", origen: "o" }, "t")).rejects.toThrow(/URL de subida/);
  });
});

describe("asegurarEstructuraDeMarca", () => {
  it("reutiliza las carpetas que ya existen y crea las que faltan, sin repetir las compartidas", async () => {
    const creadas: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = decodeURIComponent(String(input).replaceAll("+", " "));
      if ((init as RequestInit | undefined)?.method === "POST") {
        const nombre = JSON.parse(String((init as RequestInit).body)).name as string;
        creadas.push(nombre);
        return respuesta({ id: `nuevo-${nombre}`, name: nombre });
      }
      // Solo "Exports" existe ya.
      return respuesta({ files: url.includes("name = 'Exports'") ? [{ id: "exports-id" }] : [] });
    });
    const r = await asegurarEstructuraDeMarca("raiz", "tok");
    expect(r.map((x) => x.etiqueta)).toEqual(["Crudos · Para editar", "Crudos · Con indicaciones", "Terminados · Para variantes", "Exports · Listos"]);
    expect(creadas.filter((n) => n === "Crudos")).toHaveLength(1); // se crea una sola vez
    expect(creadas).not.toContain("Exports");
    expect(r[3].id).toBe("nuevo-Listos");
  });
});
