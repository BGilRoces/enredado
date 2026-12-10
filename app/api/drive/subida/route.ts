import { z } from "zod";
import { conTokenDeDrive, ID_DRIVE } from "@/lib/drive/acceso";
import { iniciarSubida } from "@/lib/drive/escritura";
import { APP_URL } from "@/lib/config/app-url";

export const dynamic = "force-dynamic";

const schema = z.object({
  nombre: z.string().trim().min(1).max(250),
  mimeType: z.string().max(120).default(""),
  tamano: z.number().int().positive(),
  carpetaId: z.string().regex(ID_DRIVE).or(z.literal("root")),
});

/**
 * Abre una subida reanudable en Drive y devuelve su URL: el navegador manda el
 * archivo directo a Google (no pasa por el VPS) y el token nunca sale del servidor.
 */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Datos inválidos" }, { status: 400 });
  // Google exige el Origin real de la página que va a subir para habilitar CORS en la sesión.
  const origen = request.headers.get("origin") ?? APP_URL;
  return conTokenDeDrive(async (token) => {
    const urlSubida = await iniciarSubida({ ...parsed.data, origen }, token);
    return Response.json({ urlSubida });
  });
}
