import { z } from "zod";
import { aplicarAccion, registrarVariantes, TransicionInvalida } from "@/lib/edicion/servicio";
import { rechazarSiNoEsWorker } from "@/lib/edicion/worker-http";

export const dynamic = "force-dynamic";

const Cuerpo = z.object({
  accion: z.enum(["empezar", "terminar", "variantesListas", "fallar", "confirmarMovido"]),
  // Con "variantesListas": nombres de los archivos de las versiones generadas.
  versiones: z.array(z.string().min(1)).min(1).max(20).optional(),
  exportNombre: z.string().min(1).optional(),
  error: z.string().max(2000).optional(),
});

/** El worker avisa en qué quedó un video: empezó, terminó (con el nombre del export), falló o ya lo movió a Listos. */
export async function POST(request: Request, ctx: RouteContext<"/api/worker/videos/[id]">) {
  const rechazo = rechazarSiNoEsWorker(request);
  if (rechazo) return rechazo;

  const parsed = Cuerpo.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Cuerpo inválido" }, { status: 400 });
  if (parsed.data.accion === "terminar" && !parsed.data.exportNombre) {
    return Response.json({ error: "Falta exportNombre" }, { status: 400 });
  }

  const { id } = await ctx.params;
  try {
    if (parsed.data.accion === "variantesListas") {
      if (!parsed.data.versiones) return Response.json({ error: "Faltan las versiones" }, { status: 400 });
      await registrarVariantes(id, parsed.data.versiones);
      return Response.json({ id, estado: "listo" });
    }
    const video = await aplicarAccion(id, parsed.data.accion, { exportNombre: parsed.data.exportNombre, error: parsed.data.error });
    return Response.json({ id: video.id, estado: video.estado });
  } catch (e) {
    if (e instanceof TransicionInvalida) return Response.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
