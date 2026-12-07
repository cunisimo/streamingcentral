# «Su música»: esquema, seguridad y checkpoints

Documento técnico de la funcionalidad. El estado general del proyecto vive en
[`ESTADO.md`](ESTADO.md); esta funcionalidad todavía no se registró allí porque
otra tarea tiene ese archivo con cambios sin confirmar (6/11/2026). Pasarlo a
`ESTADO.md` al integrar, **incluidas las aplicaciones de la `023` (7/11/2026, sección 1C)
y de la `024` (17/11/2026 UTC, sección 2F) en Producción**. En esta rama `ESTADO.md`
está atrasado respecto de `origin/main`, así que editarlo acá generaría conflictos.

## Estado

> **Carga del catálogo real:** guía y piloto en [`SU-MUSICA-CARGA.md`](SU-MUSICA-CARGA.md) (05/12/2026).

| Checkpoint | Estado |
|---|---|
| 0A, catálogo de 10 películas | Aprobado por el dueño |
| 0B, diseño | Aprobado por el dueño |
| **1, esquema y seguridad** | Aprobado. Commit local `1d07730` en `feat/su-musica-cp1` (sin push) |
| **1B, compatibilidad** | Aprobado (7/11/2026) |
| **1C, instalación en Producción** | **`023` APLICADA en Producción el 7/11/2026 22:36 UTC** (Claude, autorizada por el dueño). Catálogo vacío, sin datos cargados. Ver la sección 1C |
| **2B, revisión visual** | Ficha completa de Interestelar lista para revisar en local (10/11/2026). Ver la sección CP2B |
| **2D, mejoras** | Acordeón, canciones con enlace propio, artistas enlazados y sección «Música» en la ficha de persona (10/11/2026). Rama `feat/su-musica-cp2d`, commits locales. Ver la sección CP2D |
| **2E, Android real** | Aprobado por el dueño (probado en un Motorola Edge 60). Ver la sección CP2E |
| **2F, `024` en Producción** | **`024` APLICADA en Producción el 17/11/2026 00:01 UTC** (Claude, autorizada por el dueño). Tablas musicales vacías; sin deploy. Ver la sección CP2F |
| **Integración** | **Fusionada con `main` y publicada el 05/12/2026** (PR #34, merge `7be5cc34`; deploy de Producción OK, `/api/person?filmografia=v3` comprobado). **Piloto Interestelar cargado como BORRADOR el 07/12/2026** → **PUBLICADO el 07/12/2026** con una revisión (migración `033`); se ve en la ficha. Ver `SU-MUSICA-CARGA.md` §5. Ningún álbum publicado todavía. Entra en el AAB 1.4.0 (ver `LANZAMIENTO-1.4.md`) |
| **2, componente** (antecedente) | **Desarrollado y probado, pendiente de revisión visual del dueño.** Rama `feat/su-musica-cp2` (worktree `wt-su-musica-cp2`), commit local sin push. No publicado: Producción no tiene álbumes, así que la sección no aparece en ninguna ficha. Ver la sección CP2 |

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
2. **Una revisión** registrada (`primera_revision_en`). Desde la `033` (07/12/2026, decisión del
   dueño) la segunda es opcional; si se registra, `segunda_revision_en > primera_revision_en`.
   Hasta entonces se exigían dos revisiones en momentos distintos (023).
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

**Resuelto en CP2 (7/11/2026):** el frontend admite SOLO los dos formatos de álbum,
`OLAK5uy_` y `MPREb_`. `PL…` y `RDCLAK5uy_…` quedan fuera: no son el álbum (ver la
sección CP2, «Enlaces»).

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

## Checkpoint 2: la sección en la ficha (7/11/2026)

### Qué es

`components/SuMusica.tsx`, montado en `components/DetailView.tsx` **después de las
reseñas (`ResenasAcordeon`) y antes de «También te puede interesar»**. Web
(`/titulo/[tipo]/[id]`) y Android (`/t?tipo=&id=`) montan el mismo `DetailView`, así
que hay un solo punto de integración para películas y series. El renglón «Música:»
de compositores de TMDB no se tocó.

Cada álbum es una tarjeta compacta, siempre visible y sin portadas. Muestra:
- una sola etiqueta;
- el título y, si la hay, la edición;
- los artistas y el año;
- en series, la temporada («Temporada N», o «Especiales» para la 0);
- hasta 5 canciones destacadas;
- los botones de Spotify y YouTube Music, solo los que se puedan armar.

Se ven 2 álbumes; si hay más, el botón «Ver N más» muestra el resto (máximo 8) sin
pedir nada. Sin álbumes, mientras carga o si falla, no se dibuja nada: ni esqueleto,
ni mensaje, ni espacio reservado. Solo queda un ancla de 0 px.

**Etiquetas.** Una sola por álbum. La relación `inspirado` manda sobre la clase, para
no mostrar «Canciones de la película» en algo que solo está inspirado en ella:

| Caso | Etiqueta |
|---|---|
| `score` | Música original |
| `canciones` | Canciones de la película / de la serie |
| `mixto` | Canciones y música original |
| `inspirado`, cualquier clase | Inspirado en la película / en la serie |

### Datos y carga diferida

- **Fuente única:** la RPC `musica_de_titulo`, directa a Supabase con
  `supabaseBrowser().rpc(...)`, igual que `ScScore`. No pasa por `/api/title`, ni por
  Redis o Upstash, ni por APIs de música, ni por las tablas. No hay caché nueva.
- **Cuándo consulta:** `lib/su-musica-carga.ts` observa el ancla con
  `IntersectionObserver` y `rootMargin: "300px 0px"`. Hace **una** consulta por
  montaje y título y deja de observar en cuanto pide.
- **Respuestas viejas:** al desmontar o cambiar de título, la carga se suelta y una
  respuesta tardía se descarta. Además el resultado guarda la clave `tipo:id` que lo
  pidió, así que otra ficha en la misma instancia no ve lo anterior. `DetailView`
  igual le pone `key` por título.
- **Navegador sin IntersectionObserver** (o si crearlo falla): pide una vez, con
  `setTimeout(0)` después del montaje.
- **Errores:** un fallo de la RPC o una excepción se tratan como «no hay música».
- **Validación:** `lib/su-musica.ts` valida cada fila. Una fila sin título o con
  clase o relación desconocida se descarta; un campo inválido se omite. El tope de 8
  se aplica sobre las filas válidas.
- **Strict Mode:** el montaje doble de desarrollo termina en una sola consulta.

### Enlaces

URL armada en `lib/su-musica.ts` con host fijo. **Nunca se usa un valor de la base
como URL.** Formatos verificados el 7/11/2026 contra los servicios reales:

| Plataforma | Formato admitido | URL | Verificación |
|---|---|---|---|
| Spotify | id de álbum, `^[0-9A-Za-z]{22}$` | `https://open.spotify.com/album/<id>` | oEmbed de Spotify: 200 con el título del álbum (Dune, Barbie, Nueve Reinas, Bohemian Rhapsody, Awesome Mix); un id alterado da 404 |
| YouTube Music | `OLAK5uy_` + 33 caracteres | `https://music.youtube.com/playlist?list=<id>` | 200 con `og:title` del álbum (Nueve Reinas, OST); un id inventado da «undefined» |
| YouTube Music | `MPREb_` + 11 caracteres | `https://music.youtube.com/browse/<id>` | el mismo álbum por su id de página |

**La ruta depende del formato:** un `MPREb_` en `/playlist?list=` o un `OLAK5uy_` en
`/browse/` devuelven la portada genérica de YouTube Music.

**Quedan fuera** (la base los admite, pero el botón no aparece):
- `PL…`: playlists de usuario. La de Interstellar que se probó es de un tercero, que
  puede cambiarla o borrarla.
- `RDCLAK5uy_…`: listas armadas por YouTube, que tampoco son el álbum.
- Cualquier otro prefijo, URL o valor con caracteres extra.

`encodeURIComponent` no hace falta: los dos patrones solo admiten `[A-Za-z0-9_-]`.

**Para el CP3:** al cargar el catálogo, usar `OLAK5uy_` o `MPREb_`. Con otro formato,
el álbum se ve sin botón de YouTube Music.

**Apertura.** `<a target="_blank" rel="noopener noreferrer">`, el mismo mecanismo de
los enlaces legales y de suscripción:
- **Web:** abre otra pestaña y Yump no se reemplaza.
- **Android:** sale de la WebView a la app o al navegador del sistema
  (`docs/CAPACITOR.md` §4.e y Etapa 3: «los enlaces externos ya abren la app externa
  sin secuestrar la WebView»). No se agregó ningún plugin ni se tocó configuración
  nativa. **Para estos enlaces no se probó en un dispositivo:** no había ninguno
  conectado.

### Pruebas

**Ejecutadas el 7/11/2026, aprobadas:**

**Proyecto completo, sobre el código final:**
- `npx tsc --noEmit`: 0 errores.
- `npm test`: 2622 pruebas, 2606 aprobadas, 0 fallas y 16 omitidas. Las omitidas son
  pruebas del proyecto que dependen del entorno.
- `npm run build`: OK.
  - `/revision-local/su-musica` es dinámica.
  - `/titulo/[tipo]/[id]` (196 kB de First Load) y `/t` (197 kB) compilan con la
    sección.

**`lib/su-musica.test.ts` y `lib/su-musica-carga.test.ts`: 30 de 30.** Cubren:
- enlaces, con IDs reales y más de 30 rechazos;
- etiquetas y validación de datos rotos o incompletos;
- que no pasen campos internos;
- «Ver N más» y los parámetros de la RPC;
- la carga diferida con un IntersectionObserver falso: una consulta, respuestas
  tardías, cambio de título, Strict Mode, fallos, sin observador y observador roto;
- guards estáticos: solo la RPC, sin tablas, `/api`, Redis ni imágenes; los enlaces;
  la ubicación en la ficha; el «Música:» intacto; la guarda y la exclusión del AAB.

**`scripts/su-musica/revision-cp2.mjs`, contra la RPC real de una base descartable:
16 de 16.**
- Devuelve la cantidad de álbumes esperada en cada caso.
- Solo devuelve las 10 columnas públicas y respeta el orden.
- `anon` no lee la tabla.

**`lib/descartes-tmdb-inventario.test.ts`: 21 de 21.** Hubo que clasificar los 3
`catch` nuevos como `no-tmdb`.

**En el navegador** (panel de Claude, `next dev` contra la base descartable):
- 1, 2, 4 (con «Ver 2 más») y 0 álbumes, y la serie con temporadas.
- `PL…` sin botones.
- Cambiar de caso en la misma instancia borra lo anterior en el acto.
- Una consulta por título.
- Expandir no consulta.
- El foco pasa al primer álbum nuevo.
- Botones de 44 px con `target="_blank"` y `rel="noopener noreferrer"`.
- RPC cortada (401): la sección no aparece y no hay mensaje.
- `?lejos=1`: 0 consultas con el ancla a 2236 px, y 1 al quedar a 250 px del borde.
- Tema oscuro y claro; 375 px y escritorio.

**Defectos encontrados y corregidos:**
- El tope de 8 se aplicaba antes de validar, así que unas filas rotas podían esconder
  álbumes buenos. Hay test de regresión.
- Al expandir se perdía el foco del teclado.
- Las destacadas usaban una lista numerada que no correspondía.

**No ejecutadas:**
- Android en un dispositivo: no había ninguno conectado (`adb devices` vacío).
- Lector de pantalla real.
- Safari/iOS.
- Abrir los enlaces de verdad desde la página: se verificaron los `href` y sus
  atributos, y las URL contra los servicios.
- Una ficha real con TMDB: la ficha local no tiene token. Se probó el mismo
  componente en la página de revisión, y su montaje en `DetailView` por test
  estático y por build.

### Riesgos conocidos del CP2

- **Una consulta más por ficha** a la que el usuario llega cerca del final, aunque
  el catálogo esté vacío. Es un POST chico a PostgREST, con respuesta `[]`
  (≈ 2 bytes de cuerpo más cabeceras), sin TMDB ni Redis. No se cachea, por
  decisión (sin caché nueva). Si hiciera falta cortarla sin desplegar,
  `CORTAR_LECTURA` la vuelve 401 y la sección se oculta sola.
- **Las rutas de YouTube Music no son un contrato documentado:** se observaron el
  7/11/2026. Si YouTube las cambia, el botón llevaría a una portada genérica. Vale
  repetir la comprobación en la revisión trimestral de enlaces.
- Un id de formato válido pero inexistente (el `a8` de los fixtures) muestra igual
  el botón: la validez del id la garantiza la verificación editorial del CP3, no
  el frontend.

### Revisión visual

Datos ficticios en una base local descartable (`scripts/su-musica/fixtures-cp2.sql`):
0, 1, 2 y 4 álbumes; un `mixto` con edición; un `inspirado`; una serie con
temporadas; álbumes con y sin destacadas; un id `PL…` sin botón.

Los identificadores que abren algo son de álbumes reales de **otras** películas,
elegidos solo para probar que cada botón abre la plataforma correcta. No son datos
editoriales; el `a8` tiene un id inventado a propósito. La excepción es `i1`, el álbum
real de Interestelar: ver CP2B.

La forma vigente de levantar el entorno es la de CP2B, más abajo. La página
`/revision-local/su-musica` sigue disponible en ese mismo entorno para los casos
sueltos, y con `?lejos=1` muestra la carga diferida con 1600 px de distancia.

## Checkpoint 2B: revisión visual en la ficha completa (10/11/2026)

### Qué se ve y qué es real

La ficha **real** de Interestelar (`/titulo/movie/157336`), con `next dev` local:

| Elemento | Origen |
|---|---|
| Datos, póster, tráiler, «Disponible en», reparto, dirección, «Música:», géneros, puntaje TMDB, relacionados | **Reales**: TMDB en vivo, con el token del entorno local de salas |
| Puntaje Yump | Real del entorno local: base descartable sin votos, así que muestra «sin votos» |
| Reseñas | Módulo encendido como en Producción; sin sesión, la invitación real a registrarse. Sin reseñas inventadas |
| «Su música», álbum 1 | **Datos reales, enlace comprobado, sin verificación editorial.** «Interstellar (Original Motion Picture Soundtrack)», Expanded Edition, Hans Zimmer, 2020, cinco temas reales. YouTube Music `OLAK5uy_mDWt…` comprobado el 10/11/2026 en music.youtube.com. Sin Spotify: no se pudo comprobar un id y no se inventó |
| «Su música», álbumes 2 a 4 | **De prueba**, rotulados «(prueba)». Los botones abren álbumes reales de otras películas (Dune, Nueve Reinas, Bohemian Rhapsody), solo para probar que abren la plataforma correcta |

### Aislamiento

- **Supabase:** base local descartable (`yump-musica-cp2`, puertos 5572x) con el
  historial completo en el orden de Producción, la `023` y los fixtures. Nada va a
  Producción. Los fixtures se niegan a correr sin la marca de base descartable.
- **TMDB:** se usa el token del entorno local que ya existía
  (`../streamingcentral/.env.sala-local`), cargado **en su lugar** con `--env-file`.
  No se copió ni se leyó su contenido.
- **Redis/Upstash:** `.env.su-musica-local` se carga **después** y pisa Supabase y las
  cuatro variables de Redis con vacío; con varios `--env-file` gana el último.
  Comprobado en ejecución: `/api/health` dice `cache: memoria`, sin credenciales, y
  el log del Home dice `redis(memoria)` y `0 intentos http`.
- **API pública de Producción:** no se usa.

### Seguridad de `/revision-local/su-musica`

Se reforzó en esta etapa. Tres barreras:
1. **No se compila en producción.** La página pasó a `page.dev.tsx`, y
   `next.config.mjs` agrega la extensión `dev.tsx` solo fuera de producción. Con
   `tsx` en la lista, `page.dev.tsx` no es una página: su nombre sería `page.dev`.
2. **Aun en desarrollo, 404 sin `SU_MUSICA_REVISION_LOCAL=1`.**
3. **Fuera del AAB:** `build-capacitor` excluye `revision-local`, y el
   `pageExtensions` del camino Capacitor no incluye `dev.tsx`.

**Verificado:**
- **`npm run build`:**
  - antes del cambio, la ruta figuraba como `ƒ /revision-local/su-musica` aunque
    respondía 404;
  - después, no figura, y en `.next` no queda ningún rastro de sus textos.
- **`next start` con `SU_MUSICA_REVISION_LOCAL=1` activada a propósito:** 404 en
  `/revision-local/su-musica`, con y sin `?lejos=1` y con `.dev`.
- **En `next dev` con la variable:** la página funciona.

**Tests nuevos:**
- no existe una `page.tsx`, y `next.config` tiene la regla;
- `.dev.tsx` es la única página del proyecto con esa extensión;
- la página no escribe ni lee nada por su cuenta: sin Supabase, `fetch`, escrituras,
  `process.env`, storage ni formularios. Solo monta `SuMusica`, que lee la RPC.

**Datos privados:** no muestra ni guarda nada del usuario. En desarrollo apunta a la
base descartable.

**No verificado:** un `build:capacitor` completo, porque copia al proyecto Android. La
exclusión está fijada por test sobre `excluidaDeApp` y por el `pageExtensions` de ese
camino.

`/revision-local/comunidad` (de otro trabajo) no se tocó. Sigue figurando en el build
de producción, protegida solo por su guarda de ejecución.

### Problemas encontrados y corregidos

- **Contraste de los rótulos chicos** («MÚSICA ORIGINAL», «DESTACADAS»). Usaban
  `--faint`: 2,03:1 en claro y 2,77:1 en oscuro, por debajo de 3:1, y llevan
  información (el tipo de álbum). Pasaron a `--dim`, el gris secundario del proyecto:
  4,25:1 en claro y 5,31:1 en oscuro, el mismo que artistas y año.
  - El 4,25:1 del tema claro sigue debajo de 4,5:1. Es el valor del token en toda la
    app.
  - `.rb .lbl` («TMDB», «YUMP») sigue en `--faint`: no es de esta sección.

**Comprobado sin cambios:**
- el foco al expandir no deja anillo con mouse (`:focus-visible` falso) y sí con
  teclado;
- títulos largos y ediciones cortan bien en 375 px;
- sin álbumes no queda hueco: 33 px entre «Reseñas» y relacionados, igual que sin la
  sección;
- 1 consulta musical y 1 sola a `/api/title`, la de la ficha.

**Controles del proyecto tras los cambios de CP2B:** `tsc` 0 errores; `npm test` con
2624 pruebas, 2608 aprobadas, 0 fallas y 16 omitidas; `npm run build` OK;
`revision-cp2.mjs` 16 de 16 contra la RPC real con el historial completo.

### Capturas

En `docs/medidas/2026-11-10-su-musica-cp2b/`:
- escritorio a 1280 × 900: cabecera, reparto y puntajes, «Su música», expandido,
  relacionados y tema claro;
- móvil a 375 × 812: cabecera, sección, «Ver 2 más», expandido y tema claro.

### Cómo revisarla

```bash
node scripts/su-musica/revision-cp2.mjs
```

Tarda unos 2 minutos: levanta la base, carga datos y prueba la RPC.

```bash
node --env-file-if-exists=../streamingcentral/.env.sala-local --env-file=.env.su-musica-local node_modules/next/dist/bin/next dev -p 3210
```

O la configuración «su-musica-local» de `.claude/launch.json`. Después abrir
`http://localhost:3210/titulo/movie/157336`.

- **Móvil:** DevTools (F12) → «Toggle device toolbar» (Ctrl+Shift+M) → iPhone o
  375 × 812.
- **Tema:** Mi cuenta → Configuración.
- **Escenarios, sin reiniciar nada, y recargar la ficha:**
  - `--escenario varios`: real + 3 de prueba, «Ver 2 más»;
  - `--escenario uno`: solo el real;
  - `--escenario ninguno`: la sección no aparece.

```bash
node scripts/su-musica/revision-cp2.mjs --escenario uno
```

- **Detener:** cortar el servidor (Ctrl+C) y después:

```bash
node scripts/su-musica/revision-cp2.mjs --bajar
```

### Pruebas pendientes en un Android real

No hay teléfono conectado. Se hacen con un build de prueba, no un AAB, y por cada
plataforma con un álbum real cargado.

1. **Spotify instalada:** «Spotify» abre la app en el álbum, no en el navegador.
2. **YouTube Music instalada:** abre la app en el álbum, tanto con `OLAK5uy_` como con
   `MPREb_`.
3. **App no instalada** (o deshabilitada): el enlace abre el navegador del sistema en
   la página del álbum. No queda una pantalla en blanco dentro de Yump ni un error.
4. **Volver a Yump:** con el botón Atrás de Android y desde recientes, Yump vuelve a la
   misma ficha, en la misma posición, sin recargar y sin perder la sesión.
5. **Yump no se reemplaza:** la WebView no navega a open.spotify.com ni a
   music.youtube.com.
6. **«Ver N más» y foco** con TalkBack: anuncia el botón y, al expandir, el primer
   álbum nuevo.
7. **Tamaño táctil:** los botones de 44 px se tocan sin errar en un teléfono chico.
8. **Sin conexión o con la RPC cortada:** la ficha carga y la sección no aparece.

## Checkpoint 2D: acordeón, canciones, artistas y «Música» en personas (10/11/2026)

Rama `feat/su-musica-cp2d`, derivada de `feat/su-musica-cp2` (CP1, CP2 y CP2B).
Un commit por funcionalidad.

### 1. Acordeón

`SuMusica` reutiliza `Acordeon` de `components/ResenasSeccion.tsx`:
- encabezado «SU MÚSICA» y subtítulo «Bandas sonoras y canciones de la película» (o
  «de la serie»), con flecha;
- cerrado al entrar;
- sin scroll interno: `ventana={false}` usa `.resenas-panel` en vez de
  `.resenas-ventana`;
- al abrir, todos los álbumes (hasta 8);
- sin «Ver N más» y sin acordeones anidados.

`Acordeon` sumó `subtitulo` y `ventana`, con valores por defecto **idénticos** a los de
Reseñas. Ningún llamador de Reseñas los pasa, y lo fija un test.

La consulta sigue siendo **una** y anticipada, y el margen pasó de 300 px a una
pantalla (`"100%"`). Así se sabe si hay música antes de mostrar el acordeón: sin
álbumes no se dibuja, y abrirlo no consulta.

### 2. Canciones con enlace propio

Hasta 5 por álbum en la base; el catálogo inicial usará 3, sin imponerlo en SQL. Cada
canción puede tener Spotify, YouTube Music, las dos o ninguna, y solo se muestran los
IDs **verificados**: la RPC manda `null` para un ID sin fecha. Los botones del álbum
completo se conservan, bajo el rótulo «Álbum completo».

| Plataforma | ID | Enlace | Verificado el 10/11/2026 |
|---|---|---|---|
| Spotify, pista | `^[0-9A-Za-z]{22}$` | `https://open.spotify.com/track/<id>` | «Night on Arrakis» por oEmbed. Un ID de pista en `/album/` da 404 |
| YouTube Music, canción | ID de video `^[A-Za-z0-9_-]{11}$` | `https://music.youtube.com/watch?v=<id>` | «Cornfield Chase», «Dust» y «Day One», del canal «Hans Zimmer - Topic». Un ID inventado devuelve la portada genérica |

- **Spotify:** un ID de pista tiene la misma forma que uno de álbum. Lo que lo hace
  pista es la columna, nunca el formato.
- **YouTube:** el formato no distingue el audio oficial de un videoclip o una subida de
  terceros. Regla editorial: usar el audio oficial del canal «Topic».

**Botón de canción:** 32 px visibles y 44 px de área táctil (`::after`), con la etiqueta
accesible «Escuchar «título» en plataforma (se abre fuera de Yump)».

### 3. Artistas con su ficha

**Decisión:** un mapa JSONB **por nombre**, `artistas_tmdb = {"Hans Zimmer": 947}`, junto
a `artistas text[]`, que no se toca. Lo prefiero a los arreglos paralelos del CP2C y a
un arreglo de objetos:
- **Asociación inequívoca:** el ID va con su nombre. Reordenar `artistas` no cruza IDs, y
  renombrar sin actualizar el mapa **se rechaza**, porque toda clave tiene que estar en
  `artistas`.
- **Compatibilidad:** `artistas` sigue como en la `023`, con sus restricciones, y no hay
  que migrar datos.
- **Mantenimiento:** se edita como texto en el Table Editor, y un artista sin ficha
  simplemente no figura en el mapa.
- **Sin tabla extra:** no aportaba nada para un dato opcional por artista.

La validación vive en `musica_artistas_tmdb_validos(text[], jsonb)`: claves incluidas en
`artistas`, valores enteros positivos de 32 bits, y nunca devuelve NULL.

En la ficha, un artista con ID es un `Link` a `hrefPersona(id)`, el mismo helper del
reparto (`/persona/<id>` en la web, `/p/?id=<id>` en Android); sin ID, es texto. **Cero
consultas a TMDB:** el ID viene en la misma RPC.

### 4. Sección «Música» en la ficha de persona

**El problema:** la filmografía solo armaba Dirección y Actuación, y Hans Zimmer
mostraba «Actuación · 4».

**La sección nueva** reúne los créditos de equipo `Original Music Composer` y `Music`
(los mismos de «Música:» en la ficha del título), agrupados por obra sin duplicados.
- Rótulos: «Música original» y «Música».
- Va primero si TMDB dice que la persona es conocida por `Sound`.

🔴 **Compatibilidad (issue #25):**
- **v1 y v2 siguen idénticas.** Los AAB instalados desde la 1.1.0 piden v2 y recorren
  `secciones` sin conocer «musica».
- **v3** (`?filmografia=v3`) = v2 + `musica`. La piden la web y todo AAB nuevo.
- **«Ver más» (`items`)** acepta v2 y v3.

**Costo: cero llamadas nuevas a TMDB.**
- Usa los mismos `combined_credits`.
- El tope de apertura sigue en ≤ 12 obras entre las tres secciones.
- `bloqueInicial` se generalizó a N secciones; con dos da **exactamente** lo de antes
  (test de barrido contra la fórmula vieja).
- El orden v3 sin música es el de v2.

**Verificado con TMDB real en local:**
- **Hans Zimmer v3:** «Música · 222» (Interstellar una vez, las tres Dune) y
  «Actuación · 4», con 12 obras consultadas.
- **Hans Zimmer v2:** sin cambios.
- **Villeneuve y DiCaprio:** v3 = v2 + `musica: 0`.

### 5. Migración `024_musica_canciones.sql` (aplicada en Producción en CP2F)

Se aplica en una sola transacción y aborta si falta la `023` o si ya está aplicada.
1. `musica_artistas_tmdb_validos` y la columna `artistas_tmdb jsonb not null default '{}'`
   con su CHECK.
2. `musica_canciones`:
   - posición 1–5, única por álbum;
   - título;
   - `spotify_track_id` y `youtube_video_id` con formato fijo, cada uno con su fecha de
     verificación, que exige el ID;
   - `on delete cascade` del álbum;
   - RLS, `revoke` a public, anon y authenticated, y una policy `is_admin_mfa()`.
3. Las `destacadas` existentes pasan a canciones sin IDs, y la columna se elimina.
4. La RPC se recrea porque cambia su resultado: `drop`, después `create`, después
   `revoke` y `grant`, en la misma transacción.
   - Conserva nombre, firma, dueño, `security definer`, `search_path = ''`, `stable`,
     `strict` y EXECUTE para anon y authenticated.
   - Sale `destacadas`; entran `artistas_tmdb` y `canciones` (jsonb ordenado, solo IDs
     verificados).
   - No hay ventana con las tablas expuestas: nunca pierden RLS.
5. **Comprobaciones finales:**
   - RLS sin FORCE en las tres tablas;
   - el mismo dueño para la RPC y las tablas;
   - anon sin permisos sobre las tablas;
   - la RPC con `security definer`, `search_path` vacío, `stable` y `strict`;
   - funciones internas no ejecutables por anon;
   - exactamente 3 policies.

**Reversión** (`musica-reversion.sql`):
- **`REVERTIR_024_RPC`, no destructiva:** vuelve la RPC y `destacadas` a la forma de la
  `023` y conserva canciones e IDs de artistas.
- **`ELIMINAR_024`:** solo después de revertir y sin datos de la `024`.
- **`ELIMINAR` de la `023`:** ahora se niega con la `024` aplicada.
- **`CORTAR_LECTURA`:** sigue sirviendo, porque la firma no cambió.

**Orden de despliegue:** el frontend acepta las dos formas de la RPC. Con la de la
`023`, las destacadas se ven como canciones sin enlaces y los artistas como texto. Así
no importa qué va primero, la `024` o el deploy.

### 6. Pruebas

**`scripts/su-musica/probar-024.mjs`, sobre el historial completo en el orden de
Producción: 22 de 22.**
- Datos previos con destacadas, después la `024`, y las canciones migradas en orden y
  sin IDs.
- Volcado del esquema: solo cambian objetos de música.
- `verificar-024`: 70 de 70.
- HTTP como anon: 401 en las tablas y la RPC con la forma nueva, sin campos internos.
- `REVERTIR_024_RPC`: RPC de la `023` con destacadas desde las canciones, sin borrar
  nada y con los permisos intactos.
- `ELIMINAR` y `ELIMINAR_024` se niegan cuando corresponde.
- Vuelta a la `023`: `verificar-023` da 91 de 91.
- Reaplicación de la `024`, y negativa a aplicarla dos veces.

**`verificar-024.sql`, 70 casos:**
- anon, usuario común, admin sin aal2, admin con un factor y admin con MFA (lee,
  inserta, modifica, borra y carga IDs de artistas);
- posiciones 0, 6 y repetida;
- IDs inválidos (URL, URI, `?si=`, `&list=`, ID de álbum, largos incorrectos);
- fecha sin ID;
- mapa de artistas: clave ajena, renombre, reordenamiento, texto, 0, negativo, decimal,
  fuera de 32 bits, null, arreglo y NULL;
- RPC: columnas exactas, orden editorial, una o dos plataformas o ninguna, ID sin
  verificar oculto, 0 y 5 canciones, borrador oculto;
- cascada sin huérfanas;
- estado del esquema.

**Tests de Node:**
- `lib/su-musica.test.ts`: 30 de 30 (enlaces de canciones, artistas por nombre,
  compatibilidad con la RPC de la `023`, acordeón, Reseñas sin cambios, guards).
- `lib/su-musica-carga.test.ts`: 10 de 10.
- `lib/su-musica-024.test.ts`: 11 de 11, incluido que el SQL de la `023` sigue idéntico
  al aplicado (SHA-256 `bac51cd3…f00f7`).
- `lib/filmografia-musica.test.ts`: 9 de 9.
- Tests de filmografía existentes: siguen pasando; se actualizaron 4 que fijaban el v2
  del cliente.

**`scripts/su-musica/revision-cp2.mjs` (base de revisión con la `024`): 18 de 18.**

**En el navegador, con la ficha real y TMDB real:**
- acordeón cerrado y abierto, con 1 consulta y ninguna al abrir o cerrar;
- `aria-expanded`, `aria-controls` y la región «Su música»;
- sin alto máximo ni overflow;
- Interestelar con 3 canciones de YouTube Music;
- 5 canciones con todas las combinaciones, y el ID sin verificar oculto;
- tres artistas, dos enlazados y uno como texto;
- clic real en «Hans Zimmer» → `/persona/947` con «Música · 222»;
- 375 px sin desborde (`scrollWidth` 375);
- escritorio y móvil, tema oscuro y claro.

**No probado:**
- Android en un dispositivo, incluida la ruta `/p/?id=` (la fija el test del helper);
- lector de pantalla;
- Safari/iOS;
- un build de Capacitor.

**Capturas:** `docs/medidas/2026-11-10-su-musica-cp2d/`.

### 7. Riesgos pendientes

- ~~**La `024` no está aplicada.**~~ Aplicada en Producción el 17/11/2026 00:01 UTC
  (CP2F). El frontend nuevo acepta las dos formas de la RPC, así que el orden con el
  deploy sigue sin importar.
- **v3 depende del deploy web:** un AAB generado antes de este cambio pide v2 y no ve
  «Música» (por diseño).
- **El costo editorial sube:** hasta 3 canciones × 2 plataformas por álbum, con su
  verificación y su revisión trimestral.
- **IDs de YouTube:** el formato no distingue audio oficial de videoclip, y lo garantiza
  la verificación editorial.
- **`CLAUDE.md` todavía describe `/api/person` con v2 como versión de la web:** hay que
  actualizarlo al integrar. Acá no se tocó para no pisar otros trabajos.

### 8. Revisión visual

```bash
node scripts/su-musica/revision-cp2.mjs
```

Recrea la base descartable con la `024` y los fixtures. El servidor se levanta con la
configuración «su-musica-local», o:

```bash
node --env-file-if-exists=../streamingcentral/.env.sala-local --env-file=.env.su-musica-local node_modules/next/dist/bin/next dev -p 3210
```

Para revisar:
- `http://localhost:3210/titulo/movie/157336`: la ficha, el acordeón y las canciones;
- `http://localhost:3210/persona/947`: Hans Zimmer y «Música»;
- móvil con F12 → Ctrl+Shift+M;
- tema en Mi cuenta → Configuración;
- escenarios con `--escenario varios|uno|ninguno`.

Al terminar:

```bash
node scripts/su-musica/revision-cp2.mjs --bajar
```

## Checkpoint 2E: prueba en un Android real (12/11/2026)

Probado por toques reales (`adb shell input tap`) en el teléfono del dueño:
**motorola edge 60, Android 16 (API 36)**, WebView Chrome 156. Sobre `250f303`.

### Qué se instaló, y qué no se tocó

- **Copia aparte `ar.yump.app.prueba`** (APK debug, `versionCode 5` / `1.3.0`, firma de
  depuración), **al lado** de la Yump de Play (`ar.yump.app` 1.3.0, instalador
  `com.android.vending`), que no se tocó: misma versión y misma fecha de actualización
  antes y después. Instalar el debug encima habría exigido desinstalarla y perder sus
  datos (firmas distintas); el dueño eligió la copia aparte.
- **Apunta a la computadora por USB** (`adb reverse` de los puertos 3210 y 55721): la
  API es el `next dev` local (TMDB real) y Supabase es la base descartable
  `yump-musica-cp2` con los fixtures. El bundle se revisó antes de instalar: 0
  apariciones de `app.yump.ar/api` y del proyecto de Producción.
- **Medición de Meta APAGADA antes de la primera apertura**: se escribió
  `yump.medicion.xml` con `meta_activa=false` por `run-as` (la app es debuggable), así
  que el SDK no se inicializó ni mandó una instalación.
- **Ajustes TEMPORALES, revertidos y sin commitear**:
  - `applicationIdSuffix ".prueba"` en el `buildType debug` de `android/app/build.gradle`;
  - `android/app/src/debug/` con un `network_security_config` que permite HTTP
    **sólo** a `localhost`/`127.0.0.1`, únicamente en la variante debug;
  - `lib/api-base.ts` exige HTTPS; se parcheó **sólo en la copia descartable**
    `.capacitor-build/` para aceptar `http://localhost` (el archivo del repo no cambió).
  - El build usó el entorno público de la base local, no `.env.local`.
- **JDK:** el `jbr` de Android Studio pasó a Java 25 y el Gradle del proyecto no lo
  soporta ("Unsupported class file major version 69"). Se compiló con
  `C:\Users\CUNO\.jdks\jbr-21.0.11` y `ANDROID_HOME` apuntando al SDK.

### Resultados

| Prueba | Resultado |
|---|---|
| Abrir la ficha de Interestelar (App Link `https://app.yump.ar/titulo/movie/157336` → `/t/?tipo=movie&id=157336`) | ✅ |
| «SU MÚSICA» cerrado al entrar, con su subtítulo | ✅ |
| Abrir, cerrar y reabrir con toques | ✅ (4 álbumes abierto, 0 cerrado) |
| Canciones: botones según IDs verificados; el ID de YouTube sin verificar no aparece | ✅ |
| Canción → YouTube Music | ✅ abre la app nativa en su propia tarea, con «Cornfield Chase» |
| Canción → Spotify | ✅ abre la app nativa y reproduce la pista del ID |
| Álbum completo → YouTube Music | ✅ el álbum «Interstellar … [Expanded Edition]» |
| Álbum completo → Spotify | ✅ el álbum del ID |
| Volver a Yump con «atrás» | ✅ en los cuatro: la ficha sigue igual (misma URL, acordeón abierto, mismo scroll). Hacen falta DOS «atrás»: el primero minimiza el reproductor de la app de música |
| Tocar «Hans Zimmer» → su ficha | ✅ navega dentro de la app a `/p/?id=947` |
| «Música · 222» primero, «Actuación · 4» después; «Ver más» suma 24 | ✅ (214 → 190) |
| Cierres, ANR, errores de consola | ✅ ninguno (`logcat` y buffer `crash` vacíos) |
| Consultas de música | ✅ 3 `POST` a la RPC, una por cada carga de la ficha; ninguna al abrir o cerrar el acordeón ni al volver de una app externa |

Capturas: `docs/medidas/2026-11-12-su-musica-cp2e/`.

### Observaciones (no son del CP2D)

- **Volver desde una ficha de persona recarga la ficha del título arriba de todo y con
  los acordeones cerrados.** Se comparó con un actor del elenco y pasa lo mismo: la ficha
  de título no restaura su vista (no está en la tabla de restauración de `CLAUDE.md`).
  Si se quisiera conservar la posición, es otro trabajo.
- La ficha de persona dice «Volver a Buscar» aunque se llegue desde un título.
- **Spotify y YouTube Music arrancan a reproducir solos** al abrir una canción; con una
  cuenta gratuita, YouTube Music puede empezar con una publicidad propia.
- Dato editorial: YouTube Music muestra 2014 para el álbum que el fixture `i1` fecha en
  2020 (el de la Expanded Edition). A revisar al cargar el catálogo real.

### No probado

Lector de pantalla (TalkBack), una ficha de serie, un teléfono sin Spotify o sin YouTube
Music instalados (debería abrir el navegador), y el build de release.

## Checkpoint 2F: la `024` en Producción (16/11/2026, ejecutado)

El dueño aprobó el CP2E y autorizó **solo** la `024` en el proyecto `aibqqebwlladjjkeqllo`
(«streamcentral Project», el mismo que usa el bundle público de `app.yump.ar`; la clave
anónima del bundle dice `ref: aibqqebwlladjjkeqllo`). CLI 2.111.0, vinculada desde este
worktree; el `SUPABASE_ACCESS_TOKEN` del entorno no se usó. Mismo procedimiento que en 1C.

**Comprobaciones previas (solo lectura), todas OK:**
- la `023` aplicada: tablas, RPC con la forma de la `023` (con `destacadas`), 2 policies;
- `musica_canciones` y `artistas_tmdb` no existían; tampoco `musica_respaldo_publicados`;
- **0 álbumes y 0 vínculos**: no había datos musicales que preservar;
- Postgres 17.6, 25 tablas en `public`, 33 MB;
- la `024` es la de CP2D (commit `687e56b`), SHA-256
  `2cccf9db2f5c8a28516fc167fd17c55570910bad1897919c903e1f5b2f8db2c0`;
- `origin/main` solo trajo documentación (`ESTADO.md` y Redis), sin migraciones.

**Respaldo**, fuera del repositorio en
`D:\DESARROLLO\stream central\respaldos-produccion\2026-11-16-antes-de-024\` (tomado
2026-11-16 23:47 UTC; contiene datos personales, no subir a Git): `roles.sql`,
`esquema.sql`, `datos.sql` (82 tablas), `permisos.sql` (827 sentencias),
`conteos-vivos.json`, `SHA256SUMS.txt` y `LEEME.txt` con el procedimiento.

**Prueba de restauración** en una base local descartable (`yump-restauracion`, ya
apagada y sin volumen):
- `roles` + `esquema` + `datos` + `permisos`, sin errores;
- las 49 tablas de `public` y `comunidad` con contenido idéntico (md5 por tabla);
- catálogo de seguridad, ampliado respecto de 1C con columnas, restricciones, triggers e
  índices: 891 entradas. Idéntico salvo 5 CHECK que el volcado reescribe aplanando los
  paréntesis de `AND` encadenados (`(a AND b) AND c` → `a AND b AND c`): equivalentes.
- Como en 1C, para la GoTrue local se omitieron 11 tablas de `auth` y `storage`, todas
  vacías en Producción, y se agregaron 3 columnas de `auth`.

**Ensayo sobre ese clon** (es decir, sobre el esquema real de Producción):
- la `024` aplicó sin errores;
- **`verificar-024.sql`: 70 de 70.** Se corrió acá y NO en Producción: el propio archivo lo
  prohíbe, porque crea filas ficticias (incluso en `auth.users`) y se niega a correr sin
  la marca de base descartable;
- el catálogo cambió solo en objetos de música: 3 entradas quitadas o cambiadas y 20
  agregadas;
- `REVERTIR_024_RPC`: la RPC volvió a ser **exactamente** la de la `023` (mismo md5 que
  la de Producción antes de aplicar) y con los mismos permisos, sin borrar canciones.

**Aplicación.** El catálogo de Producción se comprobó idéntico al del respaldo justo antes.
`supabase db query --linked -f` con el archivo envuelto en `begin;` / `commit;`, interior
verificado con el mismo SHA-256. Corrió **de 2026-11-17 00:01:30 a 00:01:40 UTC** (21:01
del 16/11 en Argentina), rc 0, sin errores. No se ejecutó ninguna otra migración ni se
cargaron datos.

**Verificación posterior en Producción**, todo OK:
- **Cambios:** catálogo antes y después, los mismos 23 cambios del ensayo, todos de
  música; los objetos de música quedaron idénticos a los del ensayo. Fuera de música, 0
  entradas quitadas, cambiadas o agregadas.
- **Estructura:** `musica_canciones` con sus 9 columnas, FK a `musica_albumes` con
  `ON DELETE CASCADE` (`musica_titulos` sigue con `RESTRICT`); `artistas_tmdb jsonb not
  null default '{}'`; `destacadas` ya no existe.
- **Tablas:** `musica_albumes`, `musica_titulos` y `musica_canciones` con 0 filas; en el
  resto de las tablas, los conteos no cambiaron.
- **RLS:** activo y sin FORCE en las tres tablas, dueño `postgres`; 3 policies
  `is_admin_mfa()`; 1 trigger (`musica_titulos_validar_publicacion`).
- **`anon`:** ningún privilegio sobre las tres tablas. Por PostgREST las tres devuelven
  401 `42501`, y también `musica_artistas_tmdb_validos`. Ejecuta la RPC, que responde 200
  y `[]`. No ejecuta ninguna función interna.
- **Usuario común:** simulado en una transacción de solo lectura. `is_admin_mfa()` da
  `false`, ve 0 filas y no tiene `truncate`, `references` ni `trigger`.
- **Admin con MFA:** simulado en solo lectura con la cuenta admin real (2 factores TOTP):
  `is_admin_mfa()` da `true` con `aal2` y `false` con `aal1`. **Las escrituras con MFA se
  probaron solo en el clon** (`verificar-024`); en Producción no se intentan.
- **RPC:** `security definer`, `search_path=""`, `stable`, `strict`, dueño `postgres`;
  devuelve `artistas_tmdb` y `canciones` y ya no `destacadas`.
- **Compatibilidad:** la web publicada (`origin/main`) y el bundle público no llaman a
  `musica_de_titulo`, y el AAB de Play tampoco (CP2 no está desplegado). El cambio de
  forma de la RPC no afecta a ningún cliente actual.
- **Humo HTTP, igual antes y después** salvo lo esperado de música:
  - web `/`, `/api/title/movie/157336` («Interestelar»), `/api/title/tv/1396`,
    `/api/person/947?filmografia=v2`, `/api/top` y `/api/health`: 200;
  - RPC `vote_counts`, `top_voted` (10) y `get_roulette_picks` (5): 200;
    `editorial_reviews` publicadas: 200 (2);
  - `roulette_titles` y `user_reviews` le siguen negando a anon con 401; la lista de
    reseñas de la comunidad responde 401 con `activo: true`;
  - cambió solo: `musica_canciones` y `musica_artistas_tmdb_validos` pasan de 404 (no
    existían) a 401; la RPC acepta `select=canciones` y rechaza `select=destacadas`.
- **No se tocaron** `/api/title`, Redis ni Upstash, ni hubo push, merge, deploy ni AAB.

**No comprobado:** escrituras reales de un admin con MFA en Producción, la carga desde Table
Editor y los recorridos con sesión. La ficha nueva contra la RPC de Producción tampoco,
porque no hay álbumes ni deploy.

**Reversión disponible:** `REVERTIR_024_RPC` (no destructiva, ensayada sobre el clon) y
`CORTAR_LECTURA`. `ELIMINAR_024` no se ejecuta sin una nueva autorización.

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
