import { prisma } from "@/lib/db/prisma";
import {
  agruparCrudos,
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
 * Los archivos nuevos nacen en "enCola" (o esperando indicaciones si están en
 * "Con indicaciones"); los que ya estaban no se tocan.
 */
export async function sincronizarCrudos(cuentaId: string, rutas: string[]) {
  const escaneadas = agruparCrudos(rutas);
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

export { estaActivo };
