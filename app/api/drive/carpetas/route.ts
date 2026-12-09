import { z } from "zod";
import { conTokenDeDrive, ID_DRIVE } from "@/lib/drive/acceso";
import { crearCarpeta, datosDeCarpeta, listarSubcarpetas, listarUnidadesCompartidas } from "@/lib/drive/escritura";

export const dynamic = "force-dynamic";

/** Subcarpetas de una carpeta ("root" = Mi unidad) y el camino hasta ella. Sin `padre`, la raíz con las unidades compartidas. */
export async function GET(request: Request) {
  const padre = new URL(request.url).searchParams.get("padre") ?? "root";
  if (padre !== "root" && !ID_DRIVE.test(padre)) return Response.json({ error: "Carpeta inválida" }, { status: 400 });

  return conTokenDeDrive(async (token) => {
    const carpetas = await listarSubcarpetas(padre, token);
    const unidades = padre === "root" ? await listarUnidadesCompartidas(token).catch(() => []) : [];
    const camino: { id: string; nombre: string }[] = [];
    let actual: string | null = padre === "root" ? null : padre;
    for (let i = 0; actual && i < 12; i++) {
      const d: { id: string; nombre: string; padreId: string | null } = await datosDeCarpeta(actual, token).catch(() => ({ id: actual!, nombre: "…", padreId: null }));
      camino.unshift({ id: d.id, nombre: d.nombre });
      actual = d.padreId;
    }
    return Response.json({ carpetas, unidades, camino });
  });
}

const crearSchema = z.object({ nombre: z.string().trim().min(1).max(200), padreId: z.string().regex(ID_DRIVE).or(z.literal("root")) });

export async function POST(request: Request) {
  const parsed = crearSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Datos inválidos" }, { status: 400 });
  return conTokenDeDrive(async (token) => Response.json(await crearCarpeta(parsed.data.nombre, parsed.data.padreId, token)));
}
