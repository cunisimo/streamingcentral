# Piso de descubrimientos en los rieles de género — medición (05/12/2026)

Rama `feat/rieles-descubrimientos` (desde `origin/main` = `adbbdbb`). Código:
`lib/descubrimientos.ts` (puro, con tests) + cableado en `lib/home.ts`.
Datos: `2026-12-05-rieles-descubrimientos.json`. Instrumento:
`scripts/medir-descubrimientos.mjs`.

## Resumen

- **79 de 84 riel-día llegan al piso de 6.** Los otros 5 (tabla abajo) no
  tienen suficientes candidatos válidos en su pool: se completan con selección
  normal, sin huecos.
- **"Descubrimiento" significa MENOS POPULAR (pocos votos para su pool), no
  mejor valorado.** La definición no mira la nota (`vote_average`) en ningún
  paso: un descubrimiento puede tener nota alta, media o baja.
- Los topes (2000 / 700), las reglas de superhéroes y el Terror dentro de
  Acción quedan como están hasta nueva decisión del dueño.

## Cómo se midió

- 7 fechas fijas (`YUMP_FECHA` 2026-11-28 → 2026-12-04), plataformas n,d,m, los
  seis rieles forzados a Películas y después a Series: 84 riel-día.
- Las dos variantes **alternadas en la misma ventana** por fecha y tipo:
  `antes` = `RIELES_DESCUBRIMIENTOS=0`, `despues` = piso.
- Caché en memoria (sin credenciales de Redis; el script aborta si las hay).
  Nada escrito en Supabase ni Redis. TMDB: 1142 `discover`, 2259
  `watch/providers`, 74 otras, **0 respuestas distintas de 200**, ningún Home
  degradado.
- Clasificación con la función de producción (`idsDescubrimiento`) sobre el
  pool del riel, recuperado de la caché: **0 llamadas** para recuperarlo.

## Controles

| Control | Resultado |
|---|---|
| Interruptor apagado vs. código anterior (foto previa, mismas fechas) | **84/84 rieles idénticos** |
| Rieles con ≥ 6 descubrimientos antes: ¿cambiaron? | **0 de 50** |
| Rieles que no son de género (hero, últimos, votos, miniseries, audiencia) | **0 cambios** |
| Rieles incompletos (< 20) | **0**, antes y después |
| `discover` extra por el piso | **0** (las 2 por corrida son «Últimos lanzamientos» p1-p2, que se repiden igual repitiendo la MISMA variante: control aparte) |

Una primera versión liberaba del dedup el normal reemplazado y eso cambiaba
rieles de abajo: «La sustancia» salía de Sci-fi y desplazaba a «Tarot» en
Terror (que ya tenía 9), «Agente Kim reactivado» pasaba de Drama a
Miniseries e «Interstellar» (42 147 votos) caía en Drama. Ahora el reemplazado
sigue reservado ese día y sólo se libera su cuenta de saga (test incluido).

## Resultado por riel (media diaria de descubrimientos sobre 20)

| Riel | Antes → después (mín.) | Riel-día < 6 | Agregados (7 d) | Enriquecidos extra / día |
|---|---|---|---|---|
| Acción · películas | 2,7 → 4,0 (0 → 1) | 6 → 3 | 9 | 1,9 |
| Sci-fi · películas | 4,1 → 6,3 (1 → 6) | 4 → 0 | 15 | 3,1 |
| Terror · películas | 7,7 → 7,7 | 0 → 0 | 0 | 0 |
| Drama · películas | 4,6 → 6,3 (0 → 6) | 4 → 0 | 12 | 2,7 |
| Comedia · películas | 4,7 → 6,4 (1 → 6) | 4 → 0 | 12 | 2,6 |
| Documental · películas | 5,1 → 6,1 (3 → 6) | 3 → 0 | 7 | 1,7 |
| Acción · series | 7,3 → 7,7 (4 → 6) | 2 → 0 | 3 | 0,7 |
| Sci-fi · series | 8,4 → 8,4 | 0 → 0 | 0 | 0 |
| Terror · series | 7,0 → 7,3 (4 → 6) | 1 → 0 | 2 | 0,4 |
| Drama · series | 2,1 → 4,3 (0 → 0) | 7 → 2 | 15 | 3,4 |
| Comedia · series | 6,4 → 7,1 (4 → 6) | 3 → 0 | 5 | 1,1 |
| Documental · series | 8,3 → 8,3 | 0 → 0 | 0 | 0 |
| **Total** | **5,7 → 6,7** | **34 → 5 de 84** | 80 | — |

**Supervivencia al filtro de plataformas** (contadores nuevos, variante
`despues`): normales 1650/1657 (99,6%), descubrimientos 776/777 (99,9%). Los
pools ya salen de discover por plataforma, así que casi nada se cae.

**Costo real:** +8,9 enriquecidos por Home en promedio (0 a 20; los rieles de
género pasan de ~165 a ~174), o sea +8,9 llamadas a `watch/providers` en un
Home frío sobre ~650 (≈ +1,4%). Ninguna página nueva de `discover`.

## Los 5 riel-día que no llegan a 6

No falta presupuesto: el pool no tiene más candidatos que cumplan la
definición (el resto se completa con normales, sin huecos).

| Fecha | Riel | Eje | Antes → después | Descubrimientos en el pool |
|---|---|---|---|---|
| 28/11 | Acción · películas | `pop` | 1 → 2 | 2 de 169 |
| 01/12 | Acción · películas | `taquilla` | 0 → 1 | 1 de 155 |
| 04/12 | Acción · películas | `taquilla` | 0 → 1 | 1 de 155 |
| 01/12 | Drama · series | `taquilla` (`vote_count.desc`) | 0 → 0 | 0 de 166 |
| 04/12 | Drama · series | `taquilla` | 0 → 0 | 0 de 166 |

En `taquilla` el 40% con menos votos de Acción sigue por encima de 2000 votos y
el de Drama · series, por encima de 700 (el eje ordena por cantidad de votos).
Bajar el cuantil no ayuda; subir el tope sí, pero volvería a contar
taquillazos como descubrimientos. Es una decisión, no un bug.

## Acción y Drama, para revisión manual

- **Acción · películas** sube de 2,7 a 4,0. Ejemplos de reemplazos: 03/12
  entran *Kenshin: El final*, *Bailarina*, *El infierno* y salen *Watchmen*,
  *Vengadores: La era de Ultrón*, *El retorno del rey*; 29/11 entran *Agente
  cinturón negro*, *Pandora* y salen *Superman*, *La caza del Octubre Rojo*.
- **Drama · películas** 28/11 (`pop`): de 0 a 6. Entran *Wicked Parte II*,
  *Sentido y sensibilidad*, *Kinds of Kindness*, *A Real Pain*, *Karate Kid:
  Legends*, *Estragos*; salen *Titanic*, *El renacido*, *Batman Begins*,
  *Diamantes en bruto*, *Crazy, Stupid, Love.*, *La guerra del planeta de los
  simios*.
- **Drama · series** 02/12 (`nuevo`): de 0 a 6, pero con títulos de 10-29 votos
  (*Sueños de libertad*, *Lady X*, *Hasta que destruya la familia de mi
  esposo*…) que reemplazan estrenos de 2026 de 18-41 votos. En el eje `nuevo`
  el descubrimiento es "salió hace algo más de un año y casi nadie lo votó":
  cumple la definición, pero conviene mirarlo a ojo.

### Muestra preservada para revisar en Preview: Drama · series, eje `nuevo`

Los títulos que entra el piso en Drama · series los días de eje `nuevo` tienen
**10 a 29 votos**. Cumplen la definición (salieron hace algo más de un año y
casi nadie los votó), pero hay que mirarlos a ojo antes de integrar. Posición
en el riel, clave TMDB y votos al momento de medir (n,d,m, todos los rieles en
Series):

**`YUMP_FECHA=2026-12-02`** — de 0 a 6 descubrimientos.

| # | Entra | Clave | Votos | Sale | Clave | Votos |
|---|---|---|---|---|---|---|
| 15 | Sueños de libertad | tv:239526 | 17 | Paolo | tv:288385 | 18 |
| 16 | Hija del fuego: La venganza de la bastarda | tv:304790 | 13 | Colisión | tv:331033 | 20 |
| 17 | Lady X | tv:255548 | 23 | Un mundo diferente | tv:305357 | 27 |
| 18 | Hasta Que Destruya la Familia de Mi Esposo | tv:256380 | 10 | Gordon | tv:340280 | 20 |
| 19 | Enloqueciendo contigo | tv:256216 | 29 | La estación de las chicas perdidas | tv:237052 | 41 |
| 20 | El mejor infarto de mi vida | tv:280409 | 20 | El mapa de los anhelos | tv:288671 | 30 |

**`YUMP_FECHA=2026-11-30`** — de 3 a 6.

| # | Entra | Clave | Votos | Sale | Clave | Votos |
|---|---|---|---|---|---|---|
| 18 | Así es Florida, tío | tv:273801 | 24 | Dune: La profecía | tv:90228 | 700 |
| 19 | La Marquesa de Merteuil | tv:255719 | 24 | Daredevil: Born Again | tv:202555 | 1200 |
| 20 | Sierra Madre: Prohibido Pasar | tv:252376 | 22 | Agente Kim reactivado | tv:296206 | 235 |

Qué mirar: si el póster, la sinopsis en español y la plataforma se ven bien, y
si el conjunto se siente como "algo para descubrir" o como relleno. El
catálogo de TMDB deriva solo (MANTENIMIENTO §8.c): en otra fecha de medición
estos títulos pueden no reproducirse exactamente.

### Revisión visual local (07/12/2026)

Dos `next dev` de la rama (caché en memoria, sin Redis), uno con el piso y otro
con `RIELES_DESCUBRIMIENTOS=0`, mismas fechas y n,d,m. **La muestra de arriba no
se reprodujo**: con el mismo eje, el catálogo de TMDB ya era otro (deriva,
§8.c). Lo que se comparó es encendido contra apagado en la misma ventana.

- **02/12 · Drama · series**: idéntico; el riel ya tenía 6 descubrimientos
  naturales y el piso no actúa.
- **30/11 · Drama · series** (5 + 1): sale *Gutiérrez Is mai neim* (estreno
  argentino de 2026, Disney+) y entra *Reinas del Soho* (2025, Max). **Decisión
  del dueño: comportamiento correcto.** El objetivo es variedad; reemplazar
  desde el final puede sacar un día un estreno, un popular o un título local,
  que sigue en el catálogo y en otras superficies. No se protegen estrenos ni
  locales y no se usa `vote_average` para decidir qué queda.
- **03/12 · Acción · películas** (eje `top`, 4 + 2): entran *Superman II: El
  montaje de Richard Donner* y *Sisu: Camino a la venganza*; salen *Avatar* y
  *El ultimátum de Bourne*. Superhéroes de 3 a 4 ese día: **el piso no
  controla la cantidad de superhéroes**; ese problema queda separado (decisión
  del dueño, 07/12). En el mismo Home cambian también Sci-fi (entran
  *Réplicas*, *Star Trek V*, *Invasión*; salen *Ready Player One*, *Lucy*,
  *Black Panther: Wakanda Forever*), Drama (*Laura*, *La voz de Hind* por
  *Corazones de acero*, *Mystic River*), Comedia (*Crónicas de una santa
  errante* por *Bugonia*) y Documental (*Primera Ministra* por *La vida de
  Albert Brooks*).

En todos los casos: 20 tarjetas por riel, sin duplicados, ningún payload
degradado, póster y sinopsis en español en todo lo que entra, ningún error de
consola propio. Capturas fuera del repo (scratchpad de la sesión).

## Interruptor y Home en caché: qué pasa de verdad

`RIELES_DESCUBRIMIENTOS=0` se lee en cada armado, pero **no forma parte de la
clave del Home**, igual que `EJES_RIELES`:

1. En Vercel, cambiar la variable rige recién en el **deployment siguiente**.
2. Después del redeploy, cada combinación (plataformas + toggles) que tenga un
   Home **fresco** en Redis bajo `v10` lo sigue sirviendo, con la composición
   anterior, hasta que vence (`TTL.home` = 6 h) o cambia el día (la semilla
   diaria está en la clave).
3. Vencida la fresca, la primera visita puede recibir todavía el **último
   bueno** anterior mientras el Home nuevo se compone en fondo; desde la
   siguiente ya se ve la variante nueva.

O sea: apagar o prender el piso no es instantáneo; en el peor caso, unas 6 h
más una visita por combinación. Para que fuera inmediato habría que subir
`VERSION_HOME` (arranque frío para todos) o meter el interruptor en la clave;
ninguna de las dos se hizo. Lo mismo vale al revés, cuando se despliegue esta
rama: el salto de `v9` a `v10` sí invalida todo, así que el piso se ve desde el
primer armado de cada combinación.

## Fuera de este cambio (informado, sin tocar reglas)

- **Superhéroes en Acción** (heurística por título): películas 4,3 de 20
  después (rango 3-6; antes 3-7), series 2,9 (1-4). El piso saca algunos
  porque desplaza los últimos normales, que a veces son Marvel (*Doctor
  Strange*, *Black Panther*), pero no es una regla de franquicia.
- **Terror dentro de Acción · películas** (género 27): sin cambios, 0-2 por día
  (*Train to Busan*; *Tierras perdidas*, *Home Sweet Home: Rebirth*). En series
  no se puede medir sin llamadas (Terror es una keyword).

## Lo que esta medición NO prueba

- Tiempos: no se midieron (TMDB se degrada bajo carga; los conteos sí aguantan).
- El catálogo de TMDB del día de la medición, no el de cada fecha: `YUMP_FECHA`
  clava la semilla, no el catálogo (MANTENIMIENTO §8.c).
- Otras combinaciones de plataformas: sólo n,d,m.
- Producción: nada se desplegó.
