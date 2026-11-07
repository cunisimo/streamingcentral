# «Su música»: esquema, seguridad y checkpoints

Documento técnico de la funcionalidad. El estado general del proyecto vive en
[`ESTADO.md`](ESTADO.md); esta funcionalidad todavía no se registró allí porque
otra tarea tiene ese archivo con cambios sin confirmar (6/11/2026). Pasarlo a
`ESTADO.md` al integrar, **incluida la aplicación de la `023` en Producción del
7/11/2026** (sección 1C).

## Estado

| Checkpoint | Estado |
|---|---|
| 0A, catálogo de 10 películas | Aprobado por el dueño |
| 0B, diseño | Aprobado por el dueño |
| **1, esquema y seguridad** | Aprobado. En `feat/su-musica-cp1`, sin commit |
| **1B, compatibilidad** | Aprobado (7/11/2026) |
| **1C, instalación en Producción** | **`023` APLICADA en Producción el 7/11/2026 22:36 UTC** (Claude, autorizada por el dueño). Catálogo vacío, sin datos cargados. Ver la sección 1C |
| 2, componente | No empezado |

## Decisiones aprobadas

- Dos tablas y una RPC; sin tablas extra.
- Lectura pública **solo** por `musica_de_titulo`.
- Sin Upstash, sin cron, sin funciones de Vercel, sin APIs musicales en tiempo de uso.
- Sin carátulas ni audio en el MVP. Sin escrituras públicas ni contadores.
- Se guardan identificadores, no URL. El frontend usará hosts fijos.

## Esquema

Archivo: `supabase/migrations/023_musica.sql`.

**`musica_albumes`**: una edición concreta de un álbum.
- Visibles: `titulo`, `edicion`, `clase` (`score`, `canciones`, `mixto`), `artistas`,
  `anio`, `destacadas` (máx. 5), `spotify_album_id`, `youtube_music_id`.
- Internos: `spotify_verificado_en`, `youtube_verificado_en`, `mb_release_group`,
  `estado` (`borrador`, `verificado`, `retirado`), `fuentes`, `primera_revision_en`,
  `segunda_revision_en`, `notas`, `creado_en`.

**`musica_titulos`**: vínculo de un álbum con una película o serie.
- `tmdb_id`, `tipo`, `temporada` (solo series), `album_id`, `relacion` (`oficial`,
  `inspirado`), `orden`, `publicado`, `creado_en`.
- Único por título, álbum y temporada.

## Reglas editoriales que la base hace cumplir

Un álbum `verificado` necesita:
1. Dos fuentes `https` de **dominios distintos**. `en.wikipedia.org` y
   `es.wikipedia.org` cuentan como una.
2. Dos revisiones en momentos distintos: `segunda_revision_en > primera_revision_en`.
   Puede ser la misma persona.
3. Un enlace verificado como mínimo, y ningún identificador sin su fecha.

Un vínculo solo se publica sobre un álbum `verificado` (trigger). Retirar un álbum
lo oculta en el acto, porque la RPC filtra por estado, aunque el vínculo siga
publicado.

**Lo que la base no puede juzgar:** si dos sitios de dominios distintos se copian
entre sí, o si la fecha de una revisión es verídica. Eso queda en la revisión humana.

## Modelo de seguridad

| Actor | Tablas | RPC |
|---|---|---|
| `anon` | Sin permisos (42501) | Puede ejecutar |
| Usuario común | 0 filas; no escribe | Puede ejecutar |
| Admin sin aal2 o con un solo factor | 0 filas; no escribe | Puede ejecutar |
| Admin con `is_admin_mfa()` | Lectura y escritura | Puede ejecutar |

La RPC es `security definer`, `stable`, `strict`, con `search_path = ''`, nombres con
esquema y máximo 8 filas. Devuelve 10 columnas fijas, sin campos internos. Un parámetro
inválido o nulo da cero filas.

`is_admin_mfa()` (`007_top_manual.sql`) es compatible y no se modificó: exige
`is_admin`, `aal2` y dos factores TOTP verificados. Observación sin acción: su
`search_path = public` no sigue el patrón más estricto de las funciones nuevas.

### Riesgos que siguen existiendo

- **Consultas repetidas:** la clave anónima es pública y la RPC se puede llamar en
  bucle. Es el mismo tipo de exposición que `vote_counts`. **Mitigado:** una consulta
  trae un título y máximo 8 filas, y usa un índice. **No mitigado:** consumo de egress,
  y que recorriendo IDs se pueda reconstruir lo publicado. Lo publicado es público.
  No hay rate limiting propio, por decisión.
- **`service_role`:** no se le revocó nada: es la clave de servidor y salta RLS. Esta
  funcionalidad no la usa.
- **Editor de Supabase:** corre con un rol privilegiado que salta RLS. Allí protegen
  las restricciones de la tabla y el acceso al panel, no las policies.
- **Borrar:** un admin con MFA puede borrar álbumes sin vínculos. El procedimiento
  editorial es retirar, no borrar.
- **`tmdb_id` guardado:** los términos de TMDB limitan el caché a 6 meses y no
  exceptúan identificadores. Riesgo ya existente en otras tablas de Yump.

## Consultas previstas

```ts
// CP2. Solo lectura, desde el navegador.
supabaseBrowser().rpc("musica_de_titulo", { p_tmdb_id: id, p_tipo: tipo });
```

## Identificador de YouTube Music

La base admite `^[A-Za-z0-9_][A-Za-z0-9_-]{9,127}$`, sin exigir prefijo. Quedan fuera
`/ ? & = % # : .`, espacios y saltos de línea, de modo que no entra una URL, un
dominio ni un parámetro.

### Requisitos para el Checkpoint 2

Que la base acepte un identificador **no** significa que el frontend sepa enlazarlo.
Distintos formatos usan distintas rutas en YouTube Music (observado el 6/11/2026 en
`music.youtube.com`; YouTube no lo documenta como contrato):

| Formato | Ejemplo | Ruta |
|---|---|---|
| Lista de álbum | `OLAK5uy_…` | `https://music.youtube.com/playlist?list=<id>` |
| Página de álbum | `MPREb_…` | `https://music.youtube.com/browse/<id>` (redirige a la lista) |
| Playlist | `PL…`, `RDCLAK5uy_…` | `https://music.youtube.com/playlist?list=<id>` |

El frontend debe:
1. **Reconocer solo formatos admitidos**, con una lista explícita de prefijos.
2. **Armar el enlace con host y ruta fijos**: `https://music.youtube.com` más la ruta
   del formato, con el identificador codificado (`encodeURIComponent`).
3. **Rechazar identificadores desconocidos**: un ID válido para la base pero con un
   prefijo no reconocido no muestra botón.
4. **No aceptar URL ni redirecciones**: nunca usar un valor de la base como URL.
5. **Tener un test por formato admitido** y otro por cada rechazo (prefijo
   desconocido, URL, host ajeno, parámetros).

Spotify sigue la misma regla: `https://open.spotify.com/album/<id de 22 caracteres>`.

## Decisiones funcionales confirmadas (7/11/2026)

- Etiqueta para `mixto`: **«Canciones y música original»**. Las otras etiquetas son
  «Música original» (`score`), «Canciones de la película» (`canciones`) e «Inspirado
  en la película» (`relacion = inspirado`).
- Tarjetas compactas siempre visibles.
- Una consulta diferida a Supabase.
- Sin Redis ni APIs musicales en tiempo de uso.
- Sin analítica de clics en el MVP.
- Piloto inicial de 30 películas.
- Revisión editorial de enlaces cada tres meses.
- Segunda revisión hecha por la misma persona en otro momento, con su fecha registrada.

## Pruebas

```bash
node scripts/su-musica/probar-local.mjs
```

```bash
node --test lib/su-musica-migracion.test.ts
```

El primero crea un proyecto Supabase descartable, en carpeta temporal y con otro
`project_id` y otros puertos. Aplica `schema.sql`, la `007` y la `023`, corre
`supabase/verificar-023.sql` con los roles reales y prueba por HTTP con PostgREST y una
sesión con MFA TOTP real. Después ejercita la reversión y borra el proyecto. No usa
credenciales ni datos de Producción.

**No cubre:** Producción; la prueba de carga; el uso desde Table Editor. La
compatibilidad con el historial completo está en la sección del Checkpoint 1B.

## Reversión

Archivo: `supabase/musica-reversion.sql`. Ejecutado entero no hace nada, porque cada
bloque está comentado.

| Bloque | Efecto | ¿Pierde datos? |
|---|---|---|
| `CORTAR_LECTURA` | Quita `EXECUTE` de la RPC | No |
| `DESPUBLICAR` | Guarda qué estaba publicado y despublica todo | No |
| `RESTAURAR_LECTURA` | Devuelve `EXECUTE` | No |
| `RESTAURAR_PUBLICADOS` | Vuelve a publicar desde el respaldo | No |
| `ELIMINAR` | Borra el esquema | **Sí.** Se niega mientras quede algún álbum o vínculo. Solo en pruebas, o con autorización y copia verificada |

No se creó `023_musica_down.sql`: la convención del repo es un `_down` por migración,
pero acá el camino normal de reversión no debe ser un `DROP`.

## Checkpoint 1B: compatibilidad con el historial completo

**Cómo se arma la base real.** El proyecto no usa el historial del CLI
(`[db.migrations] enabled = false`). Producción se construyó con `schema.sql` y las
migraciones aplicadas a mano, en este orden (`docs/ESTADO.md`): `schema.sql`, `001`–`003`,
`005`–`010`, `022` y después `011`–`021`. `004_news.sql` no está en el repositorio: no se
pudo reproducir y su estado en Producción sigue sin verificar.

**Prueba.** `scripts/su-musica/probar-historial.mjs`, corrido desde una copia del
repositorio con otro `project_id` y otros puertos. Así las baterías existentes, que
eligen el contenedor por `project_id`, apuntan a la base descartable y no a la compartida.

| Comprobación | Resultado |
|---|---|
| Reconstrucción completa en el orden de Producción | OK |
| La `023` no quita ni cambia ningún objeto (volcado `pg_dump --schema-only` antes y después) | OK |
| La `023` solo agrega objetos de música (53 bloques) | OK |
| `verificar-023.sql` sobre el historial completo | 91 de 91 |
| `ELIMINAR` deja el volcado idéntico al previo y la `023` se vuelve a aplicar | OK |
| Baterías existentes con la `023` | 399 aprobados, 51 fallidos |
| Las mismas baterías sin la `023` | 399 aprobados, 51 fallidos: **los mismos 51 casos** |

**Las 51 fallas son ajenas a la `023`:** aparecen idénticas sin ella. Casi todas son del
entorno: sin servidor de la app en `localhost:3100` (rutas `/api/*`), sin Realtime (prueba 19
de salas), y sin `.env.comunidad-local` (recorrido E9a). Una de `pruebas-top`
(«permisos…», con el detalle `2026-10-01`) también falla sin la `023` y queda sin diagnosticar.

**No se ejecutaron:** las secciones de rutas de la app, Realtime y el recorrido E9a, por
lo dicho; `cron.sql` y `cron-comunidad.sql`, que programan trabajos y no forman parte del
esquema de la `023`.

**Defecto corregido en esta etapa:** el bloque `ELIMINAR` decía que se negaba sin
confirmación, pero la confirmación la fijaba el mismo bloque, así que no frenaba nada.
Ahora se niega mientras quede algún álbum o vínculo. Regresión en `probar-local.mjs` (3
casos) y en el test estático.

## Checkpoint 1C: instalación en Producción (7/11/2026, ejecutado)

Autorizada por el dueño solo para la `023`. Proyecto `aibqqebwlladjjkeqllo`
(«streamcentral Project»): es el único de la cuenta de la CLI y el mismo que usa el
bundle público de `app.yump.ar`. CLI 2.111.0, sesión guardada; el
`SUPABASE_ACCESS_TOKEN` del entorno estaba vencido y no se usó.

**Comprobaciones previas (solo lectura), todas OK.** `is_admin_mfa()` existe; no había
ningún objeto `musica*`; dueño de tablas y funciones `postgres`; Postgres 17.6, 23 tablas
en `public`, 31 MB. La `023` aplicada es byte a byte la probada en CP1B (SHA-256
`c7e31542ebb77f0e50b201833cb3d77ffc37ab81e4bc2e4bef515a67efe41ade`). Git: rama al día con
`origin/main` (`6c9ddcc`), sin choques con el trabajo de Upstash (`docs/ESTADO.md` y
`docs/medidas/2026-11-06-incidente-upstash/` en `wt-inc-redis`, sin tocar).

**Respaldo**, fuera del repositorio en
`D:\DESARROLLO\stream central\respaldos-produccion\2026-11-07-antes-de-023\` (tomado
22:14 UTC; contiene datos personales, no subir a Git): `roles.sql`, `esquema.sql`,
`datos.sql` (80 tablas), `permisos.sql`, `conteos-vivos.json`, `SHA256SUMS.txt` y
`LEEME.txt` con el procedimiento de restauración.

🔴 **`pg_dump` solo NO alcanza para recuperar esta base.** No registra los permisos que
los *default privileges* de Supabase dan a `anon` y `authenticated` al crear cada
objeto, y que las migraciones revocaron después. Restaurado únicamente desde el volcado,
`rooms*`, `sala_config`, `user_reviews`, `top_rankings`, `top_ranking_entries` y varias
funciones quedaban con permisos totales para `anon`. Por eso el respaldo incluye
`permisos.sql`, generado desde el catálogo de Producción con los permisos exactos de
tablas, columnas, secuencias y funciones de `public` y `comunidad`. Vale para cualquier
respaldo futuro del proyecto.

**Prueba de restauración** en una base local descartable (`yump-restauracion`, ya
eliminada), con `roles`, `esquema`, `datos` y `permisos`:
- las 47 tablas de `public` y `comunidad` quedaron con contenido idéntico (md5 por
  tabla);
- el catálogo de seguridad quedó idéntico, 440 entradas: permisos de relaciones,
  columnas y funciones, definiciones, `security definer`, dueños, RLS y políticas.

La GoTrue local es más vieja que la de Producción. Para la prueba hubo que omitir 4
tablas de `auth` sin filas en Producción y agregar 7 columnas de `auth` y `storage`.

Sobre ese clon se ensayó la `023`: `verificar-023` dio 91 de 91, y el catálogo no perdió
nada y solo sumó 12 entradas de música.

**Aplicación.** `supabase db query --linked -f` con el archivo envuelto en
`begin;` / `commit;` explícitos, sin modificarlo: el interior se verificó con el mismo
SHA-256. Corrió de 22:36:36 a 22:36:43 UTC con rc 0 y sin errores. No se ejecutó ninguna
otra migración ni se cargaron datos.

**Verificación posterior en Producción**, todo OK:
- **Objetos:** existen `musica_albumes`, `musica_titulos`, `musica_de_titulo`, las dos
  funciones internas y el trigger `musica_titulos_validar_publicacion`. Las tablas
  tienen 0 filas.
- **RLS:** activo y sin FORCE en las dos tablas, con dos políticas
  `is_admin_mfa()`. Dueño `postgres`.
- **`anon`:** sin `select` ni `insert` en las tablas. Por PostgREST, las dos tablas
  devuelven 401 `42501`. Ejecuta la RPC, que responde 200 y `[]` para 157336
  (Interestelar). No ejecuta las funciones internas.
- **Usuario común:** simulado en una transacción de solo lectura, sin escribir nada.
  `is_admin_mfa()` da `false`, ve 0 filas, la RPC devuelve 0 filas y no tiene
  `truncate`, `references` ni `trigger`. La negativa a escribir en sí se probó con
  escrituras reales solo en local (CP1 y CP1B): en Producción no se intentan.
- **RPC:** `security definer` con `search_path=""` y 10 columnas públicas. No devuelve
  `fuentes`, `notas`, `estado`, revisiones, fechas de verificación ni
  `mb_release_group`. Definiciones y permisos idénticos a los del ensayo.
- **Lo existente:** el catálogo de seguridad completo antes y después muestra 0
  entradas cambiadas o quitadas y solo las 12 de música agregadas. Los conteos de filas
  de las tablas existentes no cambiaron.
- **Humo HTTP, igual antes y después:**
  - la web `/` responde 200;
  - la ficha `/api/title/movie/157336` responde 200 con «Interestelar»;
  - las RPC `vote_counts`, `top_voted` (10) y `get_roulette_picks` (5) responden 200;
  - `editorial_reviews` publicadas: 200 (2);
  - `roulette_titles` y `user_reviews` le siguen negando a `anon` con 401;
  - la lista de reseñas de la comunidad responde 401 `sin_sesion` con `activo: true`,
    el comportamiento previsto sin sesión.

**No comprobado:** recorridos con sesión (votar, reseñar, admin con MFA) en Producción,
la app Android y la carga desde Table Editor. Tampoco el aviso de Supabase sobre egress
de la RPC, que no tiene tráfico porque ningún cliente la llama todavía.

**Reversión disponible:** `CORTAR_LECTURA` (no toca datos). `ELIMINAR` no se ejecuta
sin una nueva autorización.

**Cierre de CP1 (commit).** Antes del commit se corrigió SOLO el comentario del
encabezado de `023_musica.sql`, que decía «NO EJECUTADA EN PRODUCCIÓN». El diff contra el
archivo aplicado son esas líneas de comentario; el SQL sin comentarios es idéntico (mismo
SHA-256 `bac51cd3…f00f7` en las dos versiones). El archivo completo aplicado tenía
SHA-256 `c7e31542…1ade`; el versionado, con el comentario nuevo, `0c42a45c…392f`.

## Procedimiento previsto antes de aplicar (antecedente, ya ejecutado en 1C)

**0. Respaldo (fuera del repo).** Volcado del esquema y de los datos de `public` con la
CLI enlazada. La `023` solo crea objetos nuevos, pero el respaldo es la condición para
cualquier reversión con pérdida.

**1. Comprobaciones previas, solo lectura:**
```sql
select to_regprocedure('public.is_admin_mfa()') is not null as tiene_is_admin_mfa,
       to_regclass('public.musica_albumes') is null as sin_musica_albumes,
       to_regclass('public.musica_titulos') is null as sin_musica_titulos,
       to_regprocedure('public.musica_de_titulo(integer, text)') is null as sin_rpc;
```
Las cuatro columnas tienen que dar `true`.

**2. Aplicar** el archivo completo como una sola orden, igual que se aplicaron `011`–`022`:
`supabase db query --linked -f supabase/migrations/023_musica.sql`, o pegarlo entero en el
SQL Editor. Un envío de varias sentencias corre en una transacción implícita: si algo
falla, no queda nada a medias. El bloque final de la migración aborta si los permisos o
dueños no son los esperados.

**3. Verificación posterior, sin escribir datos.** No correr `verificar-023.sql` en
Producción; además se niega.
- `select has_table_privilege('anon', 'public.musica_albumes', 'select');` → `false`.
- Con la anon key: `GET /rest/v1/musica_albumes` → 401 con código `42501`.
- Con la anon key: `POST /rest/v1/rpc/musica_de_titulo` con
  `{"p_tmdb_id": 157336, "p_tipo": "movie"}` → 200 y `[]`.
- La ficha, los votos y el resto de la app siguen igual: la `023` no tocó nada existente.

**4. Reversión:** `supabase/musica-reversion.sql`. `CORTAR_LECTURA` es inmediata y no toca
datos; `ELIMINAR` solo corre con el catálogo vacío.

**5. Registro:** anotar en `docs/ESTADO.md` la fecha, quién la aplicó y el resultado de la
verificación.
