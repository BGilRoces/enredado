import { mintDriveAccessToken } from "@/lib/drive-oauth/mint-access-token";

const CARPETA = "application/vnd.google-apps.folder";

async function buscarHijo(padreId: string, nombre: string, token: string, soloCarpeta: boolean): Promise<string | null> {
  const nombreEscapado = nombre.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set(
    "q",
    `'${padreId}' in parents and name = '${nombreEscapado}' and trashed = false` +
      (soloCarpeta ? ` and mimeType = '${CARPETA}'` : ""),
  );
  url.searchParams.set("fields", "files(id)");
  url.searchParams.set("pageSize", "1");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Google Drive respondió ${res.status} al buscar "${nombre}".`);
  const body = (await res.json()) as { files?: { id: string }[] };
  return body.files?.[0]?.id ?? null;
}

/**
 * Busca en Drive el archivo exportado de un video (para mostrarlo en el
 * visor): Exports/Para revisar/<nombre>, y si ya se movió, Exports/Listos/<nombre>.
 * Drive de escritorio tarda un rato en subir lo que el worker deja en la PC, así
 * que devuelve null si todavía no apareció (se vuelve a intentar después).
 */
export async function resolverExportEnDrive(driveRaizId: string, exportNombre: string): Promise<string | null> {
  const token = await mintDriveAccessToken();
  const exportsId = await buscarHijo(driveRaizId, "Exports", token, true);
  if (!exportsId) return null;
  for (const carpeta of ["Para revisar", "Listos"]) {
    const carpetaId = await buscarHijo(exportsId, carpeta, token, true);
    if (!carpetaId) continue;
    const archivoId = await buscarHijo(carpetaId, exportNombre, token, false);
    if (archivoId) return archivoId;
  }
  return null;
}

/** URL para incrustar el reproductor de Drive en un iframe (anda con la sesión de Google del navegador). */
export function urlVisorDrive(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}
