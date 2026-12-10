import { EstadoPublicacion, TipoMedia, TipoPublicacion } from "@prisma/client";

export type { TipoMedia };

export interface ArchivoDrive {
  data: Buffer;
  mimeType: string;
}

export interface DriveClient {
  /**
   * `resourceKey`: Drive lo exige para archivos compartidos por link (no
   * compartidos directo con la cuenta) desde 2021 — sin él, la API responde
   * 404 aunque el archivo exista y haya acceso real. El Picker lo entrega
   * junto al id cuando corresponde.
   */
  descargarArchivo(driveFileId: string, accessToken: string, resourceKey?: string): Promise<ArchivoDrive>;
}

export interface StorageClient {
  subir(nombre: string, data: Buffer, contentType: string): Promise<{ url: string }>;
  borrar(nombre: string): Promise<void>;
}

export type MediaContenedor = { tipo: TipoMedia; url: string };

export interface CrearContenedorInput {
  tipoPublicacion: TipoPublicacion;
  media: MediaContenedor;
  caption?: string;
  /** Solo Reels: publicarlo como reel de prueba, con graduación manual (ADR-0023). */
  reelDePrueba?: boolean;
}

/**
 * Estado de procesamiento del contenedor en la Graph API. Las imágenes
 * quedan "listo" casi de inmediato; los videos/Reels tardan y hay que
 * esperarlos (ver lib/publicador/publicar-desde-storage.ts).
 */
export type EstadoContenedor = "en_progreso" | "listo" | "error";

export interface CrearContenedorCarouselInput {
  /** 2 a 10 elementos — límite fijo de Instagram para carousels. */
  items: MediaContenedor[];
  caption?: string;
}

export interface MetaPublishClient {
  createContainer(
    igUserId: string,
    accessToken: string,
    input: CrearContenedorInput
  ): Promise<{ containerId: string }>;
  createCarouselContainer(
    igUserId: string,
    accessToken: string,
    input: CrearContenedorCarouselInput
  ): Promise<{ containerId: string }>;
  getContainerStatus(
    igUserId: string,
    accessToken: string,
    containerId: string
  ): Promise<EstadoContenedor>;
  publishContainer(
    igUserId: string,
    accessToken: string,
    containerId: string
  ): Promise<{ mediaId: string }>;
}

export type ResultadoPublicacion =
  | { estado: typeof EstadoPublicacion.publicada; metaMediaId: string }
  | { estado: typeof EstadoPublicacion.fallida; error: string };

/** Resultado de bajar de Drive y subir a Storage (ADR-0009). */
export type PrepararResultado =
  | { ok: true; tipoMedia: TipoMedia; storageUrl: string }
  | { ok: false; error: string };

export interface ArchivoPreparado {
  driveFileId: string;
  tipoMedia: TipoMedia;
  storageUrl: string;
}

/** Resultado de preparar varios archivos para un carousel (ver ADR-0011). */
export type PrepararArchivosResultado =
  | { ok: true; archivos: ArchivoPreparado[] }
  | { ok: false; error: string };
