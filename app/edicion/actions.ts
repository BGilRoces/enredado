"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { asegurarAccesoACuenta } from "@/lib/auth/cuenta-permitida";
import { admiteInstrucciones, type AccionVideo } from "@/lib/edicion/dominio";
import { resolverExportEnDrive } from "@/lib/edicion/drive-export";
import { aplicarAccion } from "@/lib/edicion/servicio";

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
