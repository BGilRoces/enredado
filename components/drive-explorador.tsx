"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Carpeta {
  id: string;
  nombre: string;
}
type Subida = { nombre: string; progreso: number; estado: "subiendo" | "listo" | "error"; detalle?: string };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const cuerpo = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((cuerpo as { error?: string }).error ?? `Error ${res.status}`);
  return cuerpo as T;
}

/** Sube el archivo directo a la sesión reanudable de Google, con progreso. */
function subirArchivo(urlSubida: string, archivo: File, alProgreso: (p: number) => void): Promise<void> {
  return new Promise((resolver, rechazar) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", urlSubida);
    xhr.upload.onprogress = (e) => e.lengthComputable && alProgreso(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolver() : rechazar(new Error(`Google respondió ${xhr.status}`)));
    xhr.onerror = () => rechazar(new Error("Se cortó la conexión al subir."));
    xhr.setRequestHeader("Content-Type", archivo.type || "application/octet-stream");
    xhr.send(archivo);
  });
}

export function DriveExplorador() {
  const [carpetaId, setCarpetaId] = useState("root");
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]);
  const [unidades, setUnidades] = useState<Carpeta[]>([]);
  const [camino, setCamino] = useState<Carpeta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [subidas, setSubidas] = useState<Subida[]>([]);
  const [nombreNueva, setNombreNueva] = useState("");
  const [arrastrando, setArrastrando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async (id: string) => {
    setCargando(true);
    setError(null);
    try {
      const r = await api<{ carpetas: Carpeta[]; unidades: Carpeta[]; camino: Carpeta[] }>(`/api/drive/carpetas?padre=${encodeURIComponent(id)}`);
      setCarpetas(r.carpetas);
      setUnidades(r.unidades);
      setCamino(r.camino);
      setCarpetaId(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar la carpeta.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de la raíz
    void cargar("root");
  }, [cargar]);

  async function subir(archivos: File[]) {
    if (archivos.length === 0) return;
    const destino = carpetaId;
    for (const archivo of archivos) {
      const actualizar = (cambio: Partial<Subida>) =>
        setSubidas((s) => s.map((x) => (x.nombre === archivo.name ? { ...x, ...cambio } : x)));
      setSubidas((s) => [...s.filter((x) => x.nombre !== archivo.name), { nombre: archivo.name, progreso: 0, estado: "subiendo" }]);
      try {
        const { urlSubida } = await api<{ urlSubida: string }>("/api/drive/subida", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre: archivo.name, mimeType: archivo.type, tamano: archivo.size, carpetaId: destino }),
        });
        await subirArchivo(urlSubida, archivo, (progreso) => actualizar({ progreso }));
        actualizar({ progreso: 100, estado: "listo" });
      } catch (e) {
        actualizar({ estado: "error", detalle: e instanceof Error ? e.message : "No se pudo subir." });
      }
    }
  }

  async function crear() {
    const nombre = nombreNueva.trim();
    if (!nombre) return;
    setError(null);
    try {
      await api("/api/drive/carpetas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre, padreId: carpetaId }) });
      setNombreNueva("");
      await cargar(carpetaId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo crear la carpeta.");
    }
  }

  async function armarEstructura() {
    setError(null);
    setAviso(null);
    try {
      const r = await api<{ carpetas: { etiqueta: string; id: string }[] }>("/api/drive/estructura", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raizId: carpetaId }),
      });
      setAviso(`Listas: ${r.carpetas.map((c) => c.etiqueta).join(", ")}.`);
      await cargar(carpetaId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo armar la estructura.");
    }
  }

  const enRaiz = carpetaId === "root";
  const lista = enRaiz ? [...carpetas, ...unidades.map((u) => ({ ...u, nombre: `${u.nombre} (unidad compartida)` }))] : carpetas;

  return (
    <div className="flex flex-col gap-4">
      <nav className="flex flex-wrap items-center gap-1 text-sm" aria-label="Camino">
        <button type="button" onClick={() => cargar("root")} className="rounded px-1.5 py-0.5 text-zinc-700 hover:bg-zinc-100">Mi unidad</button>
        {camino.map((c) => (
          <span key={c.id} className="flex items-center gap-1">
            <span className="text-zinc-300">/</span>
            <button type="button" onClick={() => cargar(c.id)} className="rounded px-1.5 py-0.5 text-zinc-700 hover:bg-zinc-100">{c.nombre}</button>
          </span>
        ))}
      </nav>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {aviso && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{aviso}</p>}

      <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
        {cargando && <li className="px-4 py-3 text-sm text-zinc-400">Cargando…</li>}
        {!cargando && lista.length === 0 && <li className="px-4 py-3 text-sm text-zinc-400">No hay carpetas acá.</li>}
        {!cargando &&
          lista.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => cargar(c.id)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-zinc-800 hover:bg-zinc-50">
                <span aria-hidden>📁</span>
                {c.nombre}
              </button>
            </li>
          ))}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={nombreNueva}
          onChange={(e) => setNombreNueva(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void crear()}
          placeholder="Nombre de carpeta nueva"
          className="rounded-lg border border-zinc-200 px-3 py-1.5 text-sm"
         
        />
        <button type="button" onClick={crear} className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-800 hover:bg-zinc-50">Crear carpeta acá</button>
        {!enRaiz && (
          <button type="button" onClick={armarEstructura} className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-800 hover:bg-zinc-50" title="Crea Crudos, Terminados y Exports con sus subcarpetas, si faltan">
            Armar carpetas del sistema acá
          </button>
        )}
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); void subir(Array.from(e.dataTransfer.files)); }}
        className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center ${arrastrando ? "border-zinc-900 bg-zinc-50" : "border-zinc-300"}`}
      >
        <p className="text-sm text-zinc-700">
          {enRaiz ? "Entrá a una carpeta para subir archivos ahí." : <>Arrastrá archivos acá para subirlos a <strong>{camino.at(-1)?.nombre}</strong></>}
        </p>
        <button type="button" disabled={enRaiz} onClick={() => input.current?.click()} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40">
          Elegir archivos
        </button>
        <input ref={input} type="file" multiple className="hidden" onChange={(e) => { void subir(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      </div>

      {subidas.length > 0 && (
        <ul className="flex flex-col gap-2">
          {subidas.map((s) => (
            <li key={s.nombre} className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="truncate text-zinc-800">{s.nombre}</span>
                <span className={s.estado === "error" ? "text-red-700" : s.estado === "listo" ? "text-emerald-700" : "text-zinc-500"}>
                  {s.estado === "listo" ? "Subido" : s.estado === "error" ? "Falló" : `${s.progreso}%`}
                </span>
              </div>
              {s.estado === "subiendo" && <div className="mt-1.5 h-1 rounded bg-zinc-100"><div className="h-1 rounded bg-zinc-900" style={{ width: `${s.progreso}%` }} /></div>}
              {s.detalle && <p className="mt-1 text-xs text-red-700">{s.detalle}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
