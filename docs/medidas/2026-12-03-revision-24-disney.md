# 2026-12-03 — Revisión mensual del issue #24 (Disney+ AR) y bajas del pool

**Contexto.** Primera revisión mensual de supresiones (la de octubre no se hizo).
Reutiliza el refresco de disponibilidad de la ruleta del 02/12 (2901 títulos del
pool, más reserva y chip): no hubo llamadas nuevas a TMDB.

## Método

1. Planilla de candidatos sin red: `node scripts/ruleta/revision-plataformas.mjs
   --foto data/produccion-foto-2026-12-02.json --salida
   data/revision-plataformas-2026-12.md`. La foto del 02/12 es, a propósito, la
   situación de Producción ANTERIOR al refresco.
2. Medición en JustWatch AR (sólo medición, nunca fuente del producto): GraphQL
   público de su web, match por `externalIds.tmdbId`, oferta `FLATRATE`, mismo
   criterio que el 2026-09-20. 413 títulos (planilla + 166 bajas del pool), 427
   consultas el 03/12 ~01:40Z, 0 errores, 0 respuestas 429, 394 con match.
3. Verificación manual del dueño DENTRO de las plataformas (03/12).

## Resultado de la planilla

| Bloque | Total | JustWatch presente | ausente | sin match |
|---|---|---|---|---|
| Supresiones activas (antes de esta revisión) | 20 | 0 | 19 | 1 (*In Time*) |
| Sumaron Disney+ desde la foto | 45 | 37 | **8** | 0 |
| Muestra fija en Disney+ | 100 | 96 | 0 | 4 |
| Controles Netflix / Max / Prime Video | 30 + 30 + 30 | 90 | 0 | 0 |

**Las 8 discrepancias, verificadas por el dueño el 03/12 dentro de Disney+
Argentina: ninguna está.** Se cargaron como supresiones activas (evidencia
"verificación manual del dueño dentro de Disney+ Argentina", próxima revisión
2027-01-03):

| id | título | TMDB hoy (AR) | JustWatch AR |
|---|---|---|---|
| 329 | Jurassic Park | Prime Video, Disney+, MovistarTV, Max | Prime Video, MovistarTV, Max |
| 330 | El mundo perdido: Jurassic Park | ídem | ídem |
| 331 | Jurassic Park III | ídem | ídem |
| 135397 | Jurassic World | ídem | ídem |
| 8839 | Casper | Disney+, MovistarTV | MovistarTV |
| 328111 | Mascotas | Prime Video, Disney+, MovistarTV, Claro video, Max | Prime Video, MovistarTV, Max |
| 412117 | Mascotas 2 | Prime Video, Disney+, Universal+ (Amazon) | Prime Video, Universal+ (Amazon) |
| 419430 | Déjame salir | Prime Video, Disney+, MovistarTV | Prime Video, MovistarTV |

Todas conservan otra plataforma de Yump: lo que cambia es que dejan de mostrar
Disney+. Son, otra vez, licenciados de Universal en Disney+ LatAm. Ninguna de las
20 anteriores se retiró (no hubo verificación positiva).

## Bajas del pool (166)

166 títulos del pool perdieron toda plataforma de Yump en el refresco. Cruce:
142 corroboradas por TMDB + JustWatch (*Fargo* y *El show de Truman* también por
la revisión del dueño en JustWatch del 02/12), 0 rescatadas por evidencia
(excepciones positivas vacías, ninguna supresión, el único Top manual —*La caza*,
Max, capturas 09 y 19/10— vencido), 24 a verificar. Verificación del dueño del
03/12: *Gran Torino*, *Gothika*, *Cartas desde Iwo Jima*, *Sin reservas* y
*La caza* no están en ninguna de las plataformas revisadas; *Shooter*, *Austin
Powers en Miembro de Oro* y *Cuando menos te lo esperas* no están en Netflix
(Universal+ / Prime Video no pudieron comprobarse); *La última casa a la
izquierda*, *Foxy Brown* y *Coffy* no pudieron comprobarse. **Decisión del
dueño:** se aceptan las 166; no se crean excepciones positivas; lo no comprobado
sigue el dato actualizado de TMDB. Redis no se leyó (sin credenciales locales;
el dueño decidió no buscarlas).

## Cambio en la ruleta

Con 28 supresiones de Disney+, el margen de una sola consulta (tanda de 20 + un
lugar por supresión) superaba el tope silencioso de 40 de `get_roulette_picks`.
`armarTanda` (lib/roulette-tanda.ts) repite UNA vez, excluyendo lo ya visto,
sólo cuando la primera consulta trajo el máximo y no alcanzó: el orden de la RPC
es `md5(semilla || id)`, así que la segunda vuelta continúa exactamente la misma
secuencia. Yumpeá no cambia: filtra por `card.platforms`, ya resuelto con las
supresiones.

## Salidas

Ignoradas por git, con SHA-256 en `backups-yump/auditoria-bajas-2026-12-02/`:
`data/revision-plataformas-2026-12.*`, `data/revision-plataformas-2026-12-justwatch.*`,
`data/bajas-yump-cruce-2026-12-02.*`, `data/lista-manual-2026-12-02.md`,
`data/justwatch-medicion-2026-12-02.jsonl`.

## Qué no se midió

Series de Disney+; el resto del catálogo de Disney+ AR más allá de la muestra y
de lo que entró desde la foto; el sentido inverso (títulos que Disney+ tiene y
TMDB no).
