import { prisma } from "@/lib/db/prisma";
import { obtenerCuentaIdPermitida } from "@/lib/auth/cuenta-permitida";
import { AppShell } from "@/components/app-shell";
import { VideoEdicionFila } from "@/components/video-edicion-fila";
import { SubmitButton } from "@/components/submit-button";
import { CARPETAS_EDICION, campoDrive, campoRuta } from "@/lib/edicion/carpetas";
import { contar, type EstadoVideo } from "@/lib/edicion/dominio";
import { workerConectado } from "@/lib/edicion/presencia";
import { editarTodos, guardarConfigEdicion } from "./actions";

export const dynamic = "force-dynamic";

const SECCIONES: { titulo: string; ayuda?: string; estados: EstadoVideo[]; abiertas?: boolean }[] = [
  { titulo: "Para revisar", ayuda: "Editados por Claude, todavía sin confirmar. Mirá cada uno y aprobalo o mandalo a rehacer.", estados: ["paraRevisar"], abiertas: true },
  { titulo: "Sin editar", ayuda: "Tocá “Editar todos”, o abrí uno para escribirle instrucciones antes de editarlo.", estados: ["pendienteIndicaciones"], abiertas: true },
  { titulo: "Con problemas", estados: ["error"], abiertas: true },
  { titulo: "En cola y editándose", estados: ["enCola", "editando", "rehacer"] },
  { titulo: "Aprobados y listos", estados: ["aprobado", "listo"] },
];

export default async function EdicionPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const cuentaIdPermitida = await obtenerCuentaIdPermitida();

  const cuentas = await prisma.cuenta.findMany({
    where: cuentaIdPermitida ? { id: cuentaIdPermitida } : undefined,
    orderBy: { nombre: "asc" },
    include: { configEdicion: true },
  });

  const pedida = typeof params.cuentaId === "string" ? params.cuentaId : null;
  const cuenta = cuentas.find((c) => c.id === pedida) ?? cuentas.find((c) => c.configEdicion) ?? cuentas[0];

  const videos = cuenta
    ? await prisma.videoEdicion.findMany({
        where: { cuentaId: cuenta.id, estado: { not: "descartado" } },
        orderBy: { creadoEn: "desc" },
      })
    : [];
  const contadores = contar(videos.map((v) => v.estado));
  const pcConectada = workerConectado();

  return (
    <AppShell active="edicion" ancho="completo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-900">Edición</h1>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- mismo patrón que el resto del panel */}
        <a href="/drive" className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Subir a Drive</a>
        {cuentas.length > 1 && (
          <nav className="flex flex-wrap gap-2" aria-label="Cuenta">
            {cuentas.map((c) => (
              // eslint-disable-next-line @next/next/no-html-link-for-pages -- mismo patrón que el resto del panel, sin next/link
              <a
                key={c.id}
                href={`/edicion?cuentaId=${c.id}`}
                className={
                  c.id === cuenta?.id
                    ? "rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white"
                    : "rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                }
              >
                {c.nombre}
              </a>
            ))}
          </nav>
        )}
      </div>

      {!cuenta ? (
        <p className="text-sm text-zinc-500">Primero conectá una Cuenta en “Cuentas”.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Contador etiqueta="Faltan editar" valor={contadores.faltan} />
            <Contador etiqueta="Editados" valor={contadores.editados} />
            <Contador etiqueta="Para revisar" valor={contadores.paraRevisar} destacado={contadores.paraRevisar > 0} />
            <Contador etiqueta="Listos para subir" valor={contadores.listos} />
          </dl>

          {!cuenta.configEdicion && (
            <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Esta Cuenta todavía no tiene la edición configurada. Completá la sección “Configuración” de abajo.
            </p>
          )}

          <p className={`flex items-center gap-2 text-xs ${pcConectada ? "text-emerald-700" : "text-amber-700"}`}>
            <span className={`h-2 w-2 shrink-0 rounded-full ${pcConectada ? "bg-emerald-500" : "bg-amber-500"}`} aria-hidden="true" />
            {pcConectada
              ? "Tu PC está conectada: lo que mandes a editar arranca en unos segundos."
              : "Tu PC no está conectada: lo que mandes a editar queda en cola hasta que se prenda."}
          </p>

          {videos.length === 0 && cuenta.configEdicion && (
            <p className="text-sm text-zinc-500">
              No hay videos. Dejá un crudo en <code>Crudos/Para editar</code> (o una carpeta: todos sus archivos se juntan en un solo video), o un video ya terminado en <code>Terminados/Para variantes</code> para que le saque versiones. Aparece acá en un minuto.
            </p>
          )}

          {SECCIONES.map((seccion) => {
            const lista = videos.filter((v) => seccion.estados.includes(v.estado));
            if (lista.length === 0) return null;
            return (
              <section key={seccion.titulo} className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-zinc-900">
                    {seccion.titulo} <span className="font-normal text-zinc-400">({lista.length})</span>
                  </h2>
                  {seccion.estados.includes("pendienteIndicaciones") && (
                    <form action={editarTodos}>
                      <input type="hidden" name="cuentaId" value={cuenta.id} />
                      <SubmitButton className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60" pendingText="Enviando…">
                        Editar todos
                      </SubmitButton>
                    </form>
                  )}
                </div>
                {seccion.ayuda && <p className="text-xs text-zinc-500">{seccion.ayuda}</p>}
                <ul className="flex flex-col gap-2">
                  {lista.map((v) => (
                    <VideoEdicionFila key={v.id} video={v} abierto={seccion.abiertas && lista.length === 1} />
                  ))}
                </ul>
              </section>
            );
          })}

          <details className="rounded-xl border border-zinc-200 bg-white" open={!cuenta.configEdicion}>
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-zinc-900">Configuración de {cuenta.nombre}</summary>
            <form action={guardarConfigEdicion} className="flex flex-col gap-3 border-t border-zinc-100 px-4 py-4">
              <input type="hidden" name="cuentaId" value={cuenta.id} />
              <p className="text-xs text-zinc-500">
                Para cada carpeta: la <b>ruta en tu PC</b> (copiala de la barra de direcciones del Explorador) y su <b>id en Google Drive</b> (lo que va después de <code>/folders/</code> en el link de la carpeta).
              </p>
              {CARPETAS_EDICION.map((c) => (
                <fieldset key={c.clave} className="flex flex-col gap-2 rounded-lg border border-zinc-100 p-3">
                  <legend className="px-1 text-xs font-semibold text-zinc-800">{c.etiqueta}</legend>
                  <p className="text-xs text-zinc-500">{c.ayuda}</p>
                  <Campo
                    nombre={campoRuta(c.clave)}
                    etiqueta="Ruta en tu PC"
                    ayuda="Ej.: G:\Mi unidad\Saume\Crudos\Para editar"
                    valor={cuenta.configEdicion?.[campoRuta(c.clave)]}
                    requerido={c.requerida}
                  />
                  <Campo
                    nombre={campoDrive(c.clave)}
                    etiqueta="Id en Google Drive"
                    ayuda={c.usaId ? "Hace falta para mostrar los videos en el visor del panel." : "Opcional: por ahora el panel no lo usa."}
                    valor={cuenta.configEdicion?.[campoDrive(c.clave)]}
                    requerido={false}
                  />
                </fieldset>
              ))}
              <Campo nombre="skill" etiqueta="Skill de edición de la marca" ayuda="Ej.: ad-saume-simple" valor={cuenta.configEdicion?.skill} />
              <div className="flex flex-col gap-1">
                <label htmlFor="recetaExtra" className="text-xs font-medium text-zinc-600">Receta extra de la marca (opcional)</label>
                <textarea id="recetaExtra" name="recetaExtra" rows={3} defaultValue={cuenta.configEdicion?.recetaExtra ?? ""} className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm" />
              </div>
              <div>
                <SubmitButton className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60" pendingText="Guardando…">
                  Guardar
                </SubmitButton>
              </div>
            </form>
          </details>
        </>
      )}
    </AppShell>
  );
}

function Contador({ etiqueta, valor, destacado = false }: { etiqueta: string; valor: number; destacado?: boolean }) {
  return (
    <div className={`rounded-xl border px-4 py-3 ${destacado ? "border-fuchsia-200 bg-fuchsia-50" : "border-zinc-200 bg-white"}`}>
      <dt className="text-xs text-zinc-500">{etiqueta}</dt>
      <dd className="text-2xl font-semibold tracking-tight text-zinc-900">{valor}</dd>
    </div>
  );
}

function Campo({ nombre, etiqueta, ayuda, valor, requerido = true }: { nombre: string; etiqueta: string; ayuda: string; valor?: string | null; requerido?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={nombre} className="text-xs font-medium text-zinc-600">{etiqueta}</label>
      <input id={nombre} name={nombre} defaultValue={valor ?? ""} required={requerido} className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm" />
      <p className="text-xs text-zinc-400">{ayuda}</p>
    </div>
  );
}
