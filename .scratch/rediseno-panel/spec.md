# Rediseño del panel: de "publicador" a centro de operaciones

Status: needs-triage

## Objetivo

Abrir el panel en la computadora y saber en segundos qué hay que hacer hoy: a quién contestar, a quién recontactar, qué tarea vence, cuántas Ideas faltan grabar, editar o programar, y qué contenido está funcionando.

## Alcance y usuarios

- Leads y Análisis funcionan **solo con Saume**. Las otras Cuentas ven el mismo diseño, con un aviso de que falta conectarlas. Se activan conectándolas, sin rehacer pantallas.
- Se sigue entrando con los dos usuarios de hoy: admin general (ve todo) y Saume (solo Saume, por `app_metadata.cuentaId`). Las secciones nuevas respetan esa restricción.
- Como los usuarios son compartidos, el responsable de una Tarea se elige de una lista de nombres (Ignacio, Matías, Bautista) y el panel no sabe qué persona contestó un DM.

## Problemas de hoy

- Las pantallas están pensadas para celu: contenido centrado y angosto (`max-w-2xl` en `components/app-shell.tsx`, `max-w-6xl` en las anchas), así que en monitor sobra casi todo.
- Inicio muestra alertas, "falta programar" y "actividad reciente" (lo que publicó el panel, que desde ADR-0020 casi no publica). No dice qué hacer.
- No hay datos de rendimiento, comentarios, DMs ni ventas.

## Navegación nueva

1. **Inicio**
2. **Tareas**
3. **Leads**
4. **Ideas** (se mantiene)
5. **Edición** (se mantiene)
6. **Calendario** (se mantiene)
7. **Análisis**
8. **Cuentas** (último)

Configuración queda abajo, como hoy. Historial se elimina.

Diseño: primero para computadora (ancho completo, columnas, tablas densas), usable en celu. Un selector de Cuenta global que filtra todas las secciones.

## Inicio

Cuatro bloques, cada número clickeable a su lista:

| Bloque | Muestra |
|---|---|
| Leads | sin responder · respondidos sin compra · a recontactar hoy |
| Tareas | vencidas · de hoy y la semana, la más urgente arriba |
| Contenido | falta grabar (`idea`, `guionada`) · falta editar (`grabada`) · falta programar (`editada`, `enDrive` sin `programadaEnIgEl`) · para revisar (Edición) |
| Semana | titulares del último informe |

Más las alertas actuales (Cuenta a reconectar, publicación fallida). Los pendientes automáticos se calculan de los datos; no se copian como tareas.

## Tareas

Tarea con título, descripción, Cuenta (opcional), responsable, deadline, prioridad y subtareas (un solo nivel). Vista lista ordenada por urgencia y vista tablero (por hacer / haciendo / hecho). Se pueden crear desde Claude por MCP.

## Leads

Un **Lead** es una persona que le escribió a una Cuenta por DM (directo, respuesta a historia, anuncio o por el bot de comentarios).

Se guarda: Cuenta, usuario de Instagram, nombre, mensaje inicial, origen, producto consultado, fechas del último mensaje de cada lado, cantidad de recontactos, estado y venta asociada.

Estados: sin responder → respondido → compró / perdido. "A recontactar" sale de una regla (respondido, sin compra, sin actividad hace N días).

### Bandeja: responder desde el panel

Cada Lead tiene su conversación y un campo para contestar. Se muestra cuánto queda de ventana:

| Desde el último mensaje de la persona | En el panel |
|---|---|
| hasta 24 h | se responde directo |
| de 24 h a 7 días | se responde si Meta aprueba "Human Agent" (App Review y verificación del negocio); si no, botón "Abrir en Instagram" |
| más de 7 días | botón "Abrir en Instagram" |

Los recontactos suelen caer fuera de las 24 h, así que muchos van a salir desde la app. Lo que se manda desde ahí debería llegar al panel como eco y contarse solo (confirmar en la prueba).

### Cruce con ventas

Fuentes: órdenes de Tiendanube y `VentaManual` de `saume-sistema`. Cuatro capas, de más a menos confiable:

1. **Link o cupón por Lead**: el link que se manda en el DM lleva un código; `saume-next` lo guarda en la orden. Cruce exacto.
2. **Instagram en el checkout**: campo opcional en `saume-next`.
3. **Sugerencias**: nombre parecido (con apodos: Mati = Matías), producto consultado y cercanía de fechas. Se confirma con un click; nunca se marca solo.
4. **A mano**: desde el Lead, "compró".

Cuentas sin tienda (Tropero, Agroideas, Bauza.Dev): solo capa 4.

## Análisis

### Informe del domingo (por Cuenta)

- Qué subió y qué bajó contra las semanas anteriores: alcance, seguidores, interacciones.
- Dónde se cae la gente, hasta donde los datos lo permiten (ver abajo).
- Ranking de contenido por retención (tiempo promedio visto / duración), guardados y compartidos por alcance, seguidores y consultas generadas, no solo vistas.
- Patrones por formato, producto, gancho, duración, día y hora.
- Cada conclusión cita los videos que la sostienen. Con pocos datos, lo dice.
- Termina en 3 acciones concretas, convertibles en Tarea o Idea.

### En qué momento se va la gente

Todo automático, sin cargas a mano.

- **Orgánico:** no hay curva por API (y ADR-0001 descarta scrapear). Se usa tiempo promedio visto sobre duración y, el `reels_skip_rate` de los primeros 3 segundos (documentado, a confirmar en la prueba). Sirve para comparar videos y ganchos, no para señalar el segundo exacto.
- **Videos usados en anuncios:** la Marketing API da cuántos llegan al 25, 50, 75, 95 y 100% (confirmado). Existe además una curva por segundo (`video_play_curve_actions`), a verificar en la fase 0. Claude la cruza con la transcripción (Whisper, en el worker de la PC) para decir qué se dice donde cae. Es público pago, que puede comportarse distinto del orgánico: el informe lo aclara.

### Preguntas y objeciones

Comentarios y primeros DMs clasificados por tema: preguntas más repetidas, objeciones más repetidas, evolución por semana y ejemplos textuales. De ahí salen Ideas nuevas y respuestas para el bot.

## Arquitectura

- El panel junta y guarda datos con trabajos livianos (mismo patrón que ADR-0004). Sin servicios nuevos en el VPS.
- El análisis y la clasificación los hace Claude a través del MCP del panel (ADR-0017), con una tarea programada el domingo. No suma costo de API ni depende de la PC prendida. Alternativa: el worker de la PC (ADR-0021).
- Las ventas se leen de `saume-sistema` por una API o vista de solo lectura, sin copiar la lógica.
- El bot de comentarios (`redes-sistema/bot`) sigue aparte al principio y le avisa al panel cuando abre un DM.

## Límites de Instagram

A confirmar en la prueba de la fase 0; parte viene de guías de terceros.

- **Sin curva de retención** segundo a segundo en el contenido orgánico. Hay tiempo promedio, total visto y `reels_skip_rate` (porcentaje que saltea en los primeros 3 s, estimado y en desarrollo).
- **Historial**: las métricas por publicación se guardan hasta 2 años (documentación de Meta), así que se pueden traer para atrás. Lo que no vuelve: de cada conversación solo se leen los últimos 20 mensajes, las solicitudes inactivas hace más de 30 días no aparecen, las métricas de historias duran 24 h y los horarios de seguidores conectados cubren 30 días. Los carruseles no tienen métricas por foto.
- Permisos nuevos: `instagram_business_manage_insights`, `..._manage_comments`, `..._manage_messages`. Hay que reconectar las Cuentas.
- El bot terminó usando otro login (Unified, `graph.facebook.com`) que el panel (Instagram Login). Hay que definir cuál sirve para esto.
- Cada app de Meta tiene una sola URL de webhooks por producto: si el panel y el bot comparten app, hay que unificar o reenviar.

## Fases

| Fase | Contenido | Depende de |
|---|---|---|
| 0 | Prueba con `saume.ok`: permisos, métricas, comentarios, DMs, curva de anuncios | — |
| 1 | Guardar métricas diarias, comentarios y DMs (sin pantallas) | 0 |
| 2 | Rediseño, navegación, Inicio, Tareas; sacar Historial | — |
| 3 | Leads, bandeja para responder y cruce con ventas | 1 |
| 4 | Informe del domingo, preguntas y objeciones | 1 y unas semanas de datos |

Las fases 0-1 conviene hacerlas ya, aunque el rediseño espere: los DMs y las historias que no se guardan se pierden. La 2 puede ir en paralelo.

## Preguntas abiertas

1. ¿Cuántos días sin respuesta disparan un recontacto, y cuántos recontactos antes de "perdido"?
2. ¿Vale la pena pedir "Human Agent" a Meta? (decidir después de la prueba)

## Fuentes

- https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api
- https://coldabry.com/blog/instagram-messaging-api/
- https://postdom.com/platforms/instagram-reels/metrics-api-availability
- https://developers.facebook.com/docs/instagram-platform/overview/
- https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights/
- https://developers.facebook.com/docs/instagram-platform/api-reference/instagram-user/insights
