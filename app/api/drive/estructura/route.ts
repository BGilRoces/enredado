import { z } from "zod";
import { conTokenDeDrive, ID_DRIVE } from "@/lib/drive/acceso";
import { asegurarEstructuraDeMarca } from "@/lib/drive/escritura";

export const dynamic = "force-dynamic";

const schema = z.object({ raizId: z.string().regex(ID_DRIVE) });

/** Crea (si faltan) las carpetas que usa el sistema dentro de la carpeta de una marca. */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Datos inválidos" }, { status: 400 });
  return conTokenDeDrive(async (token) => Response.json({ carpetas: await asegurarEstructuraDeMarca(parsed.data.raizId, token) }));
}
