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

create temporary table f (
  clave text, titulo text, edicion text, clase text, artistas text[], anio smallint,
  destacadas text[], spotify text, youtube text
) on commit drop;

insert into f values
  -- i1: álbum REAL de referencia para la ficha de Interestelar. Título, edición,
  -- artista y canciones son los publicados; el id de YouTube Music se comprobó el
  -- 10/11/2026 en music.youtube.com («Interstellar (Original Motion Picture
  -- Soundtrack) [Expanded Edition]», Album • Hans Zimmer). NO tiene id de Spotify
  -- porque no se pudo comprobar uno, y no se inventa. Sigue siendo un FIXTURE: no
  -- pasó la verificación editorial (dos fuentes, dos revisiones) del CP3.
  ('i1', 'Interstellar (Original Motion Picture Soundtrack)', 'Expanded Edition', 'score', array['Hans Zimmer'], 2020,
   array['Cornfield Chase', 'Dust', 'Day One', 'Stay', 'No Time for Caution'],
   null, 'OLAK5uy_mDWtgeNF9LzujhjNi5DFcX-Lld0_ZMr_s'),
  ('a1', 'Álbum de prueba: música original', null, 'score', array['Compositor de prueba'], 2014,
   array['Tema uno (prueba)', 'Tema dos (prueba)', 'Tema tres (prueba)', 'Tema cuatro (prueba)', 'Tema cinco (prueba)'],
   '56k8ay5oE5apR61WIeE4wQ', 'OLAK5uy_nRPEHguh4jfQ7EDMCmZdS_lw9fqRSTT80'),
  ('a2', 'Álbum de prueba: canciones', null, 'canciones', array['Intérprete A', 'Intérprete B', 'Intérprete C'], 1999,
   '{}', '5zaVq7C2Fb9ydqg1SU9qFy', null),
  ('a3', 'Álbum de prueba: mixto', 'Edición de lujo', 'mixto', array['Artista mixto'], 2001,
   array['Canción con un nombre bastante largo para ver cómo se corta en pantallas angostas (prueba)'],
   null, 'MPREb_7hJCzLXtQWR'),
  ('a4', 'Álbum de prueba inspirado en la película, con un título largo que ocupa dos líneas', null, 'canciones',
   array['Varios artistas'], 2020, array['Una (prueba)', 'Dos (prueba)'], '69RZR37WFgxDDdfxAPz9pk', null),
  ('a5', 'Álbum de prueba: sólo YouTube no admitido', null, 'score', array['Compositor B'], null,
   '{}', null, 'PL4BDLy6aKxBAxpXqaCQSImgxZCddRMuf1'),
  ('a6', 'Álbum de prueba: temporada 1', null, 'score', array['Compositora de la serie'], 2019,
   array['Apertura (prueba)'], '6wq9kAqHk0ZiDlx2HOYfbr', null),
  ('a7', 'Álbum de prueba: temporada 2', null, 'canciones', array['Varios artistas'], 2021,
   '{}', '0UEjqUzQF4KqERXFPQbvSB', null),
  ('a8', 'Álbum de prueba: cuarto', null, 'score', array['Otro compositor'], 2010,
   '{}', null, 'OLAK5uy_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');

create temporary table ids (clave text, id uuid) on commit drop;

with nuevos as (
  insert into public.musica_albumes
    (titulo, edicion, clase, artistas, anio, destacadas,
     spotify_album_id, spotify_verificado_en, youtube_music_id, youtube_verificado_en,
     estado, fuentes, primera_revision_en, segunda_revision_en, notas)
  select titulo, edicion, clase, artistas, anio, destacadas,
         spotify, case when spotify is not null then current_date end,
         youtube, case when youtube is not null then current_date end,
         'verificado', array['https://fuente-uno.example/x', 'https://fuente-dos.example/y'],
         now() - interval '2 days', now() - interval '1 day', 'FIXTURE CP2 ' || clave || ': dato de prueba local'
  from f
  returning id, titulo
)
insert into ids select f.clave, n.id from nuevos n join f using (titulo);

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
