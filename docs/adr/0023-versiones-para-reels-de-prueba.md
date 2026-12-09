# Versiones de un video terminado para reels de prueba

Bautista quiere pasar un video ya terminado y recibir varias versiones para publicarlas como reels de prueba de Instagram.

Decisión:

- **Entrada**: el video terminado se deja en `Terminados/Para variantes` (Drive). El worker de la PC (`redes-sistema/edicion`) lo detecta, genera hasta 5 versiones con **ffmpeg** (sin gastar tokens de Claude) y las deja en `Exports/Para revisar`; el original pasa a `Terminados/Procesados`.
- **Qué es una versión**: una combinación de varios cambios reales (arranque recortado, encuadre más cerca, ritmo 3–7 % más ágil, color cálido o frío), no un solo filtro. Nunca se espeja ni se rota (rompería los subtítulos incrustados).
- **Honestidad sobre el efecto**: no hay documentación de Instagram sobre qué cuenta como "distinto". Estas versiones son un punto de partida razonable; el dato real sale de medir cómo rinde cada una como reel de prueba. Las diferencias de más peso (otro hook, otro texto de subtítulos, otro caption o portada) requieren decisión creativa y quedan fuera de este paso.
- **En el panel**: cada versión es una fila `VideoEdicion` de tipo `variante`, en "Para revisar": se ve en el visor, se aprueba o descarta (no se "rehace") y se convierte en una Idea con **Publicar como reel de prueba**.
- **Publicación**: `Idea.reelDePrueba` / `Publicacion.reelDePrueba`. El reel se crea con `trial_params={"graduation_strategy":"MANUAL"}` (Content Publishing API, noviembre de 2025); graduarlo se hace a mano en la app de Instagram. Los nombres exactos del parámetro y los límites (seguidores mínimos, tope de reels de prueba por API, no publicado por Meta) no se pudieron verificar contra una cuenta real.

Pendiente: cupo por día/semana, avisar qué reels de prueba superan la mediana para graduarlos, y versiones con otro hook o subtítulos.
