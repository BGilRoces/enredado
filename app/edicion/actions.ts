"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { asegurarAccesoACuenta } from "@/lib/auth/cuenta-permitida";
import { admiteInstrucciones, type AccionVideo } from "@/lib/edicion/dominio";
import { resolverExportEnDrive } from "@/lib/edicion/drive-export";
import { aplicarAccion } from "@/lib/edicion/servicio";
import { crearIdea, marcarEnDrive } from "@/app/ideas/actions";

function revalidar() {
  revalidatePath("/edicion");
}

async function videoConAcceso(id: string) {
  const video = await prisma.videoEdicion.findUnique({ where: { id } });
  if (!video) throw new Error("Video no encontrado.");
  await asegurarAccesoACuenta(video.cuentaId);
  return video;
}

function texto(formData: FormData, campo: string): string | null {
  const valor = String(formData.get(campo) ?? "").trim();
  return valor === "" ? null : valor.slice(0, 4000);
}

/** Guarda las instrucciones de un video sin cambiarle el estado. */
export async function guardarInstrucciones(formData: FormData) {
  const video = await videoConAcceso(String(formData.get("id")));
  if (!admiteInstrucciones(video.estado)) throw new Error("Este video ya no admite cambios de instrucciones.");
  await prisma.videoEdicion.update({ where: { id: video.id }, data: { instrucciones: texto(formData, "instrucciones") } });
  revalidar();
}

/** Acción del dueño sobre un video: mandar a editar, aprobar, rehacer (con corrección), reintentar o descartar. */
export async function accionVideo(formData: FormData) {
  const video = await videoConAcceso(String(formData.get("id")));
  const accion = String(formData.get("accion")) as AccionVideo;
  if (!["mandarAEditar", "aprobar", "rehacer", "reintentar", "descartar"].includes(accion)) {
    throw new Error("Acción no permitida desde el panel.");
  }
  if (video.tipo === "variante" && accion === "rehacer") {
    throw new Error("Una versión no se rehace: aprobala, descartala o sacá otras versiones del video original.");
  }
  const instrucciones = formData.has("instrucciones") ? texto(formData, "instrucciones") : undefined;
  const correccion = accion === "rehacer" ? texto(formData, "correccion") : undefined;
  await aplicarAccion(video.id, accion, { instrucciones, correccion });
  revalidar();
}

/** Busca en Drive el archivo exportado de un video, para poder mostrarlo en el visor. */
export async function buscarExportEnDrive(formData: FormData) {
  const video = await videoConAcceso(String(formData.get("id")));
  if (!video.exportNombre) throw new Error("Este video todavía no tiene un export.");
  const config = await prisma.configEdicion.findUnique({ where: { cuentaId: video.cuentaId } });
  if (!config?.driveRaizId) throw new Error("Falta la carpeta de Drive de la Cuenta (configurala en Edición).");
  const fileId = await resolverExportEnDrive(config.driveRaizId, video.exportNombre);
  if (!fileId) throw new Error("Todavía no está en Drive: esperá a que termine de sincronizar y probá de nuevo.");
  await prisma.videoEdicion.update({ where: { id: video.id }, data: { exportDriveFileId: fileId } });
  revalidar();
}

/** Guarda dónde están las carpetas de una Cuenta y con qué estilo se editan sus videos. */
export async function guardarConfigEdicion(formData: FormData) {
  const cuentaId = String(formData.get("cuentaId"));
  await asegurarAccesoACuenta(cuentaId);
  const rutaLocal = texto(formData, "rutaLocal");
  const skill = texto(formData, "skill");
  if (!rutaLocal || !skill) throw new Error("Falta la ruta de la carpeta o la skill.");
  const datos = { rutaLocal, skill, driveRaizId: texto(formData, "driveRaizId"), recetaExtra: texto(formData, "recetaExtra") };
  await prisma.configEdicion.upsert({ where: { cuentaId }, create: { cuentaId, ...datos }, update: datos });
  revalidar();
}

/**
 * Convierte un video ya exportado en una Idea "En Drive" marcada para publicarse
 * desde el panel (ADR-0022) y lleva al detalle para ponerle caption y fecha.
 * Hace falta que el export ya esté resuelto en Drive (botón "Ver el video").
 */
export async function crearIdeaDesdeVideo(formData: FormData) {
  const video = await videoConAcceso(String(formData.get("id")));
  if (!video.exportDriveFileId) throw new Error('Primero tocá "Ver el video" para que se encuentre el export en Drive.');
  if (video.estado !== "paraRevisar" && video.estado !== "aprobado" && video.estado !== "listo") {
    throw new Error("El video todavía no está editado.");
  }
  // Un clic repetido no duplica la Idea: si ya existe una con ese archivo, se va a esa.
  const existente = await prisma.idea.findFirst({ where: { cuentaId: video.cuentaId, driveFileId: video.exportDriveFileId } });
  if (existente) redirect(`/ideas/${existente.id}`);
  const ideaId = await crearIdea({ cuentaId: video.cuentaId, titulo: video.nombre, tipo: "reel" });
  await marcarEnDrive(ideaId, `https://drive.google.com/file/d/${video.exportDriveFileId}/view`);
  // Las versiones de un video terminado salen como reels de prueba (ADR-0023).
  await prisma.idea.update({ where: { id: ideaId }, data: { publicarDesdePanel: true, reelDePrueba: video.tipo === "variante" } });
  redirect(`/ideas/${ideaId}`);
}
