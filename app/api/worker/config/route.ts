import { prisma } from "@/lib/db/prisma";
import { rutasDeConfig } from "@/lib/edicion/carpetas";
import { registrarSenalDelWorker } from "@/lib/edicion/presencia";
import { rechazarSiNoEsWorker } from "@/lib/edicion/worker-http";

export const dynamic = "force-dynamic";

/** Qué Cuentas tienen la edición configurada y dónde están sus carpetas en la PC del worker. */
export async function GET(request: Request) {
  const rechazo = rechazarSiNoEsWorker(request);
  if (rechazo) return rechazo;
  registrarSenalDelWorker();

  const configs = await prisma.configEdicion.findMany({ include: { cuenta: { select: { nombre: true } } } });
  return Response.json({
    cuentas: configs.map((c) => ({
      cuentaId: c.cuentaId,
      nombre: c.cuenta.nombre,
      carpetas: rutasDeConfig(c),
      skill: c.skill,
      recetaExtra: c.recetaExtra,
    })),
  });
}
