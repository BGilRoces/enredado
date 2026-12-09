import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { obtenerCuentaIdPermitida } from "@/lib/auth/cuenta-permitida";
import { AppShell } from "@/components/app-shell";
import { DriveExplorador } from "@/components/drive-explorador";

export const dynamic = "force-dynamic";

export default async function DrivePage() {
  // Drive es un recurso global del panel: solo el dueño.
  if (await obtenerCuentaIdPermitida()) redirect("/");
  const credencial = await prisma.driveCredencial.findUnique({ where: { slot: "default" } });

  return (
    <AppShell active="edicion" ancho="completo">
      <h1 className="text-xl font-semibold tracking-tight text-zinc-900">Subir a Drive</h1>
      {!credencial ? (
        <p className="text-sm text-zinc-600">
          Primero conectá Drive en{" "}
          <a href="/configuracion" className="underline">Configuración</a>.
        </p>
      ) : (
        <>
          <p className="text-sm text-zinc-500">
            Elegí la carpeta y arrastrá los archivos. Se suben directo a Google Drive. Si Drive estaba conectado solo con permiso de lectura, reconectalo en Configuración para habilitar la subida.
          </p>
          <DriveExplorador />
        </>
      )}
    </AppShell>
  );
}
