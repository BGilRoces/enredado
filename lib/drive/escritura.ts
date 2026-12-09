/**
 * Escritura en Google Drive (ADR-0024): navegar carpetas, crearlas e iniciar
 * una subida directa desde el navegador. Todo usa un access token del servidor
 * (ver lib/drive-oauth/mint-access-token.ts); el navegador nunca lo recibe.
 */

const API = "https://www.googleapis.com/drive/v3";
export const MIME_CARPETA = "application/vnd.google-apps.folder";

export interface CarpetaDrive {
  id: string;
  nombre: string;
}

/** Escapa un valor para usarlo entre comillas simples en una query de Drive. */
export function escaparQuery(valor: string): string {
  return valor.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function pedir(url: URL | string, token: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  if (res.ok) return res;
  const cuerpo = await res.text();
  let detalle = cuerpo;
  try {
    detalle = JSON.parse(cuerpo)?.error?.message ?? cuerpo;
  } catch {
    /* no era JSON */
  }
  if (res.status === 403 && /insufficient|scope/i.test(detalle)) {
    throw new Error("Drive está conectado solo con permiso de lectura. Reconectalo en Configuración para poder subir archivos.");
  }
  throw new Error(`Google Drive respondió ${res.status}: ${detalle.slice(0, 300)}`);
}

function paramsLista(q: string, fields: string): URL {
  const url = new URL(`${API}/files`);
  url.searchParams.set("q", q);
  url.searchParams.set("fields", fields);
  url.searchParams.set("orderBy", "name");
  url.searchParams.set("pageSize", "200");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");
  return url;
}

/** Subcarpetas directas de una carpeta ("root" = Mi unidad). */
export async function listarSubcarpetas(padreId: string, token: string): Promise<CarpetaDrive[]> {
  const url = paramsLista(`'${escaparQuery(padreId)}' in parents and mimeType = '${MIME_CARPETA}' and trashed = false`, "files(id,name)");
  const cuerpo = (await (await pedir(url, token)).json()) as { files?: { id: string; name: string }[] };
  return (cuerpo.files ?? []).map((f) => ({ id: f.id, nombre: f.name }));
}

/** Unidades compartidas a las que tiene acceso la cuenta (se muestran junto a Mi unidad). */
export async function listarUnidadesCompartidas(token: string): Promise<CarpetaDrive[]> {
  const url = new URL(`${API}/drives`);
  url.searchParams.set("pageSize", "100");
  url.searchParams.set("fields", "drives(id,name)");
  const cuerpo = (await (await pedir(url, token)).json()) as { drives?: { id: string; name: string }[] };
  return (cuerpo.drives ?? []).map((d) => ({ id: d.id, nombre: d.name }));
}

/** Nombre y carpeta padre de una carpeta (para armar el camino de migas). */
export async function datosDeCarpeta(id: string, token: string): Promise<{ id: string; nombre: string; padreId: string | null }> {
  const url = new URL(`${API}/files/${encodeURIComponent(id)}`);
  url.searchParams.set("fields", "id,name,parents");
  url.searchParams.set("supportsAllDrives", "true");
  const f = (await (await pedir(url, token)).json()) as { id: string; name: string; parents?: string[] };
  return { id: f.id, nombre: f.name, padreId: f.parents?.[0] ?? null };
}

export async function crearCarpeta(nombre: string, padreId: string, token: string): Promise<CarpetaDrive> {
  const url = new URL(`${API}/files`);
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,name");
  const res = await pedir(url, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: nombre, mimeType: MIME_CARPETA, parents: [padreId] }),
  });
  const f = (await res.json()) as { id: string; name: string };
  return { id: f.id, nombre: f.name };
}

/** Busca una subcarpeta por nombre exacto o la crea: devuelve su id. */
export async function asegurarCarpeta(nombre: string, padreId: string, token: string): Promise<string> {
  const url = paramsLista(
    `'${escaparQuery(padreId)}' in parents and name = '${escaparQuery(nombre)}' and mimeType = '${MIME_CARPETA}' and trashed = false`,
    "files(id)",
  );
  url.searchParams.set("pageSize", "1");
  const cuerpo = (await (await pedir(url, token)).json()) as { files?: { id: string }[] };
  return cuerpo.files?.[0]?.id ?? (await crearCarpeta(nombre, padreId, token)).id;
}

/** Carpetas que usa el sistema dentro de la carpeta de cada marca (ver ADR-0021 y ADR-0023). */
export const CARPETAS_DE_MARCA: { etiqueta: string; ruta: string[] }[] = [
  { etiqueta: "Crudos · Para editar", ruta: ["Crudos", "Para editar"] },
  { etiqueta: "Crudos · Con indicaciones", ruta: ["Crudos", "Con indicaciones"] },
  { etiqueta: "Terminados · Para variantes", ruta: ["Terminados", "Para variantes"] },
  { etiqueta: "Exports · Listos", ruta: ["Exports", "Listos"] },
];

/** Crea (si faltan) las carpetas de una marca y devuelve su id por etiqueta. */
export async function asegurarEstructuraDeMarca(raizId: string, token: string): Promise<{ etiqueta: string; id: string }[]> {
  const resultado: { etiqueta: string; id: string }[] = [];
  const cache = new Map<string, string>();
  for (const { etiqueta, ruta } of CARPETAS_DE_MARCA) {
    let actual = raizId;
    let camino = "";
    for (const parte of ruta) {
      camino += `/${parte}`;
      const guardado = cache.get(camino);
      actual = guardado ?? (await asegurarCarpeta(parte, actual, token));
      cache.set(camino, actual);
    }
    resultado.push({ etiqueta, id: actual });
  }
  return resultado;
}

/**
 * Abre una sesión de subida reanudable y devuelve su URL. El navegador sube el
 * archivo directo a esa URL (sin pasar por el VPS ni usar el token). Para que el
 * navegador pueda hacerlo (CORS), la sesión tiene que abrirse mandando el
 * `Origin` de la página que va a subir.
 */
export async function iniciarSubida(
  input: { nombre: string; mimeType: string; tamano: number; carpetaId: string; origen: string },
  token: string,
): Promise<string> {
  const url = new URL("https://www.googleapis.com/upload/drive/v3/files");
  url.searchParams.set("uploadType", "resumable");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,name");
  const res = await pedir(url, token, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": input.mimeType || "application/octet-stream",
      "X-Upload-Content-Length": String(input.tamano),
      Origin: input.origen,
    },
    body: JSON.stringify({ name: input.nombre, parents: [input.carpetaId] }),
  });
  const sesion = res.headers.get("location");
  if (!sesion) throw new Error("Google no devolvió la URL de subida.");
  return sesion;
}
