"use client";

import { useState, useTransition } from "react";
import { TipoPublicacion } from "@prisma/client";
import { crearIdea } from "@/app/ideas/actions";
import { mensajeDeError } from "@/lib/mensaje-de-error";
import { desdeHoraLocal } from "@/lib/zona-horaria";
import { SelectorCuentaProducto } from "./selector-cuenta-producto";

export interface CuentaParaNuevaIdea {
  id: string;
  nombre: string;
  productos: { id: string; nombre: string }[];
}

const TIPOS: { value: TipoPublicacion; label: string }[] = [
  { value: TipoPublicacion.post, label: "Post" },
  { value: TipoPublicacion.historia, label: "Historia" },
  { value: TipoPublicacion.reel, label: "Reel" },
];

const INPUT_CLASS =
  "rounded-lg border border-zinc-300 p-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

/**
 * Modal para crear una Idea ya calendarizada en un día (clave "YYYY-MM-DD").
 * Pide lo mínimo (cuenta, tipo, título, hora); el resto se completa después
 * abriendo la idea.
 */
export function NuevaIdeaEnDia({
  clave,
  fechaTexto,
  cuentas,
  alCerrar,
  alCrear,
}: {
  clave: string;
  fechaTexto: string;
  cuentas: CuentaParaNuevaIdea[];
  alCerrar: () => void;
  alCrear: () => void;
}) {
  const [tipo, setTipo] = useState<TipoPublicacion>(TipoPublicacion.post);
  const [error, setError] = useState<string | null>(null);
  const [guardando, startTransition] = useTransition();

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    setError(null);
    startTransition(async () => {
      try {
        await crearIdea({
          cuentaId: String(datos.get("cuentaId") ?? ""),
          productoId: String(datos.get("productoId") ?? "") || null,
          colaboradoraIds: datos.getAll("colaboradoraIds").map(String),
          titulo: String(datos.get("titulo") ?? ""),
          tipo,
          descripcion: String(datos.get("descripcion") ?? ""),
          programadaPara: desdeHoraLocal(`${clave}T${String(datos.get("hora") ?? "12:00")}`),
          reelDePrueba: tipo === TipoPublicacion.reel && datos.get("reelDePrueba") === "on",
        });
        alCrear();
      } catch (err) {
        setError(mensajeDeError(err));
      }
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-[8vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !guardando) alCerrar();
      }}
    >
      <form
        onSubmit={enviar}
        className="flex w-full max-w-md flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-lg"
      >
        <p className="text-sm font-medium text-zinc-900">Nueva idea para el {fechaTexto}</p>
        {cuentas.length === 0 ? (
          <p className="text-sm text-zinc-500">No hay Cuentas conectadas.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <SelectorCuentaProducto cuentas={cuentas} />
            </div>
            <div className="flex gap-2">
              <select
                name="tipo"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoPublicacion)}
                className={`${INPUT_CLASS} flex-1`}
              >
                {TIPOS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <input type="time" name="hora" defaultValue="12:00" required className={INPUT_CLASS} aria-label="Hora" />
            </div>
            <input name="titulo" required autoFocus placeholder="Título" className={INPUT_CLASS} />
            <textarea name="descripcion" placeholder="Mini-descripción (opcional)" rows={2} className={INPUT_CLASS} />
            {tipo === TipoPublicacion.reel && (
              <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input type="checkbox" name="reelDePrueba" />
                Reel de prueba
              </label>
            )}
          </>
        )}
        {error && <p className="text-xs text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={alCerrar}
            disabled={guardando}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          {cuentas.length > 0 && (
            <button
              type="submit"
              disabled={guardando}
              className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
            >
              {guardando ? "Guardando…" : "Crear idea"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
