# «Su música»: cómo se carga el catálogo real

> Esquema, reglas y seguridad: [`SU-MUSICA.md`](SU-MUSICA.md). Estado vigente: [`ESTADO.md`](ESTADO.md).
> Creado el 05/12/2026; **circuito simplificado a UNA revisión el 07/12/2026** (decisión del dueño,
> migración `033`).

## 1. Qué existe hoy

- **No hay panel en `/admin`.** Las decisiones de CP0–CP2 fueron «dos tablas y una RPC, sin tablas
  extra» y la carga quedó prevista por fuera de la app.
- **La carga se hace con SQL** en el panel de Supabase del proyecto de Producción (SQL Editor;
  Table Editor también sirve para correcciones puntuales), o la corre Claude con autorización
  expresa del dueño.
- El editor de Supabase entra con un rol privilegiado que **salta RLS**: lo que protege ahí son
  las restricciones de la base, que sí se aplican siempre:
  - identificadores con formato válido (Spotify 22 caracteres; YouTube sin URL ni parámetros);
  - un álbum sólo pasa a `verificado` con **dos fuentes https de dominios distintos**, **una
    revisión registrada** (`primera_revision_en`) y **fecha de verificación en cada enlace
    presente** (al menos uno). La segunda revisión es opcional desde la `033`; si se registra,
    tiene que ser posterior a la primera;
  - un vínculo sólo se publica sobre un álbum `verificado` (trigger);
  - la ficha (RPC `musica_de_titulo`) sólo muestra álbumes `verificado` con vínculo `publicado`.
- Sin panel no hace falta construir nada para el piloto de 30 películas: dos pasos SQL por título
  (§4). Si la carga crece, el paso natural es un panel tipo `/admin/sabias-que` (admin + 2FA, RLS
  `is_admin_mfa()`, que estas tablas ya exigen); no se construye antes de necesitarlo.

## 2. Qué datos aporta el dueño (o revisa, si los prepara Claude)

Por álbum (una edición concreta; otra edición es otra fila):

| Dato | Ejemplo | Dónde se ve |
|---|---|---|
| Título y edición | `Interstellar (Original Motion Picture Soundtrack)` · `Expanded Edition` | Tarjeta |
| Clase | `score` (Música original), `canciones`, `mixto` | Etiqueta |
| Artistas y su id de TMDB | `Hans Zimmer` → `947` (enlaza a su ficha) | Tarjeta |
| Año | `2014` | Tarjeta |
| Id de álbum en Spotify | `3B61kSKTxlY36cYgzvf3cP` (de `open.spotify.com/album/<id>`) | Botón |
| Id de álbum en YouTube Music | `MPREb_…` u `OLAK5uy_…` (otros formatos no muestran botón) | Botón |
| Hasta 5 canciones destacadas | título + id de pista de Spotify + id de video de YouTube (audio oficial «… - Topic») | Lista |
| Dos fuentes https de dominios distintos | Wikipedia + MusicBrainz, sello, etc. (`es.` y `en.wikipedia` cuentan como una) | Interno |

Por vínculo: `tmdb_id` y tipo (`movie`/`tv`) de la ficha, temporada (sólo series), relación
(`oficial` o `inspirado`) y orden si hay varios álbumes.

## 3. Cómo se vincula con cada película o serie

`musica_titulos` une un álbum con un título de TMDB (`tmdb_id` + `tipo`, más `temporada` en
series). Un mismo álbum puede ir a varios títulos y un título puede tener varios álbumes (máximo 8
en la ficha, por `orden`). El `tmdb_id` es el número de la URL de la ficha de Yump:
`app.yump.ar/titulo/movie/157336` → `157336`, `movie`.

## 4. Procedimiento para cada carga (vigente desde el 07/12/2026)

1. **Borrador (invisible):** Claude reúne los datos (§2) y los carga en `borrador`, con sus
   canciones y el vínculo con `publicado = false` (§6.1). Nada aparece en la app. Le pasa al dueño
   la lista de enlaces (álbum y canciones, en Spotify y YouTube Music), identificados, sin SQL.
2. **Revisión del dueño:** abre cada enlace y comprueba que es la edición y la pista correctas,
   con audio oficial. Responde «OK» o dice qué está mal (se corrige el dato y se vuelve a revisar).
3. **Publicación (con ese OK, en una sola transacción, §6.2):** se fechan las verificaciones del
   álbum y de las canciones, se registra **la revisión** (`primera_revision_en`), el álbum pasa a
   `verificado` y el vínculo a `publicado`. Aparece en la ficha al recargarla (sin caché).
   **No se registra una segunda revisión** salvo que el dueño haga otra de verdad.
4. **Comprobación:** la RPC de la ficha devuelve el álbum y la ficha de `app.yump.ar` muestra la
   tarjeta con sus botones.

**Revisar lo cargado:** la consulta de §6.3 muestra estado, fechas y enlaces de cada título.
**Corregir:** un `update` del campo (si cambia un id, se vuelve a fechar su verificación tras
revisarlo). **Ocultar en el acto:** `estado = 'retirado'` en el álbum (§6.4) o
`publicado = false` en el vínculo. El procedimiento es retirar, no borrar. La revisión de
enlaces es trimestral.

## 5. Piloto: Interestelar (`movie/157336`) — PUBLICADO el 07/12/2026

| | Spotify | YouTube Music |
|---|---|---|
| Álbum (Expanded Edition, 2014, 30 pistas) | `3B61kSKTxlY36cYgzvf3cP` | `MPREb_ubWVztfWvdp` |
| Cornfield Chase | `6pWgRkpqVfxnj3WuIcJ7WP` | `7GlsxNI4LVI` |
| Day One (Interstellar Theme) | `4WmB04GBqS4xPMYN9dHgBw` | `UgkvcWx8oXw` |
| No Time for Caution | `5aaXqH8rgKZxg61HjECldi` | `2o9KfyPqQzY` |

Fuentes: `https://es.wikipedia.org/wiki/Interstellar_(banda_sonora)` y
`https://musicbrainz.org/release-group/4513c7b9-854e-457f-81d6-3dbeb001beb8`. Artista: Hans
Zimmer, TMDB `947`. Datos reunidos por Claude de las páginas públicas y comprobados por oEmbed
(títulos y canal «Hans Zimmer - Topic»).

Historial en Producción (todo UTC):
- **07/12 19:04** — borrador cargado (sin publicar; RPC 0 filas).
- **07/12 19:24** — revisión del dueño («todos OK»): verificaciones fechadas 2026-12-07 y
  `primera_revision_en` (se corrió el paso 2 del circuito anterior de dos revisiones).
- **07/12** — migración `033` aplicada (una revisión alcanza) y publicación: `estado = 'verificado'`
  y vínculo `publicado = true`, **sin segunda revisión** (`segunda_revision_en` sigue NULL).
  Comprobado: la RPC devuelve el álbum con sus 3 canciones y `app.yump.ar/titulo/movie/157336`
  muestra la tarjeta y los 8 botones con los enlaces de arriba (captura
  `docs/medidas/2026-12-05-lanzamiento-1.4/su-musica-interestelar-produccion.jpg`).

## 6. SQL de referencia (reemplazar los valores del título que se carga)

### 6.1 Borrador

```sql
begin;
with a as (
  insert into musica_albumes (titulo, edicion, clase, artistas, artistas_tmdb, anio,
    spotify_album_id, youtube_music_id, mb_release_group, estado, fuentes, notas)
  values ('Interstellar (Original Motion Picture Soundtrack)', 'Expanded Edition', 'score',
    array['Hans Zimmer'], '{"Hans Zimmer": 947}'::jsonb, 2014,
    '3B61kSKTxlY36cYgzvf3cP', 'MPREb_ubWVztfWvdp', '4513c7b9-854e-457f-81d6-3dbeb001beb8',
    'borrador',
    array['https://es.wikipedia.org/wiki/Interstellar_(banda_sonora)',
          'https://musicbrainz.org/release-group/4513c7b9-854e-457f-81d6-3dbeb001beb8'],
    'Piloto de carga (05/12/2026)')
  returning id
), c as (
  insert into musica_canciones (album_id, posicion, titulo, spotify_track_id, youtube_video_id)
  select a.id, v.p, v.t, v.s, v.y from a,
    (values (1, 'Cornfield Chase', '6pWgRkpqVfxnj3WuIcJ7WP', '7GlsxNI4LVI'),
            (2, 'Day One (Interstellar Theme)', '4WmB04GBqS4xPMYN9dHgBw', 'UgkvcWx8oXw'),
            (3, 'No Time for Caution', '5aaXqH8rgKZxg61HjECldi', '2o9KfyPqQzY')) v(p, t, s, y)
  returning 1
)
insert into musica_titulos (tmdb_id, tipo, album_id, relacion, orden, publicado)
select 157336, 'movie', a.id, 'oficial', 0, false from a;
commit;
```

### 6.2 Revisión del dueño y publicación (una transacción, sólo con su OK)

```sql
begin;
update musica_albumes
   set spotify_verificado_en = case when spotify_album_id is not null
         then (now() at time zone 'America/Argentina/Buenos_Aires')::date end,
       youtube_verificado_en = case when youtube_music_id is not null
         then (now() at time zone 'America/Argentina/Buenos_Aires')::date end,
       primera_revision_en = now()
 where spotify_album_id = '3B61kSKTxlY36cYgzvf3cP';
update musica_canciones c
   set spotify_verificado_en = case when c.spotify_track_id is not null
         then (now() at time zone 'America/Argentina/Buenos_Aires')::date end,
       youtube_verificado_en = case when c.youtube_video_id is not null
         then (now() at time zone 'America/Argentina/Buenos_Aires')::date end
  from musica_albumes a
 where a.id = c.album_id and a.spotify_album_id = '3B61kSKTxlY36cYgzvf3cP';
update musica_albumes set estado = 'verificado'
 where spotify_album_id = '3B61kSKTxlY36cYgzvf3cP';
update musica_titulos t set publicado = true
  from musica_albumes a
 where a.id = t.album_id and a.spotify_album_id = '3B61kSKTxlY36cYgzvf3cP'
   and t.tmdb_id = 157336 and t.tipo = 'movie';
commit;
select * from musica_de_titulo(157336, 'movie');  -- lo que verá la ficha
```

Si el álbum no tiene id de Spotify, identificarlo por `youtube_music_id` (también es único).

### 6.3 Revisar lo cargado

```sql
select t.tmdb_id, t.tipo, t.temporada, t.publicado, a.titulo, a.edicion, a.estado,
       a.spotify_album_id, a.spotify_verificado_en, a.youtube_music_id, a.youtube_verificado_en,
       a.primera_revision_en, a.segunda_revision_en, a.fuentes,
       (select count(*) from musica_canciones c where c.album_id = a.id) canciones
  from musica_titulos t join musica_albumes a on a.id = t.album_id
 order by t.tmdb_id, t.orden;
```

### 6.4 Retirar (si algo está mal después de publicar)

```sql
update musica_albumes set estado = 'retirado' where spotify_album_id = '3B61kSKTxlY36cYgzvf3cP';
```
