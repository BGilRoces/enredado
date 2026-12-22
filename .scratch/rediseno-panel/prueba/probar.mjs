// Prueba de la fase 0 (ver ../spec.md): qué deja leer Instagram de una Cuenta.
// Solo hace GET. No escribe nada en Instagram ni en la base.
//
//   node .scratch/rediseno-panel/prueba/probar.mjs
//
// Pide el token sin mostrarlo (o lo toma de IG_TOKEN). El informe queda en
// resultado.md y no incluye textos de mensajes, comentarios ni datos de personas.

import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

const BASE = process.env.IG_API_BASE || "https://graph.instagram.com/v27.0";
const DIA = 86_400;

const lineas = [];
function anotar(texto = "") {
  lineas.push(texto);
  console.log(texto);
}

async function pedirToken() {
  if (process.env.IG_TOKEN) return process.env.IG_TOKEN.trim();
  let oculto = false;
  const salida = new Writable({
    write(trozo, _codificacion, listo) {
      if (!oculto) process.stdout.write(trozo);
      listo();
    },
  });
  const rl = createInterface({ input: process.stdin, output: salida, terminal: true });
  const respuesta = new Promise((resolver) => rl.question("Pegá el token y apretá Enter (no se ve): ", resolver));
  oculto = true;
  const token = await respuesta;
  rl.close();
  process.stdout.write("\n");
  return token.trim();
}

let token = "";

// El token va en la cabecera, nunca en la URL.
async function pedir(ruta, params = {}) {
  const url = new URL(ruta.startsWith("http") ? ruta : BASE + ruta);
  url.searchParams.delete("access_token");
  for (const [clave, valor] of Object.entries(params)) url.searchParams.set(clave, String(valor));
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30_000),
    });
    const cuerpo = await res.json();
    if (res.ok) return { ok: true, cuerpo };
    const e = cuerpo.error ?? {};
    return { ok: false, motivo: `(#${e.code ?? res.status}) ${e.message ?? "sin detalle"}` };
  } catch (error) {
    return { ok: false, motivo: error.message };
  }
}

async function listar(ruta, params, maximo) {
  const datos = [];
  let res = await pedir(ruta, params);
  while (res.ok) {
    datos.push(...(res.cuerpo.data ?? []));
    const siguiente = res.cuerpo.paging?.next;
    if (!siguiente || datos.length >= maximo) return { ok: true, datos, hayMas: Boolean(siguiente) };
    res = await pedir(siguiente);
  }
  return { ok: false, motivo: res.motivo, datos };
}

const fecha = (valor) => new Date(valor).toISOString().slice(0, 10);
const masVieja = (valores) => (valores.length ? fecha(Math.min(...valores.map((v) => new Date(v)))) : "—");

function valorDe(metrica) {
  if (metrica.total_value) {
    if (metrica.total_value.value !== undefined) return metrica.total_value.value;
    const grupos = metrica.total_value.breakdowns?.[0]?.results?.length ?? 0;
    return grupos ? `${grupos} grupos` : "sin datos";
  }
  const valores = metrica.values ?? [];
  if (!valores.length) return "sin datos";
  if (valores.length > 1) return `${valores.length} puntos`;
  const unico = valores[0].value;
  return typeof unico === "object" ? `${Object.keys(unico).length} grupos` : unico;
}

// Una métrica por pedido: si una no existe, no arrastra a las demás.
async function probarMetrica(ruta, metrica, params = {}, etiqueta = metrica) {
  const res = await pedir(ruta, { metric: metrica, ...params });
  if (!res.ok) return anotar(`- ✗ ${etiqueta}: ${res.motivo}`);
  const dato = res.cuerpo.data?.[0];
  anotar(dato ? `- ✓ ${etiqueta}: ${valorDe(dato)}` : `- ○ ${etiqueta}: responde vacío`);
}

const METRICAS = {
  REELS: ["views", "reach", "ig_reels_avg_watch_time", "ig_reels_video_view_total_time", "reels_skip_rate", "saved", "shares", "likes", "comments", "reposts", "total_interactions"],
  FEED: ["views", "reach", "saved", "shares", "follows", "profile_visits", "total_interactions"],
  STORY: ["views", "reach", "replies", "shares", "follows", "profile_visits"],
};

async function probarContenido() {
  anotar("\n## Contenido");
  const res = await listar("/me/media", { fields: "id,media_product_type,media_type,timestamp,comments_count", limit: 50 }, 1000);
  if (!res.ok) anotar(`- ✗ listado: ${res.motivo}`);
  if (!res.datos.length) return res.datos;

  const porTipo = Object.groupBy(res.datos, (m) => m.media_product_type ?? "?");
  anotar(`- Publicaciones listadas: ${res.datos.length}${res.hayMas ? " (hay más)" : ""}, desde ${masVieja(res.datos.map((m) => m.timestamp))}`);
  for (const [tipo, lista] of Object.entries(porTipo)) anotar(`  - ${tipo}: ${lista.length}`);

  for (const tipo of ["REELS", "FEED"]) {
    const lista = porTipo[tipo];
    if (!lista?.length) continue;
    const muestras = [["más nuevo", lista[0]]];
    if (lista.length > 1) muestras.push(["más viejo", lista.at(-1)]);
    for (const [cual, media] of muestras) {
      anotar(`\n### ${tipo}, el ${cual} (${fecha(media.timestamp)})`);
      for (const metrica of METRICAS[tipo]) await probarMetrica(`/${media.id}/insights`, metrica);
    }
  }

  anotar("\n### Historias activas");
  const historias = await listar("/me/stories", { fields: "id,timestamp" }, 50);
  if (!historias.ok) anotar(`- ✗ listado: ${historias.motivo}`);
  else if (!historias.datos.length) anotar("- ○ No hay ninguna activa ahora (para probarlas, subí una y repetí)");
  else for (const metrica of METRICAS.STORY) await probarMetrica(`/${historias.datos[0].id}/insights`, metrica);

  return res.datos;
}

async function probarCuenta() {
  anotar("\n## Cuenta");
  const ahora = Math.floor(Date.now() / 1000);
  const ultimoMes = { period: "day", since: ahora - 29 * DIA, until: ahora };
  const total = { ...ultimoMes, metric_type: "total_value" };
  await probarMetrica("/me/insights", "reach", { ...ultimoMes, metric_type: "time_series" }, "alcance por día (30 días)");
  await probarMetrica("/me/insights", "reach", { period: "day", metric_type: "time_series", since: ahora - 395 * DIA, until: ahora - 366 * DIA }, "alcance de hace un año");
  for (const metrica of ["views", "accounts_engaged", "total_interactions", "saves", "shares", "profile_links_taps"]) {
    await probarMetrica("/me/insights", metrica, total);
  }
  await probarMetrica("/me/insights", "follows_and_unfollows", { ...total, breakdown: "follow_type" }, "seguidos y dejados de seguir");
  await probarMetrica("/me/insights", "follower_demographics", { period: "lifetime", metric_type: "total_value", timeframe: "this_month", breakdown: "city" }, "seguidores por ciudad");
  await probarMetrica("/me/insights", "online_followers", { period: "lifetime" }, "horarios de seguidores conectados");
}

async function probarComentarios(medios) {
  anotar("\n## Comentarios");
  const conComentarios = medios.filter((m) => m.comments_count > 0).sort((a, b) => b.comments_count - a.comments_count).slice(0, 5);
  if (!conComentarios.length) return anotar("- ○ Ninguna publicación listada tiene comentarios");
  for (const media of conComentarios) {
    const res = await listar(`/${media.id}/comments`, { fields: "id,text,timestamp,username,replies{id,text,timestamp,username}", limit: 50 }, 500);
    if (!res.ok) {
      anotar(`- ✗ ${res.motivo}`);
      continue;
    }
    const respuestas = res.datos.reduce((suma, c) => suma + (c.replies?.data?.length ?? 0), 0);
    const conTexto = res.datos.filter((c) => c.text).length;
    const conUsuario = res.datos.filter((c) => c.username).length;
    anotar(`- Publicación del ${fecha(media.timestamp)}: Instagram cuenta ${media.comments_count}; leídos ${res.datos.length} + ${respuestas} respuestas; con texto ${conTexto}, con usuario ${conUsuario}; el más viejo ${masVieja(res.datos.map((c) => c.timestamp))}`);
  }
}

async function probarMensajes() {
  anotar("\n## Mensajes directos");
  const res = await listar("/me/conversations", { platform: "instagram", limit: 50 }, 500);
  if (!res.ok && !res.datos.length) return anotar(`- ✗ conversaciones: ${res.motivo}`);
  anotar(`- Conversaciones listadas: ${res.datos.length}${res.hayMas ? " (hay más)" : ""}, la menos reciente del ${masVieja(res.datos.map((c) => c.updated_time))}`);
  if (!res.ok) anotar(`- ✗ el listado se cortó: ${res.motivo}`);

  const yo = await pedir("/me", { fields: "user_id,username" });
  const propio = yo.cuerpo?.username;

  for (const [i, conversacion] of res.datos.slice(0, 3).entries()) {
    const hilo = await pedir(`/${conversacion.id}`, { fields: "messages" });
    if (!hilo.ok) {
      anotar(`- ✗ conversación ${i + 1}: ${hilo.motivo}`);
      continue;
    }
    const mensajes = hilo.cuerpo.messages?.data ?? [];
    anotar(`- Conversación ${i + 1}: ${mensajes.length} mensajes en la primera página`);
    if (!mensajes.length) continue;

    const primero = await pedir(`/${mensajes[0].id}`, { fields: "id,created_time,from,to,message" });
    if (!primero.ok) {
      anotar(`  - ✗ detalle del último mensaje: ${primero.motivo}`);
      continue;
    }
    anotar(`  - ✓ detalle del último mensaje (texto: ${"message" in primero.cuerpo ? "sí" : "no"}, remitente: ${primero.cuerpo.from?.username ? "sí" : "no"})`);

    if (mensajes.length > 20) {
      const viejo = await pedir(`/${mensajes[20].id}`, { fields: "id,created_time,message" });
      anotar(viejo.ok ? "  - ✓ el mensaje 21 también se lee" : `  - ✗ mensaje 21: ${viejo.motivo}`);
    }

    // Nombre de la otra persona: es lo que serviría para cruzar con ventas.
    const personas = [primero.cuerpo.from, ...(primero.cuerpo.to?.data ?? [])];
    const otra = personas.find((p) => p?.id && p.username !== propio);
    if (!otra) continue;
    const perfil = await pedir(`/${otra.id}`, { fields: "name,username" });
    if (!perfil.ok) anotar(`  - ✗ perfil de la persona: ${perfil.motivo}`);
    else anotar(`  - ✓ perfil de la persona (nombre: ${perfil.cuerpo.name ? "sí" : "no"}, usuario: ${perfil.cuerpo.username ? "sí" : "no"})`);
  }
}

async function main() {
  token = await pedirToken();
  if (!token) throw new Error("No pegaste ningún token.");

  const yo = await pedir("/me", { fields: "user_id,username,account_type,followers_count,media_count" });
  if (!yo.ok) throw new Error(`El token no sirve: ${yo.motivo}`);
  const c = yo.cuerpo;
  anotar(`# Prueba de Instagram: @${c.username} (${fecha(Date.now())})`);
  anotar(`\nTipo ${c.account_type}, ${c.followers_count} seguidores, ${c.media_count} publicaciones.`);
  if (c.username !== "saume.ok") anotar(`\n**Ojo: el token es de @${c.username}, no de saume.ok.**`);

  const medios = await probarContenido();
  await probarCuenta();
  await probarComentarios(medios);
  await probarMensajes();

  const destino = new URL("./resultado.md", import.meta.url);
  writeFileSync(destino, lineas.join("\n") + "\n");
  console.log("\nListo. Informe en .scratch/rediseno-panel/prueba/resultado.md");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
