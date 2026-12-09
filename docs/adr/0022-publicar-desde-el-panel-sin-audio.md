# Publicar desde el panel, sin audio, como opción por Idea

ADR-0020 sacó la publicación del panel porque la Graph API no permite elegir audio de la biblioteca de Instagram. Bautista quiere poder publicar y programar desde el panel igual, aunque salga sin audio: para contenido donde el audio no importa, o para ganar tiempo.

Decisión: la publicación vuelve como **opción por Idea**, sin quitar la forma manual.

- `Idea.publicarDesdePanel` (default `false`): con `true` el panel publica la Idea solo (a la hora programada, o con **Publicar ahora**), sin audio. Con `false` todo sigue como en ADR-0020: se programa a mano en la app de Instagram, con audio.
- Se reactivan el worker de Ideas (ADR-0013) y el publicador (ADR-0004) en `instrumentation.ts`. El worker de Ideas solo promueve las marcadas con `publicarDesdePanel`: ninguna Idea existente cambia de comportamiento, y nada sale por accidente.
- Una Idea del panel nunca figura como "falta programar en IG" ni como atrasada; su estado visible es "Se publica sola" (o "Falló al publicar", con el error en el detalle y reintento con **Publicar ahora**).
- Desde Edición, un video exportado se convierte en una Idea "En Drive" con la marca puesta (**Publicar o programar desde el panel**).
- Se mantiene `Idea.audio` como nota para quien programe a mano.

Requisitos que dependen de Meta y no se pueden verificar desde el código: que la Cuenta esté conectada con el permiso de publicación (ADR-0012; las Cuentas conectadas con el flujo viejo hay que reconectarlas) y los límites diarios de Meta (ticket 08).

No incluido todavía: reels de prueba (`trial_params`) al publicar.
