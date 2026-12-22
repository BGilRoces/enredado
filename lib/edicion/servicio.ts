import { prisma } from "@/lib/db/prisma";
import {
  agruparCrudos,
  agruparTerminados,
  estaActivo,
  reconciliar,
  siguienteEstado,
  type AccionVideo,
  type EstadoVideo,
} from "./dominio";

/** Lo que el worker tiene que procesar para una Cuenta: videos por editar, por rehacer o aprobados sin mover. */
const ESTADOS_DE_TRABAJO: EstadoVideo[] = ["enCola", "rehacer", "aprobado"];

/**
 * Registra lo que el worker vio en Crudos/ y devuelve el trabajo pendiente.
 * Los crudos nuevos nacen sin editar (esperan el botón "Editar"); los que ya
 * estaban no se tocan.
 */
export async function sincronizarCrudos(cuentaId: string, rutas: string[], terminados: string[] = []) {
  const escaneadas = [...agruparCrudos(rutas), ...agruparTerminados(terminados)];
  const existentes = await prisma.videoEdicion.findMany({
    where: { cuentaId },
    select: { clave: true, estado: true },
  });
  const { crear, desaparecidos } = reconciliar(
    existentes.map((v) => ({ clave: v.clave, estado: v.estado })),
    escaneadas,
  );

  if (crear.length > 0) {
    await prisma.videoEdicion.createMany({
      data: crear.map((u) => ({
        cuentaId,
        clave: u.clave,
        tipo: u.tipo,
        nombre: u.nombre,
        esCarpeta: u.esCarpeta,
        archivos: u.archivos,
        estado: u.estadoInicial,
      })),
    });
  }
  if (desaparecidos.length > 0) {
    await prisma.videoEdicion.updateMany({
      where: { cuentaId, clave: { in: desaparecidos }, estado: { in: ["pendienteIndicaciones", "enCola", "rehacer"] } },
      data: { estado: "error", error: "El crudo ya no está en la carpeta (¿lo borraste o lo moviste?)." },
    });
  }
  // Si cambió el contenido de una carpeta todavía sin editar, se actualiza la lista de archivos.
  for (const u of escaneadas) {
    await prisma.videoEdicion.updateMany({
      where: { cuentaId, clave: u.clave, estado: { in: ["pendienteIndicaciones", "enCola", "rehacer"] } },
      data: { archivos: u.archivos },
    });
  }

  return trabajoPendiente(cuentaId);
}

export async function trabajoPendiente(cuentaId: string) {
  return prisma.videoEdicion.findMany({
    where: { cuentaId, estado: { in: ESTADOS_DE_TRABAJO } },
    orderBy: { creadoEn: "asc" },
    select: {
      id: true,
      tipo: true,
      clave: true,
      nombre: true,
      esCarpeta: true,
      archivos: true,
      estado: true,
      instrucciones: true,
      correccion: true,
      exportNombre: true,
    },
  });
}

/** Manda a la cola todos los crudos de una Cuenta que todavía esperan el botón "Editar". */
export async function mandarTodosAEditar(cuentaId: string) {
  await prisma.videoEdicion.updateMany({
    where: { cuentaId, estado: "pendienteIndicaciones" },
    data: { estado: "enCola", error: null },
  });
}

export class TransicionInvalida extends Error {}

/** Aplica una acción a un video si el estado actual lo permite; tira TransicionInvalida si no. */
export async function aplicarAccion(
  id: string,
  accion: AccionVideo,
  extra: { exportNombre?: string; error?: string; instrucciones?: string | null; correccion?: string | null } = {},
) {
  const video = await prisma.videoEdicion.findUnique({ where: { id } });
  if (!video) throw new TransicionInvalida("Video no encontrado.");
  const nuevo = siguienteEstado(video.estado, accion);
  if (!nuevo) throw new TransicionInvalida(`No se puede "${accion}" un video en estado "${video.estado}".`);

  return prisma.videoEdicion.update({
    where: { id },
    data: {
      estado: nuevo,
      ...(accion === "empezar" ? { intentos: { increment: 1 }, error: null } : {}),
      ...(accion === "terminar" ? { exportNombre: extra.exportNombre ?? video.exportNombre, exportDriveFileId: null, error: null } : {}),
      ...(accion === "fallar" ? { error: extra.error ?? "Falló la edición." } : {}),
      ...(accion === "reintentar" || accion === "mandarAEditar" ? { error: null } : {}),
      ...(extra.instrucciones !== undefined ? { instrucciones: extra.instrucciones } : {}),
      ...(extra.correccion !== undefined ? { correccion: extra.correccion } : {}),
    },
  });
}

/**
 * El worker generó las versiones de un video terminado: cada una pasa a ser un
 * video "variante" para revisar (con su visor, aprobar y publicar como reel de
 * prueba), y el video original queda listo. `versiones` son los nombres de los
 * archivos que dejó en Exports/Para revisar.
 */
export async function registrarVariantes(id: string, versiones: string[]) {
  const madre = await prisma.videoEdicion.findUnique({ where: { id } });
  if (!madre || madre.tipo !== "variantes") throw new TransicionInvalida("Ese video no es de variantes.");
  const nuevo = siguienteEstado(madre.estado, "variantesListas");
  if (!nuevo) throw new TransicionInvalida(`No se pueden registrar versiones de un video en estado "${madre.estado}".`);

  await prisma.$transaction([
    prisma.videoEdicion.createMany({
      data: versiones.map((archivo, i) => ({
        cuentaId: madre.cuentaId,
        tipo: "variante" as const,
        clave: `Variantes/${madre.clave}#${i + 1}`,
        nombre: `${madre.nombre} · versión ${i + 1}`,
        archivos: [],
        estado: "paraRevisar" as const,
        exportNombre: archivo,
      })),
    }),
    prisma.videoEdicion.update({ where: { id }, data: { estado: nuevo, error: null } }),
  ]);
}

export { estaActivo };
