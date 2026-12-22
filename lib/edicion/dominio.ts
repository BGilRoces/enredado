/**
 * Dominio de la Edición de videos (ver ADR-0021): reglas puras, sin base de
 * datos, para poder testearlas sin nada levantado. Un "video" es una unidad de
 * trabajo: un archivo suelto de Crudos, o una carpeta entera (todos los
 * archivos de una carpeta son partes de UN solo video).
 */

export const ESTADOS_VIDEO = [
  "pendienteIndicaciones",
  "enCola",
  "editando",
  "paraRevisar",
  "aprobado",
  "listo",
  "rehacer",
  "error",
  "descartado",
] as const;
export type EstadoVideo = (typeof ESTADOS_VIDEO)[number];

export type AccionVideo =
  | "mandarAEditar"
  | "empezar"
  | "terminar"
  | "fallar"
  | "aprobar"
  | "rehacer"
  | "confirmarMovido"
  | "reintentar"
  | "variantesListas"
  | "descartar";

const TRANSICIONES: Record<EstadoVideo, Partial<Record<AccionVideo, EstadoVideo>>> = {
  // Recién detectado: espera que el dueño toque "Editar" (antes puede escribirle instrucciones).
  pendienteIndicaciones: { mandarAEditar: "enCola", descartar: "descartado" },
  enCola: { empezar: "editando", descartar: "descartado" },
  editando: { terminar: "paraRevisar", variantesListas: "listo", fallar: "error" },
  // Editado pero sin confirmar: se aprueba o se manda a rehacer.
  paraRevisar: { aprobar: "aprobado", rehacer: "rehacer", descartar: "descartado" },
  // Aprobado en la app; falta que el worker lo mueva a "Listos" y el crudo a "Subidos".
  aprobado: { confirmarMovido: "listo" },
  rehacer: { empezar: "editando", descartar: "descartado" },
  error: { reintentar: "enCola", descartar: "descartado" },
  listo: {},
  descartado: {},
};

/** Estado al que lleva la acción, o null si no se puede hacer desde el estado actual. */
export function siguienteEstado(estado: EstadoVideo, accion: AccionVideo): EstadoVideo | null {
  return TRANSICIONES[estado][accion] ?? null;
}

/** Se pueden escribir/cambiar las instrucciones mientras el worker todavía no está editando. */
export function admiteInstrucciones(estado: EstadoVideo): boolean {
  return (["pendienteIndicaciones", "enCola", "paraRevisar", "rehacer", "error"] as EstadoVideo[]).includes(estado);
}

/** El video sigue en juego (no terminó ni se descartó). */
export function estaActivo(estado: EstadoVideo): boolean {
  return estado !== "listo" && estado !== "descartado";
}

// ─── Crudos ────────────────────────────────────────────────────────────────

/** Carpetas de Crudos que el worker mira, y el estado con el que nace un video de cada una. Ninguna se edita sola. */
export const CARPETAS_CRUDOS: Record<string, EstadoVideo> = {
  "Para editar": "pendienteIndicaciones",
  "Con indicaciones": "pendienteIndicaciones",
};

const EXTENSIONES_VIDEO = new Set([".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi"]);

export type TipoVideo = "edicion" | "variantes" | "variante";

export interface UnidadCrudo {
  /** "edicion": un crudo a editar. "variantes": un video ya terminado al que hay que sacarle versiones. */
  tipo: "edicion" | "variantes";
  /** Identificador estable: "Para editar/dia1" (carpeta) o "Para editar/video.mp4" (archivo suelto). */
  clave: string;
  nombre: string;
  esCarpeta: boolean;
  /** Rutas relativas a Crudos/, en orden natural (clip2 antes que clip10). */
  archivos: string[];
  estadoInicial: EstadoVideo;
}

function extension(nombre: string): string {
  const i = nombre.lastIndexOf(".");
  return i < 0 ? "" : nombre.slice(i).toLowerCase();
}

function esVideoReal(ruta: string): boolean {
  const nombre = ruta.split("/").pop() ?? "";
  if (nombre.startsWith(".") || nombre.startsWith("~$")) return false; // ocultos y temporales de Office/Drive
  return EXTENSIONES_VIDEO.has(extension(nombre));
}

const comparadorNatural = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/**
 * Agrupa los archivos escaneados de Crudos/ en videos. Una carpeta (en
 * cualquier nivel de profundidad) es UN video; un archivo suelto es un video
 * por sí mismo. Ignora lo que no es video y las carpetas que no se miran.
 */
export function agruparCrudos(rutas: string[]): UnidadCrudo[] {
  const porClave = new Map<string, UnidadCrudo>();

  for (const cruda of rutas) {
    const ruta = cruda.replace(/\\/g, "/").replace(/^\/+/, "");
    const partes = ruta.split("/");
    const estadoInicial = CARPETAS_CRUDOS[partes[0]];
    if (!estadoInicial || partes.length < 2 || !esVideoReal(ruta)) continue;

    const esCarpeta = partes.length > 2;
    const clave = esCarpeta ? `${partes[0]}/${partes[1]}` : ruta;
    const unidad = porClave.get(clave) ?? {
      clave,
      nombre: esCarpeta ? partes[1] : partes[1].replace(/\.[^.]+$/, ""),
      esCarpeta,
      archivos: [],
      estadoInicial,
      tipo: "edicion",
    };
    unidad.archivos.push(ruta);
    porClave.set(clave, unidad);
  }

  const unidades = [...porClave.values()];
  for (const u of unidades) u.archivos.sort(comparadorNatural.compare);
  return unidades.sort((a, b) => comparadorNatural.compare(a.clave, b.clave));
}

export interface VideoExistente {
  clave: string;
  estado: EstadoVideo;
}

/**
 * Compara lo que el worker ve en Crudos/ contra lo que ya está registrado.
 * - `crear`: unidades nuevas (no hay un video activo con esa clave).
 * - `desaparecidos`: videos que todavía no se empezaron a editar y cuyo crudo
 *   ya no está (lo borraron o movieron a mano): hay que marcarlos con error.
 */
export function reconciliar(
  existentes: VideoExistente[],
  escaneadas: UnidadCrudo[],
): { crear: UnidadCrudo[]; desaparecidos: string[] } {
  const activos = new Map(existentes.filter((v) => estaActivo(v.estado)).map((v) => [v.clave, v]));
  const vistas = new Set(escaneadas.map((u) => u.clave));

  const crear = escaneadas.filter((u) => !activos.has(u.clave));
  const desaparecidos = [...activos.values()]
    .filter((v) => (["pendienteIndicaciones", "enCola", "rehacer"] as EstadoVideo[]).includes(v.estado) && !vistas.has(v.clave))
    .map((v) => v.clave);

  return { crear, desaparecidos };
}

// ─── Contadores ────────────────────────────────────────────────────────────

export interface Contadores {
  /** Faltan editar: sin indicaciones, en cola, editándose, a rehacer o con error. */
  faltan: number;
  /** Ya editados por Claude (para revisar, aprobados o listos). */
  editados: number;
  paraRevisar: number;
  listos: number;
}

export function contar(estados: EstadoVideo[]): Contadores {
  const n = (...lista: EstadoVideo[]) => estados.filter((e) => lista.includes(e)).length;
  return {
    faltan: n("pendienteIndicaciones", "enCola", "editando", "rehacer", "error"),
    editados: n("paraRevisar", "aprobado", "listo"),
    paraRevisar: n("paraRevisar"),
    listos: n("listo"),
  };
}

// ─── Videos terminados (para sacarles versiones) ────────────────────────────

/** Carpeta, dentro de Terminados/, donde se deja un video ya terminado para generarle versiones. */
export const CARPETA_PARA_VARIANTES = "Para variantes";

/**
 * Cada archivo de video suelto en Terminados/Para variantes es un video al que
 * se le sacan versiones. (Una carpeta no tiene sentido acá: ya está terminado.)
 * Las rutas vienen relativas a Terminados/.
 */
export function agruparTerminados(rutas: string[]): UnidadCrudo[] {
  const unidades: UnidadCrudo[] = [];
  for (const cruda of rutas) {
    const ruta = cruda.replace(/\\/g, "/").replace(/^\/+/, "");
    const partes = ruta.split("/");
    if (partes.length !== 2 || partes[0] !== CARPETA_PARA_VARIANTES || !esVideoReal(ruta)) continue;
    unidades.push({
      clave: ruta,
      nombre: partes[1].replace(/\.[^.]+$/, ""),
      esCarpeta: false,
      archivos: [ruta],
      estadoInicial: "enCola",
      tipo: "variantes",
    });
  }
  return unidades.sort((a, b) => comparadorNatural.compare(a.clave, b.clave));
}
