import type { EstadoVideo, VideoEdicion } from "@prisma/client";
import { accionVideo, buscarExportEnDrive, crearIdeaDesdeVideo, guardarInstrucciones } from "@/app/edicion/actions";
import { SubmitButton } from "@/components/submit-button";
import { urlVisorDrive } from "@/lib/edicion/drive-export";
import { admiteInstrucciones } from "@/lib/edicion/dominio";

const ETIQUETAS: Record<EstadoVideo, string> = {
  pendienteIndicaciones: "Sin editar",
  enCola: "En cola",
  editando: "Editando…",
  paraRevisar: "Para revisar",
  aprobado: "Aprobado (moviendo)",
  listo: "Listo",
  rehacer: "A rehacer",
  error: "Error",
  descartado: "Descartado",
};

const BADGES: Record<EstadoVideo, string> = {
  pendienteIndicaciones: "bg-amber-100 text-amber-700",
  enCola: "bg-zinc-100 text-zinc-600",
  editando: "bg-sky-100 text-sky-700",
  paraRevisar: "bg-fuchsia-100 text-fuchsia-700",
  aprobado: "bg-emerald-100 text-emerald-700",
  listo: "bg-emerald-600 text-white",
  rehacer: "bg-orange-100 text-orange-700",
  error: "bg-rose-100 text-rose-700",
  descartado: "bg-zinc-100 text-zinc-400 line-through",
};

const BOTON = "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60";
const BOTON_PRIMARIO = `${BOTON} bg-zinc-900 text-white hover:bg-zinc-800`;
const BOTON_SECUNDARIO = `${BOTON} border border-zinc-200 text-zinc-700 hover:bg-zinc-50`;

/** Fila de un video en edición: se abre para ver el visor, escribir instrucciones y aprobar/rehacer. */
export function VideoEdicionFila({ video, abierto = false }: { video: VideoEdicion; abierto?: boolean }) {
  // Un video terminado o una de sus versiones no se edita: no tiene instrucciones ni corrección.
  const esEdicion = video.tipo === "edicion";
  const puedeEscribir = esEdicion && admiteInstrucciones(video.estado);
  const sinEditar = video.estado === "pendienteIndicaciones";

  return (
    <li className="rounded-xl border border-zinc-200 bg-white">
      <details open={abierto} className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGES[video.estado]}`}>
            {ETIQUETAS[video.estado]}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-900">{video.nombre}</span>
          {video.esCarpeta && (
            <span className="shrink-0 text-xs text-zinc-400">{video.archivos.length} partes</span>
          )}
          {video.tipo === "variantes" && <span className="shrink-0 text-xs text-zinc-400">sacando versiones</span>}
          {video.tipo === "variante" && <span className="shrink-0 text-xs text-zinc-400">versión</span>}
        </summary>

        <div className="flex flex-col gap-4 border-t border-zinc-100 px-4 py-4">
          {video.error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{video.error}</p>}

          {video.esCarpeta && (
            <p className="text-xs text-zinc-500">
              Se junta en un solo video: {video.archivos.map((a) => a.split("/").pop()).join(" · ")}
            </p>
          )}

          {(video.estado === "paraRevisar" || video.estado === "aprobado" || video.estado === "listo") && (
            <div className="flex flex-col gap-2">
              {video.exportDriveFileId ? (
                <iframe
                  src={urlVisorDrive(video.exportDriveFileId)}
                  title={`Export de ${video.nombre}`}
                  allow="autoplay"
                  className="aspect-[9/16] max-h-[70vh] w-full max-w-sm rounded-lg border border-zinc-200 bg-zinc-50"
                />
              ) : null}
              {video.exportDriveFileId ? (
                <form action={crearIdeaDesdeVideo}>
                  <input type="hidden" name="id" value={video.id} />
                  <SubmitButton className={BOTON_SECUNDARIO} pendingText="Creando…">
                    {video.tipo === "variante" ? "Publicar como reel de prueba" : "Publicar o programar desde el panel"}
                  </SubmitButton>
                </form>
              ) : (
                <form action={buscarExportEnDrive} className="flex items-center gap-3">
                  <input type="hidden" name="id" value={video.id} />
                  <SubmitButton className={BOTON_SECUNDARIO} pendingText="Buscando…">
                    Ver el video
                  </SubmitButton>
                  <span className="text-xs text-zinc-400">{video.exportNombre}</span>
                </form>
              )}
            </div>
          )}

          {puedeEscribir && (
            // Sin editar: el botón principal manda a editar con lo que esté escrito, sin guardar antes.
            <form action={sinEditar ? accionVideo : guardarInstrucciones} className="flex flex-col gap-2">
              <input type="hidden" name="id" value={video.id} />
              {sinEditar && <input type="hidden" name="accion" value="mandarAEditar" />}
              <label className="text-xs font-medium text-zinc-600" htmlFor={`instr-${video.id}`}>
                Instrucciones para este video
              </label>
              <textarea
                id={`instr-${video.id}`}
                name="instrucciones"
                defaultValue={video.instrucciones ?? ""}
                rows={3}
                placeholder="Vacío = receta de siempre (cortar silencios y errores, color suave, subtítulos de la marca)."
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              />
              <div className="flex flex-wrap gap-2">
                {sinEditar && (
                  <SubmitButton className={BOTON_PRIMARIO} pendingText="Enviando…">
                    Editar
                  </SubmitButton>
                )}
                <SubmitButton formAction={sinEditar ? guardarInstrucciones : undefined} className={BOTON_SECUNDARIO} pendingText="Guardando…">
                  Guardar instrucciones
                </SubmitButton>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-start gap-2">
            {video.estado === "paraRevisar" && <AccionForm id={video.id} accion="aprobar" etiqueta="Aprobar: listo para subir" primario />}
            {video.estado === "error" && <AccionForm id={video.id} accion="reintentar" etiqueta="Reintentar" primario />}
            {["pendienteIndicaciones", "enCola", "paraRevisar", "rehacer", "error"].includes(video.estado) && (
              <AccionForm id={video.id} accion="descartar" etiqueta="Descartar" />
            )}
          </div>

          {video.estado === "paraRevisar" && esEdicion && (
            <form action={accionVideo} className="flex flex-col gap-2 border-t border-zinc-100 pt-4">
              <input type="hidden" name="id" value={video.id} />
              <input type="hidden" name="accion" value="rehacer" />
              <label className="text-xs font-medium text-zinc-600" htmlFor={`corr-${video.id}`}>
                ¿Qué hay que corregir?
              </label>
              <textarea
                id={`corr-${video.id}`}
                name="correccion"
                rows={2}
                placeholder="Ej.: en el segundo 12 dice “cubre” y es “cubrenudillos”."
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              />
              <div>
                <SubmitButton className={BOTON_SECUNDARIO} pendingText="Enviando…">
                  Rehacer con esta corrección
                </SubmitButton>
              </div>
            </form>
          )}
        </div>
      </details>
    </li>
  );
}

function AccionForm({ id, accion, etiqueta, primario = false }: { id: string; accion: string; etiqueta: string; primario?: boolean }) {
  return (
    <form action={accionVideo}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="accion" value={accion} />
      <SubmitButton className={primario ? BOTON_PRIMARIO : BOTON_SECUNDARIO} pendingText="…">
        {etiqueta}
      </SubmitButton>
    </form>
  );
}
