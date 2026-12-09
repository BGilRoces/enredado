# Subir archivos a Drive desde el panel

Bautista quiere subir archivos a la carpeta de Drive que elija sin salir del panel.

Decisión:

- **Permiso**: el OAuth de Drive pasa de `drive.readonly` a `drive` (lectura y escritura). Quien ya había conectado Drive tiene que **reconectarlo** en Configuración (el token viejo es de solo lectura; el panel avisa con ese mensaje). Se eligió `drive` y no `drive.file` porque `drive.file` solo ve lo que creó la propia app y no dejaría navegar ni subir a carpetas que ya existen.
- **Subida**: el servidor abre una sesión de subida reanudable de Google (`POST /api/drive/subida`) y devuelve su URL; el navegador sube el archivo **directo a Google**, con barra de progreso. El archivo no pasa por el VPS y el token nunca llega al navegador. La sesión se abre mandando el `Origin` de la página, que es lo que habilita CORS.
- **Navegación**: `/drive` lista carpetas de Mi unidad y unidades compartidas, crea carpetas y puede armar de una vez la estructura del sistema (Crudos, Terminados, Exports) dentro de la carpeta de una marca.
- **Acceso**: solo el dueño (no Colaboradores), igual que la conexión de Drive.

Sin verificar contra Google real: el flujo de subida directa desde el navegador (CORS de la sesión reanudable) y el alcance del permiso. Probarlo tras reconectar Drive.
