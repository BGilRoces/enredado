import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { sincronizarCrudos } from "@/lib/edicion/servicio";
import { rechazarSiNoEsWorker } from "@/lib/edicion/worker-http";

export const dynamic = "force-dynamic";

const Cuerpo = z.object({
  cuentaId: z.string().min(1),
  // Rutas de todos los archivos bajo Crudos/, relativas a esa carpeta.
  archivos: z.array(z.string()).max(5000),
  // Rutas de lo que hay en Terminados/ (videos ya terminados para sacarles versiones), relativas a esa carpeta.
  terminados: z.array(z.string()).max(5000).optional(),
});

/** El worker manda lo que ve en Crudos/ y recibe el trabajo pendiente de esa Cuenta. */
export async function POST(request: Request) {
  const rechazo = rechazarSiNoEsWorker(request);
  if (rechazo) return rechazo;

  const parsed = Cuerpo.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Cuerpo inválido" }, { status: 400 });

  const config = await prisma.configEdicion.findUnique({ where: { cuentaId: parsed.data.cuentaId } });
  if (!config) return Response.json({ error: "La Cuenta no tiene la edición configurada" }, { status: 404 });

  const trabajo = await sincronizarCrudos(parsed.data.cuentaId, parsed.data.archivos, parsed.data.terminados ?? []);
  return Response.json({ trabajo });
}
