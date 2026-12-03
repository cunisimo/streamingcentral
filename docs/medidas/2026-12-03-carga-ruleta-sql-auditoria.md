# 2026-12-03 — Auditoría de la carga consolidada de la ruleta (sello `2026-12-03-163119`)

**Estado: APLICADA por el dueño el 03/12/2026 y VERIFICADA.** El dueño corrió
a mano las 14 partes, y todas respondieron «Success. No rows returned». Las
verificaciones posteriores dieron los valores esperados. La comprobación
independiente con una foto posterior está en la sección
[Aplicación y verificación](#aplicación-y-verificación-0312). La sesión que la
generó no corrió SQL contra Supabase: sólo lecturas.

Generada con `node scripts/actualizar-ruleta.mjs --generar-sql` después del deploy
de `4fc2fc4` (28 supresiones) y su verificación en Producción. Insumo: el estado
del refresco del 02-03/12 (hash del estado `7c5fde44…`, sin cambios). Comparada
contra una foto de sólo lectura de Producción tomada el 03/12 a las 19:32:03Z
(`data/produccion-foto-2026-12-03-pre-sql.json`: 2901 filas de
`roulette_titles`, 3000 de `title_availability` AR).

## Archivos (en `data/`, ignorados por git)

Las 14 partes de la carga se aplican **en orden**. Las partes 1 a 6 actualizan
votos y las 7 a 14 actualizan disponibilidad. Cada parte va entre `begin;` y
`commit;`.

| Archivo (`carga-ruleta-consolidada-2026-12-03-163119-…`) | Bytes | SHA-256 |
|---|---|---|
| `00-verificaciones-previas.sql` | 23515 | `849a0ab42c35a677f3055778e57094dc434337010e59c4947991c5cd439c9503` |
| `1-de-14.sql` | 12598 | `cd4bfe726ac0d81f98fc9fc61a1aa6485b57cb894c9080fadccd630fbfa78d05` |
| `2-de-14.sql` | 12860 | `cab5b842e3a8af857cf5921aa09100438df85aeb24447f4863847676d18fff0b` |
| `3-de-14.sql` | 12939 | `4483bd79f10aa113f2ab8473be899a321367e5159057d97dd58d83e8a005277a` |
| `4-de-14.sql` | 13060 | `7742a1598bf2d6c5d3a26de8fbf3be6734bdd0966296e77f9f7ce30b14d61822` |
| `5-de-14.sql` | 13558 | `d79ec626f174fd93ec891ec6caee7e8eef0aa5a8a2242ae5ecc6918c829299af` |
| `6-de-14.sql` | 11634 | `ed34d0dd43b0392aff0414ed9613f02aefeb02c13da29c213becd76e7da4e2bb` |
| `7-de-14.sql` | 48316 | `35f9f3b54bc506a02ec9f760cc8844a3bf5de1961409f536bc0654cf2f1e6af2` |
| `8-de-14.sql` | 47642 | `2fd52c841cc9489e4d5d9f5b3df098811de0625b8511ab4095433148cba01f91` |
| `9-de-14.sql` | 47137 | `dd092434775ee29a9d1a4bb807a410936a7f79758b921c875b135a879a6805e8` |
| `10-de-14.sql` | 46871 | `f92038f4c72a4ae52a66d9023e07e4b9df63f24422287a955a3ba86d50a09c50` |
| `11-de-14.sql` | 49917 | `7bbc1bde78b3c619cba4a8ae8d9918da3957da414cf723006214e12d11c08ba5` |
| `12-de-14.sql` | 49813 | `f73ee045daa5f7d249d74e0a7ec0cf8387a433a2a31e95f7a8e7ef2404cb4f9f` |
| `13-de-14.sql` | 47598 | `b9255b8063aee82ad3cf36c153f40ba36ef836d38d927dc8c6a9491dd139bc6f` |
| `14-de-14.sql` | 22233 | `be74e55d975b40459e883888ac37d5cdb49887fc1b57ad1cd029eafb9b7cb990` |
| `99-verificaciones-posteriores.sql` | 25803 | `37a316aba22981db926e693b00a3bc43edb3e675b4c368608c57d9c7e3b268ad` |
| `reversion-1-de-14.sql` | 12019 | `8ae4e1fbdea7494d593a476429e376ffdbabb9811fe3c6e74fa9b0b2b6e71d90` |
| `reversion-2-de-14.sql` | 12317 | `aac6876df7d6b5f19caa3349a803bd255d5701900787f08b29bc1bd4da6a3550` |
| `reversion-3-de-14.sql` | 12526 | `8bc6e989ddde598e6fdc41126c37cf3eb4f51a9ca0739112493a69fc7bead6b1` |
| `reversion-4-de-14.sql` | 12678 | `9fce459af6f7fdf0a9e8196eba1e727b501b81a96c7a9010a00c27ea7444341a` |
| `reversion-5-de-14.sql` | 13130 | `eda77fd8a7991169a1a745085c2d34561d592ce30814d3d9ce8f29ced918fb28` |
| `reversion-6-de-14.sql` | 11314 | `60d335f50f4eb2c7df18df1f992a6f95fec79a7988609b50f971909acefe9b8b` |
| `reversion-7-de-14.sql` | 41578 | `6cc5b99490585528c66c7aa9a0a0586ccb77b2dcb90eb53cd6fe1d58cddc22e0` |
| `reversion-8-de-14.sql` | 41540 | `d3907fbdc327645c1980d032282387c9d8e2dbbb7512d406c3f6552eeed3cbd2` |
| `reversion-9-de-14.sql` | 40560 | `5c9527aaa722a367d7fad9f00992a17225b28e9dc59a863cc2f199be5dd29303` |
| `reversion-10-de-14.sql` | 40809 | `4e8200c7d7fb487a2f01a7eb8461d1c323ba58f5603a4204646b4dff17b631a3` |
| `reversion-11-de-14.sql` | 42602 | `a03228eef5a497df77fb20cf5cfccdf2b7fe88ad98a7b067db775296756eac2e` |
| `reversion-12-de-14.sql` | 41547 | `594d3293e7b84f8a9b5d9f55db9c2163d301b91a017c4be610cd19c2eea3655b` |
| `reversion-13-de-14.sql` | 39961 | `384083ec2db53e22bad3f8c83eb882913acc6db5cc76f4ce12e62e0de27730ac` |
| `reversion-14-de-14.sql` | 18363 | `ac25fd89e77dc4e31577d87f8c2dcc01995006639f58585c898c1f5aaaeaa1be` |
| `.json` (manifiesto del generador) | 72147 | `44151eb7ec259434d7b20792089906cea6ef288111b146d0e609e9a9869c5276` |
| `-auditoria.json` (esta auditoría, máquina) | 11341 | `2b28c6bb98666ce60a7328b11216c493200924b0c123ea605eb9fd4b65cb8b66` |

## Qué hace

| Bloque | Filas | Sentencia |
|---|---|---|
| Votos (partes 1-6) | **2345** | `update roulette_titles … set vote_count, vote_average … where tmdb_id/media_type` |
| Disponibilidad del pool (partes 7-14) | **2901** | `insert into title_availability … on conflict do update set providers, checked_at` |
| Disponibilidad del chip (partes 7-14) | **99** | ídem |
| Títulos nuevos | **0** | — |
| Metadatos | **0** | — |

Las filas de disponibilidad suman 3000, sin duplicados y sin solapamiento entre
pool y chip. Contra la foto previa, 0 de esas filas son nuevas, así que todo
`insert` cae en el `on conflict`. El `rent_only` aparece sólo en la lista de
columnas del `insert` y el `update` no lo toca. De los cambios reales, cambian
`providers` en 1036 filas (1964 quedan iguales) y cambian los votos en 2315
(30 quedan iguales). Las cifras de votos y disponibilidad coinciden exactamente
con el estado del refresco y los hashes coinciden con el manifiesto.

**No toca** `razon`, `advertencia`, `atencion`, `requiere_contexto`,
`excluido_motivo` (exclusiones editoriales), `title`, `year`, `runtime` ni
`apto_chicos`. Se verificó tokenizando el SQL y descartando literales y
comentarios. Fuera de ellos, las únicas columnas que aparecen son
`vote_count` (18), `vote_average` (18), `providers` (24), `checked_at` (24) y
`rent_only` (8, sólo en la lista del insert). Tampoco hay `delete`, `drop`,
`truncate`, `alter`, `grant` ni `create`. "Runtime" aparece únicamente como
nombre de una plataforma dentro de literales de `providers`.

## Antes → después esperado

| Métrica | Antes | Después |
|---|---|---|
| `title_availability` AR | 3000 | 3000 |
| `roulette_titles` | 2901 | 2901 |
| Pool con plataforma de Yump (crudo) | 2667 | 2573 |
| Ídem, tras supresiones | 2665 | 2570 |
| Ruleta corta / larga / chicos | 287 / 1343 / 258 | 276 / 1282 / 258 |
| Ruleta total (tras supresiones) | 1888 (1886) | 1816 (1813) |
| Suma de `vote_count` | 12050929 | 12263873 |
| Huella md5 de ids + providers | `75e53cc8006cce0f2b1a11525522201a` | `9c4d69191c0bea748fc04c333ccfaf10` |

**Las 166 bajas aceptadas:** las 166 pasan de tener plataforma de Yump a no
tener ninguna. De ellas, 132 se pueden servir hoy en la ruleta: 21 corta, 107
larga y 4 chicos, y dejan de salir. El neto del pool es −94 (crudo), porque
también hay altas.

**Las 8 de Disney+:** quedan guardadas con el dato crudo de TMDB, que incluye
"Disney Plus". Ya es ese el dato que sirve la API en vivo; la columna de la base
hoy no lo tiene. La lógica central las suprime en la card, la ruleta y
Yumpeá, y todas conservan otra plataforma de Yump.

| id | Crudo antes | Crudo después | Tras supresión |
|---|---|---|---|
| 329, 330, 331, 135397 | Netflix, Prime Video, MovistarTV, HBO Max | Prime Video, Disney Plus, MovistarTV, HBO Max | Prime Video, MovistarTV, HBO Max |
| 8839 | MovistarTV | Disney Plus, MovistarTV | MovistarTV |
| 328111 | Prime Video, MovistarTV, Claro video, HBO Max | + Disney Plus | Prime Video, MovistarTV, Claro video, HBO Max |
| 412117 | Prime Video | Prime Video, Disney Plus, Universal+ Amazon Channel | Prime Video, Universal+ Amazon Channel |
| 419430 | Prime Video, MovistarTV, HBO Max | Prime Video, Disney Plus, MovistarTV | Prime Video, MovistarTV |

Las cuatro Jurassic pierden Netflix también en el dato crudo de la ruleta. Esto
viene del refresco de TMDB, no de una supresión.

## Cómo aplicarla (dueño)

1. Correr `00-verificaciones-previas.sql`, que es sólo lectura: cantidades,
   suma de votos, huella de los 3000, pool con Yump, servibles por escenario y
   0 filas que se crearían. Las posteriores agregan las 166 bajas sin Yump, las
   8 con "Disney Plus" crudo y el recordatorio de comparar las columnas
   editoriales con la foto. **Si algún valor no coincide con el
   esperado escrito al lado, no seguir.** Significaría que Producción cambió
   desde la foto de las 19:32Z.
2. Aplicar las partes `1-de-14` a `14-de-14` en orden.
3. Correr `99-verificaciones-posteriores.sql` y comparar con los valores
   esperados.
4. Después: foto nueva, diff del mapa de plataformas de la ruleta
   (`select distinct unnest(providers) …`, CLAUDE.md) y reconciliación.

## Reversión

Aplicar `reversion-1-de-14.sql` … `reversion-14-de-14.sql` en orden. Devuelven
votos, `providers` y `checked_at` a los valores de la foto de las 19:32Z. No hay
filas que borrar, porque la carga no crea ninguna. Se simuló sobre la foto y
deja la foto exacta. Después correr `00-verificaciones-previas.sql`: tiene que
volver a dar la huella `75e53cc8…` y la suma 12050929.

## Respaldo

`backups-yump/ruleta-2026-12-03-pre-sql-163720/` contiene:

- `data/`: 70 archivos copiados con verificación byte a byte, con SHA-256 en
  `MANIFIESTO.json`. Incluye las 32 piezas del sello y las fotos de Producción.
  La foto pre-SQL es `produccion-foto-2026-12-03-pre-sql.json` (`bb67e4aa…`).
- `csv/`: `roulette_titles_rows.csv` (`1e4acd21…`) y
  `title_availability_rows.csv` (`13f48258…`), con `SHA256SUMS.txt`.

Los CSV son la exportación del 08/10. La referencia del estado actual es la
foto pre-SQL.

## Aplicación y verificación (03/12)

**Informado por el dueño.** Aplicó las 14 partes y todas respondieron
«Success. No rows returned». Las posteriores dieron:

- 2901 filas en `roulette_titles` y 3000 en `title_availability` AR;
- suma de `vote_count` 12263873 y huella `9c4d6919…`;
- 2573 títulos con plataforma de Yump;
- chicos 258, corta 276, larga 1282;
- 0 filas inesperadas;
- 2759 con razón, 2282 con advertencia, 144 que requieren contexto y 86
  excluidos;
- las 8 conservan "Disney Plus" en el dato crudo.

**Comprobado por la sesión, sólo con lectura** (foto posterior
`data/produccion-foto-2026-12-03-post-sql.json`, 20:22:27Z, GET a PostgREST):

- **Valores:** todos los anteriores coinciden. La comparación con la foto
  previa está en `data/comparacion-foto-pre-post-sql-2026-12-03.json`.
- **Filas:** son las mismas en las dos tablas, sin altas ni bajas.
- **Disponibilidad:** las 3000 filas tienen exactamente los `providers` y el
  `checked_at` del SQL. Ninguna fila fuera de la carga cambió. Cambiaron los
  proveedores de 1036 filas.
- **Votos:** los 2345 `vote_count` coinciden exactamente. `vote_average`
  coincide con el valor del SQL **redondeado a un decimal**: la columna es
  `numeric(3,1)` (migración 002), así que 8.207 queda guardado como 8.2. Por
  ese redondeo cambiaron 2313 filas, no las 2315 que se calcularon antes;
  ningún voto fuera de la carga cambió.
- **Columnas que no debían cambiar:** razón, advertencia, contexto, exclusión,
  duración y año quedaron idénticos en las 2901. La foto no lee `title`,
  `atencion` ni `apto_chicos`; como el SQL no las nombra, no pueden haber
  cambiado.
- **Las 166 bajas:** ninguna conserva plataforma de Yump.

**Hallazgo del redondeo.** `--reconciliar` comparaba `vote_average` en forma
exacta, contra los 3 decimales del estado. Así habría dejado 1420 votos ya
aplicados como pendientes, y el próximo `--generar-sql` los repetía. Se
corrigió en `scripts/ruleta/reconciliar.mjs`: compara contra el redondeo de
Postgres, sin tolerancia. El test `5b` de `scripts/ruleta/diciembre.test.mjs`
falló antes de la corrección y pasa después; `test:ruleta` da 119/119.

**Reconciliación** (`--reconciliar` sobre la foto posterior, sin red):

- `carga_pendiente` quedó vacía y `metadatos_pendientes_sql` en 0;
- `produccion_verificada` apunta a la foto de las 20:22Z;
- el estado pasó de `7c5fde44…` a `f1a83f8e…`;
- `--generar-sql`, probado sobre una copia, responde «no hay nada pendiente de
  SQL»;
- el plan de disponibilidad da 0 vencidas y 2901 vigentes, o sea 0 consultas.

**Producción por API pública, sólo GET:**

- **Cards y fichas:** las 28 cards salen sin `d`; las fichas de las 8 dan 200
  con las plataformas esperadas.
- **Superficies:** Home, búsqueda, Top, Próximamente, recomendaciones y
  últimos no muestran ninguna suprimida como Disney+.
- **Ruleta:** se probó con `d`, `n`, `m`, `p`, `n,d,m,p` y todas las
  plataformas, en los tres escenarios, con tandas encadenadas. Cada título
  servido se cruzó con la foto posterior: 0 de las 166 bajas, 0 sin una
  plataforma elegida, 0 no servibles, 0 fuera de su escenario y 0 suprimidas
  como Disney+. Con sólo `d`, la corta se agota en 34.
- **Salidas:** `data/verificacion-prod-post-sql-2026-12-03.json` y
  `data/verificacion-ruleta-vigente-2026-12-03.json`.
- **No probado:** Yumpeá de punta a punta; esta vez no se envió ningún POST.

**Respaldos:** se validaron los hashes de los diez respaldos de diciembre
(302 archivos y los CSV): todos coinciden. El checkpoint nuevo es
`backups-yump/ruleta-2026-12-03-post-sql-reconciliado-172839/`.
