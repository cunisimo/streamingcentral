-- Verificación REAL de 024_musica_canciones.sql. No es una migración.
--
-- 🔴 NO CORRERLO EN PRODUCCIÓN. Crea filas ficticias, incluso en `auth.users`, dentro
-- de una transacción que termina en ROLLBACK. Se niega a correr sin la marca de abajo,
-- que coloca `scripts/su-musica/probar-024.mjs` después de comprobar que la base es
-- la descartable, y sin la 024 aplicada.
--
-- Prueba con los roles reales (`anon`, `authenticated`) y con la `is_admin_mfa()`
-- real de la 007. La prueba por HTTP está en `scripts/su-musica/probar-024.mjs`.

begin;

do $$
begin
  if current_setting('yump.prueba_descartable', true) is distinct from 'si' then
    raise exception 'Solo para una base descartable. Usar scripts/su-musica/probar-024.mjs';
  end if;
  if to_regclass('public.musica_canciones') is null then
    raise exception 'La 024 no está aplicada';
  end if;
  if exists (select 1 from public.musica_albumes) or exists (select 1 from public.musica_canciones) then
    raise exception 'Las tablas de música no están vacías: esta no es una base recién migrada';
  end if;
end;
$$;

create temp table resultados (n serial, ok boolean, caso text);
grant all on resultados to public;

create function pg_temp.caso(p_caso text, p_ok boolean) returns void language sql as $$
  insert into resultados (ok, caso) values (coalesce(p_ok, false), p_caso);
$$;

-- Ejecuta un comando con un rol y claims reales, y deshace siempre sus efectos.
create function pg_temp.correr(
  p_rol text, p_uid uuid, p_aal text, p_sql text, out estado text, out filas bigint
) language plpgsql as $$
begin
  begin
    perform set_config('request.jwt.claims',
      coalesce(jsonb_build_object('sub', p_uid, 'role', p_rol, 'aal', p_aal)::text, ''), true);
    perform set_config('role', p_rol, true);
    execute p_sql;
    get diagnostics filas = row_count;
    estado := '00000';
    raise exception using errcode = 'YU001';
  exception
    when sqlstate 'YU001' then null;
    when others then estado := sqlstate; filas := 0;
  end;
end;
$$;

create function pg_temp.leer(
  p_rol text, p_uid uuid, p_aal text, p_sql text, out estado text, out datos jsonb
) language plpgsql as $$
begin
  begin
    perform set_config('request.jwt.claims',
      coalesce(jsonb_build_object('sub', p_uid, 'role', p_rol, 'aal', p_aal)::text, ''), true);
    perform set_config('role', p_rol, true);
    execute 'select coalesce(jsonb_agg(x), ''[]''::jsonb) from (' || p_sql || ') x' into datos;
    estado := '00000';
    raise exception using errcode = 'YU001';
  exception
    when sqlstate 'YU001' then null;
    when others then estado := sqlstate;
  end;
end;
$$;

create function pg_temp.rechaza(p_sql text, p_estado text default '23514') returns boolean language plpgsql as $$
declare e text;
begin
  select estado into e from pg_temp.correr('postgres', null, null, p_sql);
  return e = p_estado;
end;
$$;

create function pg_temp.acepta(p_sql text) returns boolean language plpgsql as $$
declare e text;
begin
  select estado into e from pg_temp.correr('postgres', null, null, p_sql);
  return e = '00000';
end;
$$;

do $$
declare
  u_comun    uuid := '00000000-0000-4000-8000-000000000001';
  u_admin    uuid := '00000000-0000-4000-8000-000000000002';
  u_admin_1f uuid := '00000000-0000-4000-8000-000000000003';
  a_ok   uuid := '00000000-0000-4000-9000-000000000001';
  a_vac  uuid := '00000000-0000-4000-9000-000000000002';
  a_bor  uuid := '00000000-0000-4000-9000-000000000003';
  f2  text := '{https://musicbrainz.org/x,https://www.wikidata.org/wiki/Q1}';
  sp_alb text := repeat('a', 22);
  sp_alb2 text := repeat('d', 22);
  sp1 text := '0ggw2MNONhaQ8VAfEq7n2R';   -- forma de id de pista (22 base62)
  sp3 text := repeat('c', 22);
  yt1 text := '7GlsxNI4LVI';              -- forma de id de video (11)
  yt2 text := 'FqlpJUvC15E';
  r record;
  j jsonb;
  c jsonb;
begin
  -- Fixtures ----------------------------------------------------------------
  insert into auth.users (id, email, aud, role, instance_id, created_at, updated_at)
  select x, x::text || '@prueba.invalid', 'authenticated', 'authenticated',
         '00000000-0000-0000-0000-000000000000', now(), now()
    from unnest(array[u_comun, u_admin, u_admin_1f]) x;
  insert into public.profiles (id) select x from unnest(array[u_comun, u_admin, u_admin_1f]) x
    on conflict (id) do nothing;
  update public.profiles set is_admin = true where id in (u_admin, u_admin_1f);
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), u_admin, 'a', 'totp', 'verified', now(), now()),
         (gen_random_uuid(), u_admin, 'b', 'totp', 'verified', now(), now()),
         (gen_random_uuid(), u_admin_1f, 'a', 'totp', 'verified', now(), now());

  insert into public.musica_albumes
    (id, titulo, clase, artistas, artistas_tmdb, anio, spotify_album_id, spotify_verificado_en,
     estado, fuentes, primera_revision_en, segunda_revision_en, notas)
  values
    (a_ok, 'Interstellar OST', 'score', '{Hans Zimmer,Artista Sin Ficha}', '{"Hans Zimmer": 947}', 2014,
     sp_alb, '2026-11-02', 'verificado', f2::text[], '2026-11-01', '2026-11-02', 'NOTA_SECRETA'),
    (a_vac, 'Sin canciones', 'canciones', '{Varios}', '{}', 2000,
     sp_alb2, '2026-11-02', 'verificado', f2::text[], '2026-11-01', '2026-11-02', null);
  insert into public.musica_albumes (id, titulo, clase, artistas) values (a_bor, 'Borrador', 'score', '{X}');

  insert into public.musica_titulos (tmdb_id, tipo, album_id, publicado, orden) values
    (100, 'movie', a_ok, true, 0), (100, 'movie', a_vac, true, 1),
    (300, 'movie', a_bor, false, 0);

  -- Canciones cargadas FUERA de orden: la RPC tiene que devolverlas por posición.
  insert into public.musica_canciones (album_id, posicion, titulo, spotify_track_id, spotify_verificado_en, youtube_video_id, youtube_verificado_en)
  values
    (a_ok, 3, 'Tercera (sin ningún id)', null, null, null, null),
    (a_ok, 1, 'Cornfield Chase', sp1, '2026-11-10', yt1, '2026-11-10'),
    (a_ok, 2, 'Sólo YouTube', null, null, yt2, '2026-11-10'),
    (a_ok, 4, 'Id SIN verificar', sp3, null, null, null);

  -- 1. Acceso público a la tabla nueva ----------------------------------------
  select * into r from pg_temp.correr('anon', null, null, 'select * from public.musica_canciones');
  perform pg_temp.caso('anon no lee musica_canciones (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, format($s$insert into public.musica_canciones (album_id, posicion, titulo) values (%L, 5, 'x')$s$, a_ok));
  perform pg_temp.caso('anon no inserta canciones (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'update public.musica_canciones set titulo = ''x''');
  perform pg_temp.caso('anon no modifica canciones (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'delete from public.musica_canciones');
  perform pg_temp.caso('anon no elimina canciones (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'truncate public.musica_canciones');
  perform pg_temp.caso('anon no vacía canciones (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'select public.musica_artistas_tmdb_validos(''{}'', ''{}'')');
  perform pg_temp.caso('anon no ejecuta el validador de artistas (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'update public.musica_albumes set artistas_tmdb = ''{}''');
  perform pg_temp.caso('anon no modifica artistas_tmdb (42501)', r.estado = '42501');

  -- 2. Usuario común y admins incompletos --------------------------------------
  select * into r from pg_temp.leer('authenticated', u_comun, 'aal1', 'select * from public.musica_canciones');
  perform pg_temp.caso('usuario común: 0 canciones visibles', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.correr('authenticated', u_comun, 'aal1', format($s$insert into public.musica_canciones (album_id, posicion, titulo) values (%L, 5, 'x')$s$, a_ok));
  perform pg_temp.caso('usuario común no inserta (RLS 42501)', r.estado = '42501');
  select * into r from pg_temp.correr('authenticated', u_comun, 'aal1', 'update public.musica_canciones set titulo = ''x''');
  perform pg_temp.caso('usuario común no modifica (0 filas)', r.estado = '00000' and r.filas = 0);
  select * into r from pg_temp.correr('authenticated', u_comun, 'aal1', 'delete from public.musica_canciones');
  perform pg_temp.caso('usuario común no elimina (0 filas)', r.estado = '00000' and r.filas = 0);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal1', format($s$insert into public.musica_canciones (album_id, posicion, titulo) values (%L, 5, 'x')$s$, a_ok));
  perform pg_temp.caso('admin sin aal2 no inserta (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('authenticated', u_admin_1f, 'aal2', format($s$insert into public.musica_canciones (album_id, posicion, titulo) values (%L, 5, 'x')$s$, a_ok));
  perform pg_temp.caso('admin con un solo factor no inserta (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('authenticated', u_comun, 'aal1', 'truncate public.musica_canciones');
  perform pg_temp.caso('authenticated no vacía canciones (42501)', r.estado = '42501');

  -- 3. Admin con MFA -----------------------------------------------------------
  select * into r from pg_temp.leer('authenticated', u_admin, 'aal2', 'select titulo from public.musica_canciones order by posicion');
  perform pg_temp.caso('admin con MFA lee las canciones', r.estado = '00000' and jsonb_array_length(r.datos) = 4);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal2', format($s$insert into public.musica_canciones (album_id, posicion, titulo, spotify_track_id, spotify_verificado_en) values (%L, 5, 'Quinta', %L, '2026-11-10')$s$, a_ok, repeat('e', 22)));
  perform pg_temp.caso('admin con MFA inserta la quinta canción', r.estado = '00000' and r.filas = 1);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal2', format($s$update public.musica_canciones set titulo = 'Tercera editada' where album_id = %L and posicion = 3$s$, a_ok));
  perform pg_temp.caso('admin con MFA modifica', r.estado = '00000' and r.filas = 1);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal2', format($s$delete from public.musica_canciones where album_id = %L and posicion = 3$s$, a_ok));
  perform pg_temp.caso('admin con MFA elimina', r.estado = '00000' and r.filas = 1);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal2', format($s$update public.musica_albumes set artistas_tmdb = '{"Artista Sin Ficha": 12345, "Hans Zimmer": 947}' where id = %L$s$, a_ok));
  perform pg_temp.caso('admin con MFA carga ids de artistas (el CHECK corre con su permiso)', r.estado = '00000' and r.filas = 1);

  -- 4. Integridad de las canciones ---------------------------------------------
  perform pg_temp.caso('posición 0 rechazada', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo) values (%L, 0, 'x')$s$, a_vac)));
  perform pg_temp.caso('posición 6 rechazada: no entra una sexta canción', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo) values (%L, 6, 'x')$s$, a_ok)));
  perform pg_temp.caso('posición repetida en el álbum rechazada (23505)', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo) values (%L, 1, 'x')$s$, a_ok), '23505'));
  perform pg_temp.caso('la misma posición en OTRO álbum se acepta', pg_temp.acepta(format($s$insert into public.musica_canciones (album_id, posicion, titulo) values (%L, 1, 'x')$s$, a_vac)));
  perform pg_temp.caso('título vacío rechazado', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo) values (%L, 2, '   ')$s$, a_vac)));
  perform pg_temp.caso('álbum inexistente rechazado (23503)', pg_temp.rechaza($s$insert into public.musica_canciones (album_id, posicion, titulo) values ('00000000-0000-4000-9000-0000000000ff', 1, 'x')$s$, '23503'));
  perform pg_temp.caso('Spotify: URL rechazada', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, spotify_track_id) values (%L, 2, 'x', 'https://open.spotify.com/track/0ggw2MNONhaQ8VAfEq7n2R')$s$, a_vac)));
  perform pg_temp.caso('Spotify: 21 caracteres rechazado', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, spotify_track_id) values (%L, 2, 'x', %L)$s$, a_vac, repeat('a', 21))));
  perform pg_temp.caso('Spotify: URI spotify:track: rechazada', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, spotify_track_id) values (%L, 2, 'x', 'spotify:track:0ggw2MNONhaQ8VAfEq7n2R')$s$, a_vac)));
  perform pg_temp.caso('Spotify: con ?si= rechazado', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, spotify_track_id) values (%L, 2, 'x', '0ggw2MNONhaQ8VAfEq7n2R?si=1')$s$, a_vac)));
  perform pg_temp.caso('YouTube: 12 caracteres rechazado', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, youtube_video_id) values (%L, 2, 'x', '7GlsxNI4LVIx')$s$, a_vac)));
  perform pg_temp.caso('YouTube: URL rechazada', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, youtube_video_id) values (%L, 2, 'x', 'https://youtu.be/7GlsxNI4LVI')$s$, a_vac)));
  perform pg_temp.caso('YouTube: id de álbum (OLAK5uy_) rechazado', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, youtube_video_id) values (%L, 2, 'x', 'OLAK5uy_nRPEHguh4jfQ7EDMCmZdS_lw9fqRSTT80')$s$, a_vac)));
  perform pg_temp.caso('YouTube: con &list= rechazado', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, youtube_video_id) values (%L, 2, 'x', '7GlsxNI4LVI&list=x')$s$, a_vac)));
  perform pg_temp.caso('fecha de Spotify sin id rechazada', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, spotify_verificado_en) values (%L, 2, 'x', '2026-11-10')$s$, a_vac)));
  perform pg_temp.caso('fecha de YouTube sin id rechazada', pg_temp.rechaza(format($s$insert into public.musica_canciones (album_id, posicion, titulo, youtube_verificado_en) values (%L, 2, 'x', '2026-11-10')$s$, a_vac)));
  perform pg_temp.caso('canción con id pero sin verificar se acepta (queda pendiente)', pg_temp.acepta(format($s$insert into public.musica_canciones (album_id, posicion, titulo, youtube_video_id) values (%L, 2, 'x', %L)$s$, a_vac, yt1)));

  -- 5. Integridad de artistas_tmdb ---------------------------------------------
  perform pg_temp.caso('artistas: varios con ids distintos se aceptan', pg_temp.acepta(format($s$update public.musica_albumes set artistas = '{A,B,C}', artistas_tmdb = '{"A": 1, "C": 3}' where id = %L$s$, a_vac)));
  perform pg_temp.caso('artistas: clave que no está en artistas rechazada', pg_temp.rechaza(format($s$update public.musica_albumes set artistas_tmdb = '{"Otro": 1}' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: renombrar sin actualizar el mapa se rechaza', pg_temp.rechaza(format($s$update public.musica_albumes set artistas = '{H. Zimmer,Artista Sin Ficha}' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: reordenar NO cambia la asociación (es por nombre)', pg_temp.acepta(format($s$update public.musica_albumes set artistas = '{Artista Sin Ficha,Hans Zimmer}' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: id como texto rechazado', pg_temp.rechaza(format($s$update public.musica_albumes set artistas_tmdb = '{"Hans Zimmer": "947"}' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: id 0 rechazado', pg_temp.rechaza(format($s$update public.musica_albumes set artistas_tmdb = '{"Hans Zimmer": 0}' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: id negativo rechazado', pg_temp.rechaza(format($s$update public.musica_albumes set artistas_tmdb = '{"Hans Zimmer": -947}' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: id decimal rechazado', pg_temp.rechaza(format($s$update public.musica_albumes set artistas_tmdb = '{"Hans Zimmer": 9.5}' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: id fuera de 32 bits rechazado', pg_temp.rechaza(format($s$update public.musica_albumes set artistas_tmdb = '{"Hans Zimmer": 2147483648}' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: id null rechazado', pg_temp.rechaza(format($s$update public.musica_albumes set artistas_tmdb = '{"Hans Zimmer": null}' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: un arreglo en vez de objeto rechazado', pg_temp.rechaza(format($s$update public.musica_albumes set artistas_tmdb = '[947]' where id = %L$s$, a_ok)));
  perform pg_temp.caso('artistas: NULL rechazado (23502)', pg_temp.rechaza(format($s$update public.musica_albumes set artistas_tmdb = null where id = %L$s$, a_ok), '23502'));
  perform pg_temp.caso('artistas: un álbum nuevo arranca con mapa vacío', pg_temp.acepta($s$insert into public.musica_albumes (titulo, clase, artistas) values ('Nuevo', 'score', '{Y}')$s$));

  -- 6. La RPC nueva -------------------------------------------------------------
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(100, ''movie'')');
  perform pg_temp.caso('anon ejecuta la RPC', r.estado = '00000');
  j := r.datos;
  perform pg_temp.caso('RPC: dos álbumes, en orden', jsonb_array_length(j) = 2 and j->0->>'titulo' = 'Interstellar OST' and j->1->>'titulo' = 'Sin canciones');
  perform pg_temp.caso('RPC: columnas exactas, sin campos internos ni destacadas',
    (select array_agg(k order by k) from jsonb_object_keys(j->0) k)
      = array['anio','artistas','artistas_tmdb','canciones','clase','edicion','relacion','spotify_album_id','temporada','titulo','youtube_music_id']);
  perform pg_temp.caso('RPC: el texto interno no aparece', j::text not like '%NOTA_SECRETA%' and j::text not like '%musicbrainz%' and j::text not like '%2026-11-01%');
  perform pg_temp.caso('RPC: artistas_tmdb viaja como mapa por nombre', (j->0->'artistas_tmdb'->>'Hans Zimmer')::int = 947 and not (j->0->'artistas_tmdb' ? 'Artista Sin Ficha'));
  c := j->0->'canciones';
  perform pg_temp.caso('RPC: canciones en orden editorial (1, 2, 3, 4), aunque se cargaron desordenadas',
    jsonb_array_length(c) = 4 and c->0->>'titulo' = 'Cornfield Chase' and c->1->>'titulo' = 'Sólo YouTube'
    and c->2->>'titulo' = 'Tercera (sin ningún id)' and c->3->>'titulo' = 'Id SIN verificar');
  perform pg_temp.caso('RPC: canción con las dos plataformas verificadas', c->0->>'spotify_track_id' = sp1 and c->0->>'youtube_video_id' = yt1);
  perform pg_temp.caso('RPC: canción con una sola plataforma', c->1->'spotify_track_id' = 'null'::jsonb and c->1->>'youtube_video_id' = yt2);
  perform pg_temp.caso('RPC: canción sin plataformas', c->2->'spotify_track_id' = 'null'::jsonb and c->2->'youtube_video_id' = 'null'::jsonb);
  perform pg_temp.caso('RPC: un id SIN verificar NO se expone', c->3->'spotify_track_id' = 'null'::jsonb and c::text not like '%' || sp3 || '%');
  perform pg_temp.caso('RPC: canciones sólo con título e ids (sin fechas ni ids internos)',
    (select array_agg(k order by k) from jsonb_object_keys(c->0) k) = array['spotify_track_id','titulo','youtube_video_id']
    and c::text not like '%2026-11-10%');
  perform pg_temp.caso('RPC: álbum sin canciones → []', j->1->'canciones' = '[]'::jsonb);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(300, ''movie'')');
  perform pg_temp.caso('RPC: borrador sin publicar no aparece', jsonb_array_length(r.datos) = 0);
  -- Cinco canciones (los `acepta` de arriba se deshicieron: el álbum está vacío)
  insert into public.musica_canciones (album_id, posicion, titulo) select a_vac, g, 'C' || g from generate_series(1, 5) g;
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(100, ''movie'')');
  perform pg_temp.caso('RPC: un álbum con 5 canciones devuelve las 5, en orden',
    jsonb_array_length(r.datos->1->'canciones') = 5 and r.datos->1->'canciones'->4->>'titulo' = 'C5');
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(-1, ''movie'')');
  perform pg_temp.caso('RPC: ID inválido, cero filas sin error', r.estado = '00000' and jsonb_array_length(r.datos) = 0);

  -- 7. Borrar un álbum borra sus canciones (y no las de otros) ------------------
  insert into public.musica_albumes (id, titulo, clase, artistas) values ('00000000-0000-4000-9000-0000000000aa', 'Nuevo con canción', 'score', '{Y}');
  insert into public.musica_canciones (album_id, posicion, titulo) values ('00000000-0000-4000-9000-0000000000aa', 1, 'Única');
  perform pg_temp.caso('borrar el álbum sin vínculos arrastra sus canciones', pg_temp.acepta($s$
    do $x$ begin
      delete from public.musica_albumes where id = '00000000-0000-4000-9000-0000000000aa';
      if exists (select 1 from public.musica_canciones where album_id = '00000000-0000-4000-9000-0000000000aa') then
        raise exception 'quedaron canciones huérfanas';
      end if;
      if (select count(*) from public.musica_canciones) = 0 then
        raise exception 'se borraron canciones de otros álbumes';
      end if;
    end $x$
  $s$));
  perform pg_temp.caso('un álbum vinculado sigue sin poder borrarse (023: restrict)',
    pg_temp.rechaza(format($s$delete from public.musica_albumes where id = %L$s$, a_ok), '23503'));

  -- 8. Estado del esquema ---------------------------------------------------------
  perform pg_temp.caso('destacadas ya no existe', not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'musica_albumes' and column_name = 'destacadas'));
  perform pg_temp.caso('RLS activo y sin FORCE en musica_canciones',
    (select relrowsecurity and not relforcerowsecurity from pg_class where oid = 'public.musica_canciones'::regclass));
  perform pg_temp.caso('la RPC sigue siendo security definer con search_path vacío',
    (select prosecdef and proconfig = array['search_path=""'] from pg_proc where oid = 'public.musica_de_titulo(integer, text)'::regprocedure));
  perform pg_temp.caso('la RPC y las tablas tienen el mismo dueño',
    (select proowner from pg_proc where oid = 'public.musica_de_titulo(integer, text)'::regprocedure)
      = (select relowner from pg_class where oid = 'public.musica_canciones'::regclass));
end;
$$;

-- Resultado --------------------------------------------------------------------
select n, case when ok then 'OK' else 'FALLA' end as resultado, caso from resultados order by n;

do $$
declare total integer; fallas integer;
begin
  select count(*), count(*) filter (where not ok) into total, fallas from resultados;
  if fallas > 0 then
    raise exception 'VERIFICACION_FALLIDA % de % casos', fallas, total;
  end if;
  raise notice 'VERIFICACION_COMPLETA % casos', total;
end;
$$;

rollback;
