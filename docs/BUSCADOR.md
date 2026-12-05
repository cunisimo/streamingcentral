# Buscador (`/buscar`, `/api/search`)

> Estado vigente en [`ESTADO.md`](ESTADO.md). Este documento explica cómo funciona el buscador
> con texto, por qué y qué límites tiene. Última revisión: 05/12/2026 (mejora de relevancia y
> tolerancia a errores, pedido del dueño antes del próximo AAB).

## 1. El circuito

1. `components/SearchView.tsx`: el input acepta desde 2 caracteres. El adaptador
   (`busqueda-adaptador.ts`) y el controlador (`busqueda-controlador.ts`) esperan **250 ms** sin
   teclear, cancelan el pedido anterior (`AbortController`) y descartan cualquier respuesta de un
   pedido superado (contador de generación). No hace falta Enter.
2. `GET /api/search?q=…&providers=…` → `search()` en `lib/enrich.ts`, cacheado **1 h** por consulta
   normalizada + plataformas (`claveSearch`, hoy `v4`).
3. `paginasDeBusqueda`: 3 páginas de `/search/person` y 2 de `/search/movie` y `/search/tv`
   (es-MX). Las personas se filtran por nombre; los títulos se ordenan por relevancia y se
   enriquecen los 24 primeros (`providersOf`).
4. El cliente muestra **Títulos → Quizás buscabas… → Personas** (o Actores/Directores con esos
   chips). Los chips Películas/Series filtran títulos y sugerencias.

## 2. Diagnóstico (05/12/2026)

| Síntoma | Causa real |
|---|---|
| Las personas aparecían primero | Sólo de la vista: el JSX pintaba personas antes que títulos. Los datos ya venían separados. |
| «el padrino» mostraba primero «El Padrino de Harlem» | La partición «lo disponible primero» era GLOBAL: un título en tus plataformas que sólo empezaba con la consulta le ganaba al que se llama exactamente así. |
| «the godfather» dejaba «El Padrino» al final | La relevancia miraba sólo el título visible (es-MX); con el original no calzaba y quedaba como alias. |
| Palabras incompletas | **No había problema**: TMDB completa la última palabra («volver al fut», «harry pot», «breaking ba»). Tildes, mayúsculas y espacios de más también los resuelve TMDB. |
| Errores de tipeo sin resultados | **TMDB no tolera errores** («intersellar», «volver al futro», «la casa de papl» → 0). Ningún título faltaba en la fuente ni lo filtraba la interfaz. |
| La pantalla parpadeaba entre letras | Mientras cargaba se ocultaban los resultados anteriores. |
| Sin conexión se leía «Sin resultados» | El fallo de red no tenía estado propio. |

## 3. Qué se cambió

- **Orden de la vista:** títulos primero, después «Personas». Si sólo hay personas, se muestran
  directo (sin espacio arriba). Los chips y el modo sin texto no cambiaron.
- **Relevancia de títulos** (`lib/busqueda-orden.ts`): cuenta el título visible **y el original**;
  la disponibilidad desempata **dentro de cada nivel** (exacto > empieza con > contiene > alias), así
  que nunca le gana a un acierto claro. Un homónimo exacto marginal (popularidad < 5 % del acierto
  exacto más conocido: Matrix de 1971, Coco de 2009) baja al grupo «empieza con» y compite por
  popularidad; no se esconde.
- **«Quizás buscabas…»** (`lib/busqueda-tolerancia.ts`, puro y probado): sólo si la búsqueda trajo
  ≤ 3 títulos y la consulta tiene ≥ 7 letras sin números. Se recorta la palabra más larga (y la
  segunda) a su primera mitad para que TMDB la complete por prefijo («intersellar» → «inters»), y
  lo que vuelve se compara en local con distancia de Damerau-Levenshtein ≤ 1 contra el título
  visible, el original o su comienzo: cortado en un límite de palabra o, con ≥ 8 letras, dentro de
  la última palabra (consulta con la última palabra incompleta, ver §8). Máximo 3 sugerencias, sin
  repetir lo encontrado y descartando las mucho menos conocidas que la primera. **La consulta
  original no se cambia ni se reemplaza**: las sugerencias van en un campo aparte (`quizas`) y en su
  propia sección, debajo de los resultados exactos.
- **Respuesta:** lo anterior queda visible y atenuado mientras llega lo nuevo, con «Buscando…»
  superpuesto; «Sin resultados», «la fuente (TMDB) no responde» y «No pudimos conectarnos…
  Reintentar» son estados distintos (`components/busqueda-estado.ts`).
- **Teclado:** flecha abajo desde el input enfoca la primera tarjeta; Tab recorre y Enter abre.

## 4. Costo

- **Por consulta sin caché, caso normal:** igual que antes — 3 + 4 páginas de TMDB y hasta 24
  `providersOf` (cacheados por título).
- **Con sugerencias:** +2 a 4 búsquedas de TMDB (página 1) y ≤ 3 enriquecidos. Sólo con ≤ 3
  títulos y ≥ 7 letras. Medido: «zzqxvw» y «titanc» no disparan nada (cortas).
- **Teclear rápido:** escribir y borrar «matrix reloaded» (24 teclas) emitió **1** pedido.
- **Upstash:** la misma clave de búsqueda por consulta; las sugerencias reutilizan las claves por
  título. **Vercel:** las mismas invocaciones (una por consulta estable).
- **No se descarga el catálogo, no hay servicios pagos ni IA por consulta.**

## 5. Mediciones (05/12/2026)

Antes = Producción (`app.yump.ar`, código anterior). Después = servidor local con el código nuevo
(caché en memoria, TMDB real). Tiempos de la primera petición; no son comparables entre sí más que
como orden de magnitud (distinta red y caché).

| Consulta | Antes | Después |
|---|---|---|
| volver al fut | Volver al Futuro… (4) | igual |
| interstelar | «Interstelar», «Interstellar Wars» | igual + **Quizás: Interestelar** |
| intersellar | 0 | **Quizás: Interestelar** |
| volver al futro | 0 | **Quizás: Volver al Futuro 1, 2, 3** |
| la casa de papl / el secreto de sus ojso | 0 | **Quizás: La casa de papel… / El secreto de sus ojos** |
| stranger thnigs / piratas del carive | 0 | **Quizás: Stranger Things / Piratas del Caribe** |
| el padrino | El Padrino de Harlem primero | **El Padrino primero** |
| the godfather | The Godfather (documental) primero | **El Padrino primero** |
| matrix | Matrix, Matrix recargado… | Matrix (1999), Matrix (1993), Matrix recargado… |
| ricardo darin | 0 títulos, 2 personas | igual (sólo «Personas», sin hueco) |
| zzqxvw | Sin resultados | igual (sin llamadas extra) |

## 6. Límites conocidos (no prometer más)

- **Un error en las primeras letras de una palabra no se recupera:** «matirx», «brakeing bad»,
  «volvr al futuro», «harru potter». El recorte conserva el error y TMDB no trae nada que comparar.
  Resolverlo exigiría probar muchas variantes por consulta o un índice propio del catálogo, y las
  dos cosas están descartadas.
- Consultas de menos de 7 letras con un error («titanc», «batmna») no reciben sugerencias, a
  propósito: daban resultados arbitrarios.
- TMDB no ofrece autocompletado ni corrección ortográfica; lo que «completa» es su búsqueda por
  prefijo de la última palabra.

## 7. Android

`/api/search` es compatible: mismos campos, más `quizas` opcional, que el AAB publicado ignora.
- **Llega al AAB publicado** (servidor): el orden nuevo de títulos (acierto exacto primero,
  título original, homónimos marginales abajo).
- **Necesita el próximo AAB** (interfaz empaquetada): títulos antes que personas y la sección
  «Personas», «Quizás buscabas…», el estado sin parpadeo, el aviso de conexión con «Reintentar» y la
  flecha abajo.

## 8. Caso «interestella» (05/12/2026, noche; informado por el dueño)

**Síntoma en Producción:** «interestella» no devolvía nada; «interestellar» sí sugería Interestelar.

**Causa: el filtro, no la fuente.** TMDB da 0 resultados directos para «interestella», pero la
variante «intere» SÍ trae Interestelar (puesto 3 de la página 1). El candidato llegaba y se
descartaba en `cercania`: la consulta es la palabra a medio escribir **y** con una «l» de más, así
que contra el título entero («interestelar») y contra el original («interstellar») está a
distancia 2, y el único «comienzo del título» que se comparaba era el cortado en un espacio.
«interestellar» funcionaba porque, completa, sí queda a 1.

**Arreglo:** con ≥ 8 letras (`MIN_LARGO_PREFIJO_LIBRE`) el comienzo del título también se corta
dentro de la última palabra («interestel|a» → «interestela», a 1). Con consultas más cortas sigue
exigiendo el límite de palabra (si no, «titanc» volvía a sugerir Titanes). **Cero llamadas nuevas**:
es la misma variante de antes, con un filtro local más justo. La clave pasó a `v4` para no seguir
sirviendo durante una hora las respuestas vacías guardadas.

**Verificado** (servidor local, TMDB real, 23 consultas): «interestella» e «interestellar» → Quizás:
Interestelar; «interestelar», «interstellar» (original) e «interestel» (incompleta) → Interestelar
primero como resultado directo. El resto de la tabla de §5 no cambió: ninguna sugerencia nueva, y
«titanc», «matirx» y «zzqxvw» siguen sin sugerencias.
