"use server";

import { revalidatePath } from "next/cache";
import { EstadoIdea, EstadoPublicacion, TipoPublicacion, type Idea, type Publicacion } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { asegurarAccesoACuenta, asegurarAccesoAIdea } from "@/lib/auth/cuenta-permitida";
import { esFormatoMediaSoportado } from "@/lib/publicador/preparar-archivo";
import { MAX_ARCHIVOS_CAROUSEL } from "@/lib/publicador/limites";
import { parsearDriveFolderId, parsearDriveLink } from "@/lib/ideas/parsear-drive-file-id";
import { mintDriveAccessToken } from "@/lib/drive-oauth/mint-access-token";
import { listarArchivosDeCarpeta } from "@/lib/drive/listar-carpeta";
import { mensajeDeError } from "@/lib/mensaje-de-error";
import { tick as tickIdeasWorker } from "@/lib/worker/ideas-worker";

type IdeaConPublicaciones = Idea & { publicaciones: Pick<Publicacion, "id" | "estado">[] };

function revalidarIdeas() {
  revalidatePath("/ideas");
  revalidatePath("/ideas/calendario");
  // Sin esto, una acción disparada desde /ideas/[id] guardaba en la base pero
  // la página no se volvía a renderizar: parecía que no pasaba nada.
  revalidatePath("/ideas/[id]", "page");
}

async function obtenerIdeaOTirar(id: string): Promise<IdeaConPublicaciones> {
  const idea = await prisma.idea.findUnique({
    where: { id },
    include: { publicaciones: { select: { id: true, estado: true } }, colaboradoras: { select: { id: true } } },
  });
  if (!idea) throw new Error("Idea no encontrada.");
  await asegurarAccesoAIdea(idea);
  return idea;
}

/** Sólo las Ideas que el panel ya publicó (historial anterior a ADR-0020) quedan congeladas: ahí el archivo ya salió. */
function asegurarNoPromocionada(idea: IdeaConPublicaciones) {
  if (idea.publicaciones.some((p) => p.estado === EstadoPublicacion.publicada)) {
    throw new Error("Esta Idea ya se publicó, no se puede editar así.");
  }
}

/** Null = idea general (de marca). Tira si el Producto no existe o es de otra Cuenta. */
async function validarProducto(cuentaId: string, productoId: string | null | undefined): Promise<string | null> {
  if (!productoId) return null;
  const producto = await prisma.producto.findUnique({ where: { id: productoId } });
  if (!producto || producto.cuentaId !== cuentaId) {
    throw new Error("Ese producto no pertenece a la Cuenta de la idea.");
  }
  return producto.id;
}

/** Ids únicos y existentes, sin la Cuenta principal (no puede colaborar consigo misma). */
async function validarColaboradoras(cuentaId: string, ids: string[] | undefined): Promise<string[]> {
  const unicos = [...new Set(ids ?? [])].filter((id) => id !== cuentaId);
  if (unicos.length === 0) return [];
  const existentes = await prisma.cuenta.count({ where: { id: { in: unicos } } });
  if (existentes !== unicos.length) throw new Error("Alguna de las Cuentas colaboradoras no existe.");
  return unicos;
}

export interface CrearIdeaInput {
  cuentaId: string;
  /** Otras Cuentas que participan en colab; sin valor = idea de una sola Cuenta. */
  colaboradoraIds?: string[];
  /** Sin valor = idea general (de marca). */
  productoId?: string | null;
  titulo: string;
  tipo: TipoPublicacion;
  descripcion?: string;
  guion?: string;
  linkReferencia1?: string;
  linkReferencia2?: string;
  caption?: string;
  audio?: string;
  /** Si viene, la Idea nace ya calendarizada (ej.: creada desde un día del calendario). */
  programadaPara?: Date;
  /** Solo para Reels (ADR-0023). */
  reelDePrueba?: boolean;
}

export async function crearIdea(input: CrearIdeaInput): Promise<string> {
  const cuenta = await prisma.cuenta.findUnique({ where: { id: input.cuentaId } });
  if (!cuenta) throw new Error("La Cuenta elegida no existe.");
  await asegurarAccesoACuenta(cuenta.id);
  if (!input.titulo.trim()) throw new Error("El título no puede estar vacío.");

  const productoId = await validarProducto(cuenta.id, input.productoId);
  const colaboradoraIds = await validarColaboradoras(cuenta.id, input.colaboradoraIds);

  const idea = await prisma.idea.create({
    data: {
      cuentaId: cuenta.id,
      colaboradoras: { connect: colaboradoraIds.map((id) => ({ id })) },
      productoId,
      titulo: input.titulo.trim(),
      tipo: input.tipo,
      descripcion: input.descripcion || null,
      guion: input.guion || null,
      linkReferencia1: input.linkReferencia1 || null,
      linkReferencia2: input.linkReferencia2 || null,
      caption: input.caption || null,
      audio: input.audio?.trim() || null,
      estado: EstadoIdea.idea,
      programadaPara: input.programadaPara ?? null,
      reelDePrueba: input.reelDePrueba === true && input.tipo === TipoPublicacion.reel,
    },
  });
  revalidarIdeas();
  return idea.id;
}

export interface ActualizarIdeaInput {
  /** `undefined` = no tocar; lista = reemplaza las Cuentas colaboradoras (vacía = sin colab). */
  colaboradoraIds?: string[];
  /** `undefined` = no tocar; `null` = pasar a idea general (de marca). */
  productoId?: string | null;
  titulo: string;
  descripcion?: string;
  guion?: string;
  linkReferencia1?: string;
  linkReferencia2?: string;
  caption?: string;
  audio?: string;
}

/**
 * Producto/título/descripción/guión/links/caption/audio son notas, siempre editables.
 */
export async function actualizarIdea(id: string, data: ActualizarIdeaInput): Promise<void> {
  const idea = await obtenerIdeaOTirar(id);
  if (!data.titulo.trim()) throw new Error("El título no puede estar vacío.");
  const productoId = data.productoId === undefined ? undefined : await validarProducto(idea.cuentaId, data.productoId);

  const colaboradoraIds =
    data.colaboradoraIds === undefined ? undefined : await validarColaboradoras(idea.cuentaId, data.colaboradoraIds);

  await prisma.idea.update({
    where: { id },
    data: {
      ...(productoId !== undefined && { productoId }),
      ...(colaboradoraIds !== undefined && { colaboradoras: { set: colaboradoraIds.map((id) => ({ id })) } }),
      titulo: data.titulo.trim(),
      descripcion: data.descripcion || null,
      guion: data.guion || null,
      linkReferencia1: data.linkReferencia1 || null,
      linkReferencia2: data.linkReferencia2 || null,
      caption: data.caption || null,
      audio: data.audio?.trim() || null,
    },
  });

  revalidarIdeas();
}

/**
 * Parsea y valida el link antes de marcar "en Drive" — evita el estado
 * intermedio inválido "enDrive sin archivo(s)". Acepta tanto el link de un
 * archivo puntual como el de una carpeta entera (ver ADR-0016): un Post con
 * carpeta se promociona como carousel, una Historia con carpeta como varias
 * Publicaciones seguidas — un Reel siempre es un solo video, así que una
 * carpeta no tiene sentido ahí.
 */
export async function marcarEnDrive(id: string, driveLink: string): Promise<void> {
  const idea = await obtenerIdeaOTirar(id);
  asegurarNoPromocionada(idea);

  const archivo = parsearDriveLink(driveLink);
  if (archivo) {
    await prisma.$transaction([
      prisma.ideaArchivo.deleteMany({ where: { ideaId: id } }),
      prisma.idea.update({
        where: { id },
        data: {
          driveLink: driveLink.trim(),
          driveFileId: archivo.driveFileId,
          driveResourceKey: archivo.resourceKey ?? null,
          estado: EstadoIdea.enDrive,
        },
      }),
    ]);
    revalidarIdeas();
    return;
  }

  const folderId = parsearDriveFolderId(driveLink);
  if (!folderId) {
    throw new Error('Ese link no parece ser de un archivo ni de una carpeta de Google Drive (probá con el de "Compartir").');
  }
  if (idea.tipo === TipoPublicacion.reel) {
    throw new Error("Un Reel es un solo video — pegá el link del archivo puntual, no el de una carpeta.");
  }

  let accessToken: string;
  try {
    accessToken = await mintDriveAccessToken();
  } catch (error) {
    throw new Error(mensajeDeError(error));
  }

  const archivosDeCarpeta = await listarArchivosDeCarpeta(folderId, accessToken);
  const soportados = archivosDeCarpeta.filter((a) => esFormatoMediaSoportado(a.mimeType));
  if (soportados.length === 0) {
    throw new Error("Esa carpeta no tiene fotos ni videos en un formato que Instagram acepte.");
  }

  const limite = idea.tipo === TipoPublicacion.post ? MAX_ARCHIVOS_CAROUSEL : soportados.length;
  const elegidos = soportados.slice(0, limite);

  await prisma.$transaction([
    prisma.ideaArchivo.deleteMany({ where: { ideaId: id } }),
    prisma.idea.update({
      where: { id },
      data: {
        driveLink: driveLink.trim(),
        driveFileId: null,
        driveResourceKey: null,
        estado: EstadoIdea.enDrive,
        archivos: {
          create: elegidos.map((a, orden) => ({
            orden,
            driveFileId: a.id,
            driveResourceKey: a.resourceKey ?? null,
            nombre: a.nombre,
          })),
        },
      },
    }),
  ]);
  revalidarIdeas();
}

/** Reordena los archivos de la carpeta de una Idea por drag-and-drop: recibe la lista completa de ids en el orden final. */
export async function reordenarArchivosIdea(id: string, idsEnOrden: string[]): Promise<void> {
  const idea = await obtenerIdeaOTirar(id);
  asegurarNoPromocionada(idea);

  const archivos = await prisma.ideaArchivo.findMany({ where: { ideaId: id } });
  const mismosIds =
    idsEnOrden.length === archivos.length && archivos.every((a) => idsEnOrden.includes(a.id));
  if (!mismosIds) {
    throw new Error("La lista de archivos cambió mientras tanto — recargá la página e intentá de nuevo.");
  }

  await prisma.$transaction(
    idsEnOrden.map((archivoId, orden) => prisma.ideaArchivo.update({ where: { id: archivoId }, data: { orden } }))
  );
  revalidarIdeas();
}

/**
 * Saca un archivo de la carpeta cargada sin subirlo — no toca nada en Drive,
 * sólo la selección local de la Idea. No deja vaciar del todo (ver
 * promoverIdea): si el usuario quiere una carpeta vacía tiene que sacar el
 * link de Drive en vez de borrar archivo por archivo.
 */
export async function eliminarArchivoIdea(id: string, archivoId: string): Promise<void> {
  const idea = await obtenerIdeaOTirar(id);
  asegurarNoPromocionada(idea);

  const restantes = await prisma.ideaArchivo.count({ where: { ideaId: id } });
  if (restantes <= 1) {
    throw new Error("No podés sacar el último archivo de la carpeta — pegá otro link de Drive si querés vaciarla.");
  }

  const { count } = await prisma.ideaArchivo.deleteMany({ where: { id: archivoId, ideaId: id } });
  if (count === 0) throw new Error("Archivo no encontrado.");
  revalidarIdeas();
}

const ESTADOS_MANUALES = [EstadoIdea.idea, EstadoIdea.guionada, EstadoIdea.grabada, EstadoIdea.editada, EstadoIdea.enDrive] as const;

/**
 * Transiciones manuales de estado. "En Drive" no exige link: sirve para marcar
 * que el archivo ya está listo aunque no se vaya a pegar el link acá (con
 * link, marcarEnDrive además valida y carga los archivos).
 */
export async function cambiarEstadoIdea(id: string, estado: (typeof ESTADOS_MANUALES)[number]): Promise<void> {
  if (!ESTADOS_MANUALES.includes(estado)) {
    throw new Error("Estado no válido.");
  }
  const idea = await obtenerIdeaOTirar(id);
  asegurarNoPromocionada(idea);

  await prisma.idea.update({ where: { id }, data: { estado } });
  revalidarIdeas();
}

/**
 * Calendarizar = setear `programadaPara` en la misma fila (ver ADR-0013), no
 * crea nada nuevo. Cambiar la fecha invalida la marca "programada en IG": lo
 * que ya quedó agendado en la app tiene la hora vieja y hay que rehacerlo.
 */
export async function calendarizarIdea(id: string, programadaPara: Date): Promise<void> {
  const idea = await obtenerIdeaOTirar(id);
  const cambioFecha = idea.programadaPara?.getTime() !== programadaPara.getTime();

  await prisma.idea.update({
    where: { id },
    data: { programadaPara, ...(cambioFecha && { programadaEnIgEl: null }) },
  });
  revalidarIdeas();
}

export async function descalendarizarIdea(id: string): Promise<void> {
  await obtenerIdeaOTirar(id);
  await prisma.idea.update({ where: { id }, data: { programadaPara: null, programadaEnIgEl: null } });
  revalidarIdeas();
}

/**
 * Marca (o desmarca) que la Idea ya quedó programada en la app de Instagram
 * (ver ADR-0020). Es lo único que "programar" significa en el panel: no
 * publica nada, sólo saca la Idea de la lista de "falta programar en IG".
 */
export async function marcarProgramadaEnIg(id: string, programada: boolean): Promise<void> {
  const idea = await obtenerIdeaOTirar(id);
  if (programada && !idea.programadaPara) {
    throw new Error("Primero ponele fecha y hora a la Idea (la que programaste en Instagram).");
  }
  await prisma.idea.update({ where: { id }, data: { programadaEnIgEl: programada ? new Date() : null } });
  revalidarIdeas();
  revalidatePath("/");
}

/**
 * Elige cómo sale la Idea (ADR-0022): `true` = el panel la publica solo, vía
 * API y SIN audio de la biblioteca; `false` = se programa a mano en la app de
 * Instagram (con audio). Por defecto es false.
 */
export async function cambiarPublicarDesdePanel(id: string, desdePanel: boolean): Promise<void> {
  const idea = await obtenerIdeaOTirar(id);
  asegurarNoPromocionada(idea);
  if (desdePanel && idea.estado !== EstadoIdea.enDrive) {
    throw new Error('Para publicarla desde el panel tiene que estar "En Drive" (con el link del archivo).');
  }
  if (!desdePanel && idea.publicaciones.some((p) => p.estado === EstadoPublicacion.pendiente || p.estado === EstadoPublicacion.publicando)) {
    throw new Error("Ya se está publicando: esperá a que termine o cancelala antes de pasarla a manual.");
  }
  await prisma.idea.update({ where: { id }, data: { publicarDesdePanel: desdePanel, ...(desdePanel && { programadaEnIgEl: null }) } });
  revalidarIdeas();
  revalidatePath("/");
}

/** Marca (o desmarca) que la Idea salga como reel de prueba (ADR-0023). Solo aplica a Reels que se publican desde el panel. */
export async function cambiarReelDePrueba(id: string, reelDePrueba: boolean): Promise<void> {
  const idea = await obtenerIdeaOTirar(id);
  asegurarNoPromocionada(idea);
  if (reelDePrueba && idea.tipo !== TipoPublicacion.reel) throw new Error("Solo un Reel puede ser un reel de prueba.");
  if (idea.publicaciones.some((p) => p.estado === EstadoPublicacion.pendiente || p.estado === EstadoPublicacion.publicando)) {
    throw new Error("Ya se está publicando: esperá a que termine para cambiarlo.");
  }
  await prisma.idea.update({ where: { id }, data: { reelDePrueba } });
  revalidarIdeas();
}

/**
 * "Publicar ahora" (ADR-0022): pone la fecha en este momento y le pide al
 * worker de Ideas que la promueva ya, sin esperar su intervalo. No espera a que
 * Instagram termine de procesar el video (puede tardar minutos): el estado se ve
 * en la propia Idea. Si un intento anterior falló, se desvincula para reintentar.
 */
export async function publicarIdeaAhora(id: string): Promise<void> {
  const idea = await obtenerIdeaOTirar(id);
  asegurarNoPromocionada(idea);
  if (!idea.publicarDesdePanel) throw new Error("Primero marcala para publicarse desde el panel.");
  if (idea.estado !== EstadoIdea.enDrive) throw new Error('Tiene que estar "En Drive" para publicarse.');
  if (idea.publicaciones.some((p) => p.estado === EstadoPublicacion.pendiente || p.estado === EstadoPublicacion.publicando)) {
    throw new Error("Ya se está publicando.");
  }
  const cuenta = await prisma.cuenta.findUnique({ where: { id: idea.cuentaId } });
  if (cuenta?.estado !== "conectada") {
    throw new Error("La Cuenta de Instagram no está conectada: reconectala en Cuentas antes de publicar.");
  }

  await prisma.$transaction([
    // Los intentos fallidos o cancelados quedan en el historial, pero desvinculados para poder reintentar.
    prisma.publicacion.updateMany({
      where: { ideaId: id, estado: { in: [EstadoPublicacion.fallida, EstadoPublicacion.cancelada] } },
      data: { ideaId: null },
    }),
    prisma.idea.update({ where: { id }, data: { programadaPara: new Date() } }),
  ]);
  revalidarIdeas();
  revalidatePath("/");
  void tickIdeasWorker().catch((error) => console.error("[publicar-ahora] tick falló:", error));
}

/**
 * Marca (o desmarca) la Idea como publicada en Instagram: sale del listado de
 * /ideas y queda en "Ver publicadas". No publica nada (ver ADR-0020).
 */
export async function marcarPublicada(id: string, publicada: boolean): Promise<void> {
  await obtenerIdeaOTirar(id);
  await prisma.idea.update({ where: { id }, data: { publicadaEl: publicada ? new Date() : null } });
  revalidarIdeas();
  revalidatePath("/");
}

/** Borra la Idea; lo ya publicado en Instagram y el historial de Publicaciones no se tocan (se desvinculan). */
export async function eliminarIdea(id: string): Promise<void> {
  await obtenerIdeaOTirar(id);
  await prisma.idea.delete({ where: { id } });
  revalidarIdeas();
}
