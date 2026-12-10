import { obtenerCuentaIdPermitida } from "@/lib/auth/cuenta-permitida";
import { mintDriveAccessToken } from "@/lib/drive-oauth/mint-access-token";
import { mensajeDeError } from "@/lib/mensaje-de-error";

/** Drive es un recurso global del panel: solo el dueño (sin restricción de Colaborador) lo usa para escribir. */
export async function conTokenDeDrive(accion: (token: string) => Promise<Response>): Promise<Response> {
  if (await obtenerCuentaIdPermitida()) return Response.json({ error: "No tenés acceso." }, { status: 403 });
  try {
    return await accion(await mintDriveAccessToken());
  } catch (e) {
    return Response.json({ error: mensajeDeError(e) }, { status: 502 });
  }
}

export const ID_DRIVE = /^[\w-]{1,200}$/;
