import { tokenDeAuthorization, tokenValido } from "@/lib/mcp/autenticar";

/** Valida el `Authorization: Bearer` del worker de la PC contra WORKER_TOKEN. Devuelve una respuesta 401 si no coincide, o null si está bien. */
export function rechazarSiNoEsWorker(request: Request): Response | null {
  const recibido = tokenDeAuthorization(request.headers.get("authorization"));
  if (!tokenValido(recibido, process.env.WORKER_TOKEN)) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  return null;
}
