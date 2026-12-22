"use client";

import { useState } from "react";
import { TipoPublicacion } from "@prisma/client";

const TIPOS: { value: TipoPublicacion; label: string }[] = [
  { value: TipoPublicacion.post, label: "Post" },
  { value: TipoPublicacion.historia, label: "Historia" },
  { value: TipoPublicacion.reel, label: "Reel" },
];

const INPUT_CLASS =
  "rounded-lg border border-zinc-300 p-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

/** Select de tipo del form de nueva idea; "Reel de prueba" sólo aparece si el tipo es Reel. */
export function SelectorTipoIdea() {
  const [tipo, setTipo] = useState<TipoPublicacion>(TipoPublicacion.post);

  return (
    <>
      <select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoPublicacion)} className={INPUT_CLASS}>
        {TIPOS.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
      {tipo === TipoPublicacion.reel && (
        <label className="flex w-full items-center gap-2 text-sm text-zinc-700">
          <input type="checkbox" name="reelDePrueba" />
          Reel de prueba
        </label>
      )}
    </>
  );
}
