/**
 * Hook de arranque de Next.js: corre una vez por proceso al bootear el
 * servidor. Arranca la renovación de tokens de Meta (ticket 07) y, desde
 * ADR-0022, otra vez el publicador (ADR-0004) y el worker de Ideas (ADR-0013).
 * Es seguro: el worker de Ideas solo promueve las Ideas marcadas con
 * `publicarDesdePanel`; las demás se siguen programando a mano (ADR-0020).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startTokenRenewalWorker } = await import("@/lib/worker/token-renewal-worker");
  startTokenRenewalWorker();
  const { startPublicadorWorker } = await import("@/lib/worker/publicador-worker");
  startPublicadorWorker();
  const { startIdeasWorker } = await import("@/lib/worker/ideas-worker");
  startIdeasWorker();
}
