# «Su música»: cómo se carga el catálogo real

> Esquema, reglas y seguridad: [`SU-MUSICA.md`](SU-MUSICA.md). Estado vigente: [`ESTADO.md`](ESTADO.md).
> Revisado el 05/12/2026 a pedido del dueño, antes de empezar la carga en Producción.

## 1. Qué existe hoy

- **No hay panel en `/admin`.** Las decisiones de CP0–CP2 fueron «dos tablas y una RPC, sin tablas
  extra» y la carga quedó prevista por fuera de la app.
- **La carga se hace con SQL** en el panel de Supabase del proyecto de Producción (SQL Editor;
  Table Editor también sirve para correcciones puntuales), o la corre Claude con autorización
  expresa del dueño en cada paso.
- El editor de Supabase entra con un rol privilegiado que **salta RLS**: lo que protege ahí son
  las restricciones de la base, que sí se aplican siempre:
  - identificadores con formato válido (Spotify 22 caracteres; YouTube sin URL ni parámetros);
  - un álbum sólo pasa a `verificado` con **dos fuentes https de dominios distintos**, **dos
    revisiones en momentos distintos** y fecha de verificación en cada enlace presente;
  - un vínculo sólo se publica sobre un álbum `verificado` (trigger);
  - la ficha (RPC `musica_de_titulo`) sólo muestra álbumes `verificado` con vínculo `publicado`.
- Sin panel no hace falta construir nada para el piloto de 30 películas: tres pasos SQL por
  título (§4). Si la carga crece, el paso natural es un panel tipo `/admin/sabias-que` (admin +
  2FA, RLS `is_admin_mfa()`, que estas tablas ya exigen); no se construye antes de necesitarlo.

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

## 4. Circuito de carga, revisión y corrección

1. **Borrador (invisible):** se inserta el álbum en `borrador`, sus canciones y el vínculo con
   `publicado = false`. Nada aparece en la app.
2. **Primera revisión:** el dueño abre cada enlace y confirma que es el álbum y la pista correctos
   (audio oficial). Se registran las fechas de verificación y `primera_revision_en`.
3. **Segunda revisión (otro momento, puede ser la misma persona):** se registra
   `segunda_revision_en`, el álbum pasa a `verificado` y el vínculo a `publicado`. Aparece en la
   ficha al recargarla (sin caché).

**Revisar lo cargado:** la consulta de §5.4 muestra estado, fechas y enlaces de cada título.
**Corregir:** un `update` del campo (si cambia un id, se vuelve a fechar su verificación).
**Ocultar en el acto:** `estado = 'retirado'` en el álbum o `publicado = false` en el vínculo.
El procedimiento es retirar, no borrar. La revisión de enlaces es trimestral.

## 5. Piloto: Interestelar (`movie/157336`) — datos reales preparados el 05/12/2026

Reunidos por Claude desde las páginas públicas de Spotify, YouTube Music, MusicBrainz y
Wikipedia, y comprobados por oEmbed (títulos y canal «Hans Zimmer - Topic»). **Estado en Producción:
paso 1 HECHO el 07/12/2026 a las 19:04 UTC** (Claude, autorizado por el dueño): álbum en
`borrador`, 3 canciones sin fechas de verificación, vínculo `publicado = false`; la RPC de la ficha
devuelve 0 filas (no se ve). Enlaces recomprobados por oEmbed ese día. **Paso 2 HECHO el
07/12/2026 a las 19:24 UTC**: el dueño revisó los 8 enlaces («todos OK»); fechas de verificación
del álbum y de las 3 canciones en 2026-12-07 y `primera_revision_en` registrada. Sigue en
`borrador` y sin publicar (RPC 0 filas). **Pendiente:** segunda revisión en otro momento (paso 3). Vista previa en la base local descartable
(`yump-musica-cp2`): la ficha muestra la tarjeta y los 8 botones abren lo correcto
(captura `docs/medidas/2026-12-05-lanzamiento-1.4/su-musica-interestelar-real.jpg`).

| | Spotify | YouTube Music |
|---|---|---|
| Álbum (Expanded Edition, 2014, 30 pistas) | `3B61kSKTxlY36cYgzvf3cP` | `MPREb_ubWVztfWvdp` |
| Cornfield Chase | `6pWgRkpqVfxnj3WuIcJ7WP` | `7GlsxNI4LVI` |
| Day One (Interstellar Theme) | `4WmB04GBqS4xPMYN9dHgBw` | `UgkvcWx8oXw` |
| No Time for Caution | `5aaXqH8rgKZxg61HjECldi` | `2o9KfyPqQzY` |

Fuentes: `https://es.wikipedia.org/wiki/Interstellar_(banda_sonora)` y
`https://musicbrainz.org/release-group/4513c7b9-854e-457f-81d6-3dbeb001beb8` (release group).
Artista: Hans Zimmer, TMDB `947`.

### 5.0 Cómo completa el dueño las revisiones (sin leer SQL)

1. **Primera revisión:** abrir los 8 enlaces (álbum y 3 canciones, en Spotify y YouTube Music) y
   comprobar que cada uno es la edición o la pista correcta, con audio oficial. Avisar a Claude
   «primera revisión OK» (o qué está mal). Claude corre el paso 2, que fecha las verificaciones y la
   revisión. Si algo está mal, se corrige el dato y se vuelve a revisar.
2. **Segunda revisión, en otro momento** (otro día, o al menos un rato después; la base exige
   que sea posterior a la primera): volver a mirar la tarjeta y los enlaces y avisar «segunda
   revisión OK». Claude corre el paso 3: el álbum pasa a `verificado`, el vínculo se publica y la
   sección aparece en `app.yump.ar/titulo/movie/157336` (recargando). La puede hacer la misma
   persona.
3. Alternativa sin Claude: pegar el SQL de §5.2 y luego el de §5.3 en el SQL Editor de Supabase
   (Producción), en dos momentos distintos.

### 5.1 Paso 1 — borrador (no se ve en la app) — HECHO el 07/12/2026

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

### 5.2 Paso 2 — primera revisión (después de abrir los 8 enlaces) — HECHO el 07/12/2026

```sql
begin;
update musica_albumes
   set spotify_verificado_en = (now() at time zone 'America/Argentina/Buenos_Aires')::date,
       youtube_verificado_en = (now() at time zone 'America/Argentina/Buenos_Aires')::date,
       primera_revision_en = now()
 where spotify_album_id = '3B61kSKTxlY36cYgzvf3cP';
update musica_canciones c
   set spotify_verificado_en = (now() at time zone 'America/Argentina/Buenos_Aires')::date,
       youtube_verificado_en = (now() at time zone 'America/Argentina/Buenos_Aires')::date
  from musica_albumes a
 where a.id = c.album_id and a.spotify_album_id = '3B61kSKTxlY36cYgzvf3cP';
commit;
```

### 5.3 Paso 3 — segunda revisión y publicación (en otro momento)

```sql
begin;
update musica_albumes set segunda_revision_en = now(), estado = 'verificado'
 where spotify_album_id = '3B61kSKTxlY36cYgzvf3cP';
update musica_titulos t set publicado = true
  from musica_albumes a
 where a.id = t.album_id and a.spotify_album_id = '3B61kSKTxlY36cYgzvf3cP'
   and t.tmdb_id = 157336 and t.tipo = 'movie';
commit;
select * from musica_de_titulo(157336, 'movie');  -- lo que verá la ficha
```

### 5.4 Revisar lo cargado

```sql
select t.tmdb_id, t.tipo, t.temporada, t.publicado, a.titulo, a.edicion, a.estado,
       a.spotify_album_id, a.spotify_verificado_en, a.youtube_music_id, a.youtube_verificado_en,
       a.primera_revision_en, a.segunda_revision_en, a.fuentes,
       (select count(*) from musica_canciones c where c.album_id = a.id) canciones
  from musica_titulos t join musica_albumes a on a.id = t.album_id
 order by t.tmdb_id, t.orden;
```

### 5.5 Retirar (si algo está mal después de publicar)

```sql
update musica_albumes set estado = 'retirado' where spotify_album_id = '3B61kSKTxlY36cYgzvf3cP';
```
