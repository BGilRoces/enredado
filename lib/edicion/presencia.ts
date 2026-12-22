/**
 * Última señal del worker de la PC, para avisar en el panel si está conectado.
 * Vive en memoria (el panel es un solo proceso): tras un redeploy se recupera
 * sola con la siguiente señal. En globalThis porque las rutas de API y las
 * páginas pueden cargar copias distintas del módulo.
 */
const global_ = globalThis as { ultimaSenalWorker?: number };

/** El worker da señal cada 30 s; con 90 s se toleran dos perdidas. */
const VIGENCIA_MS = 90_000;

export function registrarSenalDelWorker(ahora = Date.now()) {
  global_.ultimaSenalWorker = ahora;
}

export function workerConectado(ahora = Date.now()) {
  return global_.ultimaSenalWorker !== undefined && ahora - global_.ultimaSenalWorker < VIGENCIA_MS;
}
