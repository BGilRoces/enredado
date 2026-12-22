import type { ConfigEdicion } from "@prisma/client";

/**
 * Las carpetas que usa el worker de edición. Cada una se configura por
 * separado: ruta en la PC e id de Drive. `clave` es el sufijo de las columnas
 * de ConfigEdicion (ruta<Clave> / drive<Clave>).
 */
export const CARPETAS_EDICION = [
  { clave: "ParaEditar", etiqueta: "Crudos · Para editar", ayuda: "Lo que dejás acá aparece en el panel y se edita cuando tocás Editar. Una subcarpeta cuenta como UN video.", requerida: true, usaId: false },
  { clave: "ConIndicaciones", etiqueta: "Crudos · Con indicaciones", ayuda: "Igual que la anterior; sirve para separar lo que querés editar con instrucciones.", requerida: true, usaId: false },
  { clave: "Subidos", etiqueta: "Crudos · Subidos", ayuda: "Acá se guardan los crudos cuya edición ya aprobaste. No dejes nada a mano: los mueve el worker al aprobar.", requerida: true, usaId: false },
  { clave: "ParaRevisar", etiqueta: "Exports · Para revisar", ayuda: "Acá deja el worker los videos editados, sin confirmar.", requerida: true, usaId: true },
  { clave: "Listos", etiqueta: "Exports · Listos", ayuda: "Acá pasan los videos aprobados, listos para programar en Instagram.", requerida: true, usaId: true },
  { clave: "ParaVariantes", etiqueta: "Terminados · Para variantes (opcional)", ayuda: "Dejá acá un video ya terminado para que el worker le saque versiones (reels de prueba).", requerida: false, usaId: false },
  { clave: "Procesados", etiqueta: "Terminados · Procesados (opcional)", ayuda: "Cuando se le sacan las versiones a un video, se crea acá una subcarpeta con su nombre: el original (marcado \"(original)\") y, a medida que las aprobás, sus versiones. Todo junto.", requerida: false, usaId: true },
] as const;

export type ClaveCarpeta = (typeof CARPETAS_EDICION)[number]["clave"];

export function campoRuta(clave: ClaveCarpeta) {
  return `ruta${clave}` as const;
}

export function campoDrive(clave: ClaveCarpeta) {
  return `drive${clave}` as const;
}

/** Nombre del video original de una versión: "Variantes/Para variantes/final.mp4#2" -> "final" (igual que en el worker). */
export function nombreBaseDeVariante(clave: string): string {
  const archivo = clave.replace(/#\d+$/, "").split("/").pop() ?? "";
  return archivo.replace(/\.[^.]*$/, "");
}

/** Rutas en la PC por carpeta (null = no configurada), tal como las usa el worker. */
export function rutasDeConfig(config: ConfigEdicion) {
  return {
    paraEditar: config.rutaParaEditar,
    conIndicaciones: config.rutaConIndicaciones,
    subidos: config.rutaSubidos,
    paraRevisar: config.rutaParaRevisar,
    listos: config.rutaListos,
    paraVariantes: config.rutaParaVariantes,
    procesados: config.rutaProcesados,
  };
}
