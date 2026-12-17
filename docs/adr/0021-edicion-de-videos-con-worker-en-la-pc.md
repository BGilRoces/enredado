# Edición de videos: el panel organiza, un worker en la PC edita

Se quiere que los crudos de cada marca se editen solos (cortar silencios y errores, color suave, subtítulos palabra por palabra con el estilo de la marca) sin tener que armar cada video a mano, pero con el dueño confirmando cada export antes de usarlo.

Decisión:

- **Drive es la fuente de verdad de los archivos.** Por Cuenta: `Crudos/{Para editar, Con indicaciones, Subidos}` y `Exports/{Para revisar, Listos}`. Cada carpeta se configura por separado en el panel (ruta en la PC + id de Drive), sin asumir una carpeta madre común. Una carpeta dentro de `Para editar` es UN solo video (todos sus archivos se juntan); un archivo suelto es un video. Lo que se deja en `Con indicaciones` espera instrucciones escritas en el panel antes de editarse.
- **La edición corre en la PC del dueño** (Whisper, HyperFrames y ffmpeg necesitan potencia, y Drive de escritorio ya tiene los archivos en `G:`). El VPS no edita. Un worker (`redes-sistema/edicion`) consulta al panel, edita con `claude -p` y la skill de la marca (consume el plan de Claude, no la API), y deja el resultado en `Exports/Para revisar`.
- **El panel no toca archivos**: guarda estado (`VideoEdicion`), instrucciones y la configuración por Cuenta (`ConfigEdicion`). El worker habla con `/api/worker/*` con un token propio (`WORKER_TOKEN`, mismo patrón que el MCP, ADR-0017): manda lo que ve en `Crudos/`, recibe el trabajo pendiente y avisa cuándo empezó, terminó, falló o movió el video.
- **El dueño confirma desde el panel**: ve el export en un visor (reproductor de Drive), lo aprueba (el worker lo mueve a `Listos` y el crudo a `Subidos`) o lo manda a rehacer con una corrección. Nada se da por listo sin esa confirmación.
- **Los contadores** (faltan / editados / para revisar / listos) salen de los estados, sin escanear Drive.

Sigue valiendo ADR-0020: el panel no publica en Instagram (la API no deja elegir el audio de la biblioteca). Los videos aprobados quedan en `Listos` para programarlos a mano en la app.

Pendiente de decidir (no está construido): cupo de edición/publicación por día o semana, y variantes para reels de prueba.
