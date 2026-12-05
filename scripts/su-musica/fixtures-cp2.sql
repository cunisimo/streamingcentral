-- «Su música» CP2: fixtures FICTICIOS para la revisión visual. SÓLO en una base
-- local descartable (scripts/su-musica/revision-cp2.mjs los carga). Se niega a
-- correr sin la marca de base descartable, igual que verificar-023.sql.
--
-- Salvo `i1` (ver abajo), los títulos dicen «(prueba)». Los identificadores apuntan a álbumes REALES de
-- OTRAS películas (comprobados el 7/11/2026 por oEmbed de Spotify y por
-- music.youtube.com), elegidos sólo para probar que cada botón abre la
-- plataforma correcta. NO son datos editoriales ni están verificados para estos
-- títulos. Excepción: `a8` lleva un `OLAK5uy_` INVENTADO (formato válido, no
-- existe), para ver el botón con un id que la plataforma no resuelve. Las fuentes
-- son dominios de ejemplo.
do $$
begin
  if current_setting('yump.prueba_descartable', true) is distinct from 'si' then
    raise exception 'fixtures-cp2.sql sólo corre en una base descartable (yump.prueba_descartable=si)';
  end if;
end;
$$;

begin;

-- Requiere la 024 (canciones e ids de artistas). `destacadas` y `mapa` son sólo
-- columnas de esta tabla temporal: los títulos pasan a `musica_canciones`.
create temporary table f (
  clave text, titulo text, edicion text, clase text, artistas text[], anio smallint,
  destacadas text[], spotify text, youtube text, mapa jsonb default '{}'
) on commit drop;

insert into f values
  -- i1: álbum REAL de referencia para la ficha de Interestelar. Título, edición,
  -- artista y canciones son los publicados; el id de YouTube Music se comprobó el
  -- 10/11/2026 en music.youtube.com («Interstellar (Original Motion Picture
  -- Soundtrack) [Expanded Edition]», Album • Hans Zimmer). NO tiene id de Spotify
  -- porque no se pudo comprobar uno, y no se inventa. Tres canciones (el tope
  -- editorial del catálogo inicial), con su id de YouTube Music REAL (ver abajo).
  -- Hans Zimmer = persona 947 de TMDB (su ficha en Yump). Sigue siendo un FIXTURE:
  -- no pasó la verificación editorial (dos fuentes, dos revisiones) del CP3.
  ('i1', 'Interstellar (Original Motion Picture Soundtrack)', 'Expanded Edition', 'score', array['Hans Zimmer'], 2020,
   array['Cornfield Chase', 'Dust', 'Day One'],
   null, 'OLAK5uy_mDWtgeNF9LzujhjNi5DFcX-Lld0_ZMr_s', '{"Hans Zimmer": 947}'),
  ('a1', 'Álbum de prueba: música original', null, 'score', array['Compositor de prueba'], 2014,
   array['Tema uno (prueba)', 'Tema dos (prueba)', 'Tema tres (prueba)', 'Tema cuatro (prueba)', 'Tema cinco (prueba)'],
   '56k8ay5oE5apR61WIeE4wQ', 'OLAK5uy_nRPEHguh4jfQ7EDMCmZdS_lw9fqRSTT80', '{}'),
  ('a2', 'Álbum de prueba: canciones', null, 'canciones', array['Intérprete A', 'Intérprete B', 'Intérprete C'], 1999,
   '{}', '5zaVq7C2Fb9ydqg1SU9qFy', null, '{}'),
  -- a3: dos artistas con ids DISTINTOS (personas reales de TMDB: 947 Hans Zimmer,
  -- 137427 Denis Villeneuve) y uno sin ficha, para probar la asociación por nombre.
  ('a3', 'Álbum de prueba: mixto', 'Edición de lujo', 'mixto', array['Denis Villeneuve', 'Artista sin ficha (prueba)', 'Hans Zimmer'], 2001,
   array['Canción con un nombre bastante largo para ver cómo se corta en pantallas angostas (prueba)'],
   null, 'MPREb_7hJCzLXtQWR', '{"Hans Zimmer": 947, "Denis Villeneuve": 137427}'),
  ('a4', 'Álbum de prueba inspirado en la película, con un título largo que ocupa dos líneas', null, 'canciones',
   array['Varios artistas'], 2020, array['Una (prueba)', 'Dos (prueba)'], '69RZR37WFgxDDdfxAPz9pk', null, '{}'),
  ('a5', 'Álbum de prueba: sólo YouTube no admitido', null, 'score', array['Compositor B'], null,
   '{}', null, 'PL4BDLy6aKxBAxpXqaCQSImgxZCddRMuf1', '{}'),
  ('a6', 'Álbum de prueba: temporada 1', null, 'score', array['Compositora de la serie'], 2019,
   array['Apertura (prueba)'], '6wq9kAqHk0ZiDlx2HOYfbr', null, '{}'),
  ('a7', 'Álbum de prueba: temporada 2', null, 'canciones', array['Varios artistas'], 2021,
   '{}', '0UEjqUzQF4KqERXFPQbvSB', null, '{}'),
  ('a8', 'Álbum de prueba: cuarto', null, 'score', array['Otro compositor'], 2010,
   '{}', null, 'OLAK5uy_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', '{}');

create temporary table ids (clave text, id uuid) on commit drop;

with nuevos as (
  insert into public.musica_albumes
    (titulo, edicion, clase, artistas, artistas_tmdb, anio,
     spotify_album_id, spotify_verificado_en, youtube_music_id, youtube_verificado_en,
     estado, fuentes, primera_revision_en, segunda_revision_en, notas)
  select titulo, edicion, clase, artistas, mapa, anio,
         spotify, case when spotify is not null then current_date end,
         youtube, case when youtube is not null then current_date end,
         'verificado', array['https://fuente-uno.example/x', 'https://fuente-dos.example/y'],
         now() - interval '2 days', now() - interval '1 day', 'FIXTURE CP2 ' || clave || ': dato de prueba local'
  from f
  returning id, titulo
)
insert into ids select f.clave, n.id from nuevos n join f using (titulo);

-- Canciones: los títulos de `destacadas`, en orden, sin ids…
insert into public.musica_canciones (album_id, posicion, titulo)
select ids.id, d.n, d.t from f join ids using (clave) cross join lateral unnest(f.destacadas) with ordinality d(t, n);

-- …y los ids de canción, con fecha de verificación (sólo así la RPC los expone).
-- i1: los tres son el audio oficial («Hans Zimmer - Topic») de esas canciones,
-- comprobados el 10/11/2026 por oEmbed de YouTube. Sin Spotify (no comprobado).
-- a1: ids REALES de OTRAS canciones, sólo para ver los botones: «Night on Arrakis»
-- (Dune, Spotify) y «Cornfield Chase» (YouTube Music). No corresponden a los títulos.
update public.musica_canciones c set youtube_video_id = v.yt, youtube_verificado_en = current_date,
       spotify_track_id = v.sp, spotify_verificado_en = case when v.sp is not null then current_date end
  from (values
    ('i1', 1, '7GlsxNI4LVI', null), ('i1', 2, 'iSQcqtKY1cA', null), ('i1', 3, 'UgkvcWx8oXw', null),
    ('a1', 1, '7GlsxNI4LVI', '0ggw2MNONhaQ8VAfEq7n2R')
  ) as v(clave, posicion, yt, sp)
  join ids using (clave)
 where c.album_id = ids.id and c.posicion = v.posicion;
-- a1 posición 2: sólo Spotify; posición 3: un id de YouTube SIN verificar (no debe verse).
update public.musica_canciones c set spotify_track_id = '0ggw2MNONhaQ8VAfEq7n2R', spotify_verificado_en = current_date
  from ids where ids.clave = 'a1' and c.album_id = ids.id and c.posicion = 2;
update public.musica_canciones c set youtube_video_id = 'FqlpJUvC15E'
  from ids where ids.clave = 'a1' and c.album_id = ids.id and c.posicion = 3;

insert into public.musica_titulos (tmdb_id, tipo, temporada, album_id, relacion, orden, publicado)
select v.tmdb_id, v.tipo, v.temporada, ids.id, v.relacion, v.orden, true
from (values
  -- 900001: sin álbumes (no se inserta nada)
  -- Interestelar: el escenario (revision-cp2.mjs --escenario) decide cuáles se publican.
  (157336, 'movie', null::smallint, 'i1', 'oficial', 0),
  (157336, 'movie', null, 'a1', 'oficial', 1),
  (157336, 'movie', null, 'a3', 'oficial', 2),
  (157336, 'movie', null, 'a4', 'inspirado', 3),
  (900002, 'movie', null, 'a2', 'oficial', 0),
  (900002, 'movie', null, 'a3', 'oficial', 1),
  (900003, 'movie', null, 'a1', 'oficial', 0),
  (900003, 'movie', null, 'a3', 'oficial', 1),
  (900003, 'movie', null, 'a4', 'inspirado', 2),
  (900003, 'movie', null, 'a8', 'oficial', 3),
  (900004, 'tv', 1::smallint, 'a6', 'oficial', 0),
  (900004, 'tv', 2::smallint, 'a7', 'oficial', 1),
  (900004, 'tv', null, 'a2', 'inspirado', 2),
  (900005, 'movie', null, 'a5', 'oficial', 0)
) as v(tmdb_id, tipo, temporada, clave, relacion, orden)
join ids using (clave);

commit;
