"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { CARPETAS_EDICION, campoDrive, campoRuta, nombreBaseDeVariante } from "@/lib/edicion/carpetas";
import { asegurarAccesoACuenta } from "@/lib/auth/cuenta-permitida";
import { admiteInstrucciones, type AccionVideo } from "@/lib/edicion/dominio";
import { resolverExportEnDrive } from "@/lib/edicion/drive-export";
import { aplicarAccion, mandarTodosAEditar } from "@/lib/edicion/servicio";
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

/** El botón "Editar todos": manda a la cola todo lo que está sin editar en una Cuenta. */
export async function editarTodos(formData: FormData) {
  const cuentaId = String(formData.get("cuentaId"));
  await asegurarAccesoACuenta(cuentaId);
  await mandarTodosAEditar(cuentaId);
  revalidar();
}

/** Busca en Drive el archivo exportado de un video, para poder mostrarlo en el visor. */
export async function buscarExportEnDrive(formData: FormData) {
  const video = await videoConAcceso(String(formData.get("id")));
  if (!video.exportNombre) throw new Error("Este video todavía no tiene un export.");
  const config = await prisma.configEdicion.findUnique({ where: { cuentaId: video.cuentaId } });
  const carpetasDrive = [config?.driveParaRevisar, config?.driveListos].filter((id): id is string => !!id);
  const versionAprobada =
    video.tipo === "variante" && config?.driveProcesados
      ? { procesadosId: config.driveProcesados, subcarpeta: nombreBaseDeVariante(video.clave) }
      : undefined;
  if (carpetasDrive.length === 0 && !versionAprobada) {
    throw new Error('Falta el id de Drive de "Exports · Para revisar" (configuralo en Edición).');
  }
  const fileId = await resolverExportEnDrive(carpetasDrive, video.exportNombre, versionAprobada);
  if (!fileId) throw new Error("Todavía no está en Drive: esperá a que termine de sincronizar y probá de nuevo.");
  await prisma.videoEdicion.update({ where: { id: video.id }, data: { exportDriveFileId: fileId } });
  revalidar();
}

/** Guarda dónde están las carpetas de una Cuenta y con qué estilo se editan sus videos. */
export async function guardarConfigEdicion(formData: FormData) {
  const cuentaId = String(formData.get("cuentaId"));
  await asegurarAccesoACuenta(cuentaId);
  const skill = texto(formData, "skill");
  if (!skill) throw new Error("Falta la skill de edición.");

  const carpetas: Record<string, string | null> = {};
  for (const c of CARPETAS_EDICION) {
    const ruta = texto(formData, campoRuta(c.clave));
    if (c.requerida && !ruta) throw new Error(`Falta la ruta de "${c.etiqueta}".`);
    carpetas[campoRuta(c.clave)] = ruta;
    carpetas[campoDrive(c.clave)] = texto(formData, campoDrive(c.clave));
  }
  // Las dos carpetas de Terminados van juntas: una sola no alcanza para sacar versiones.
  if (!carpetas.rutaParaVariantes !== !carpetas.rutaProcesados) {
    throw new Error('"Terminados · Para variantes" y "Terminados · Procesados" se completan las dos o ninguna.');
  }

  const datos = { skill, recetaExtra: texto(formData, "recetaExtra"), ...carpetas } as Prisma.ConfigEdicionUncheckedUpdateInput;
  await prisma.configEdicion.upsert({
    where: { cuentaId },
    create: { cuentaId, ...datos } as Prisma.ConfigEdicionUncheckedCreateInput,
    update: datos,
  });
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
