-- Verificación REAL de 023_musica.sql. No es una migración.
--
-- 🔴 NO CORRERLO EN PRODUCCIÓN. Crea filas ficticias, incluso en `auth.users`, dentro
-- de una transacción que termina en ROLLBACK. Se niega a correr sin la marca de abajo,
-- que coloca `scripts/su-musica/probar-local.mjs` después de comprobar que la base
-- es la descartable.
--
-- Prueba con los roles reales (`anon`, `authenticated`) y con la `is_admin_mfa()`
-- real de la 007. La prueba por HTTP, con sesión y MFA reales, está en
-- `scripts/su-musica/pruebas-api-local.mjs`.

begin;

do $$
begin
  if current_setting('yump.prueba_descartable', true) is distinct from 'si' then
    raise exception 'Solo para una base descartable. Usar scripts/su-musica/probar-local.mjs';
  end if;
  if exists (select 1 from public.musica_albumes) or exists (select 1 from public.musica_titulos) then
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
-- Devuelve el SQLSTATE (00000 si anduvo) y las filas afectadas.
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

-- Igual, para leer: devuelve el resultado como JSON.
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

-- Intenta como postgres: true si Postgres rechazó el comando con ese código.
create function pg_temp.rechaza(p_sql text, p_estado text default '23514') returns boolean language plpgsql as $$
declare e text;
begin
  select estado into e from pg_temp.correr('postgres', null, null, p_sql);
  return e = p_estado;
end;
$$;

do $$
declare
  u_comun    uuid := '00000000-0000-4000-8000-000000000001';
  u_admin    uuid := '00000000-0000-4000-8000-000000000002';
  u_admin_1f uuid := '00000000-0000-4000-8000-000000000003';
  a_ok   uuid := '00000000-0000-4000-9000-000000000001';
  a_ok2  uuid := '00000000-0000-4000-9000-000000000002';
  a_bor  uuid := '00000000-0000-4000-9000-000000000003';
  a_ret  uuid := '00000000-0000-4000-9000-000000000004';
  sp1 text := repeat('a', 22);
  sp2 text := repeat('b', 22);
  f2  text := '{https://musicbrainz.org/x,https://www.wikidata.org/wiki/Q1}';
  v   text;
  r record;
  j jsonb;
  i integer;
begin
  -- Fixtures ----------------------------------------------------------------
  insert into auth.users (id, email, aud, role, instance_id, created_at, updated_at)
  select x, x::text || '@prueba.invalid', 'authenticated', 'authenticated',
         '00000000-0000-0000-0000-000000000000', now(), now()
    from unnest(array[u_comun, u_admin, u_admin_1f]) x;
  -- El trigger de alta puede o no haber creado el perfil.
  insert into public.profiles (id) select x from unnest(array[u_comun, u_admin, u_admin_1f]) x
    on conflict (id) do nothing;
  update public.profiles set is_admin = true where id in (u_admin, u_admin_1f);
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), u_admin, 'a', 'totp', 'verified', now(), now()),
         (gen_random_uuid(), u_admin, 'b', 'totp', 'verified', now(), now()),
         (gen_random_uuid(), u_admin_1f, 'a', 'totp', 'verified', now(), now());

  insert into public.musica_albumes
    (id, titulo, edicion, clase, artistas, anio, destacadas, spotify_album_id, spotify_verificado_en,
     estado, fuentes, primera_revision_en, segunda_revision_en, notas)
  values
    (a_ok, 'Interstellar OST', 'Expanded', 'score', '{Hans Zimmer}', 2014, '{Cornfield Chase}', sp1, '2026-11-02',
     'verificado', f2::text[], '2026-11-01', '2026-11-02', 'NOTA_SECRETA');
  insert into public.musica_albumes (id, titulo, clase, artistas, spotify_album_id, spotify_verificado_en, estado, fuentes, primera_revision_en, segunda_revision_en)
  values (a_ok2, 'Otro', 'canciones', '{Varios}', sp2, '2026-11-02', 'verificado', f2::text[], '2026-11-01', '2026-11-02');
  insert into public.musica_albumes (id, titulo, clase, artistas, notas) values (a_bor, 'Borrador', 'score', '{X}', 'NOTA_SECRETA');
  insert into public.musica_albumes (id, titulo, clase, artistas, estado) values (a_ret, 'Retirado', 'score', '{X}', 'retirado');

  insert into public.musica_titulos (tmdb_id, tipo, album_id, publicado, orden) values
    (100, 'movie', a_ok, true, 0), (100, 'movie', a_ok2, true, 1),
    (200, 'movie', a_ok, true, 0),                     -- un álbum, varios títulos
    (300, 'movie', a_ok, false, 0),                    -- vínculo sin publicar
    (400, 'movie', a_bor, false, 0),
    (500, 'tv', a_ok2, true, 0);

  -- Acceso público ----------------------------------------------------------
  select * into r from pg_temp.correr('anon', null, null, 'select * from public.musica_albumes');
  perform pg_temp.caso('anon no lee musica_albumes (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'select * from public.musica_titulos');
  perform pg_temp.caso('anon no lee musica_titulos (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, $s$insert into public.musica_titulos (tmdb_id, tipo, album_id) values (1,'movie','$s$ || a_ok || $s$')$s$);
  perform pg_temp.caso('anon no inserta (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'update public.musica_albumes set titulo = ''x''');
  perform pg_temp.caso('anon no modifica (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'delete from public.musica_titulos');
  perform pg_temp.caso('anon no elimina (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'truncate public.musica_titulos');
  perform pg_temp.caso('anon no vacía la tabla (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('anon', null, null, 'select public.musica_cantidad_fuentes(''{}'')');
  perform pg_temp.caso('anon no ejecuta la función interna (42501)', r.estado = '42501');

  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(100, ''movie'')');
  perform pg_temp.caso('anon ejecuta la RPC', r.estado = '00000');
  j := r.datos;
  perform pg_temp.caso('RPC: película con varios álbumes devuelve 2, en orden',
    jsonb_array_length(j) = 2 and j->0->>'titulo' = 'Interstellar OST' and j->1->>'titulo' = 'Otro');
  perform pg_temp.caso('RPC: conserva edición y clase',
    j->0->>'edicion' = 'Expanded' and j->0->>'clase' = 'score');
  perform pg_temp.caso('RPC: columnas exactas, sin campos internos',
    (select array_agg(k order by k) from jsonb_object_keys(j->0) k)
      = array['anio','artistas','clase','destacadas','edicion','relacion','spotify_album_id','temporada','titulo','youtube_music_id']);
  perform pg_temp.caso('RPC: el texto interno no aparece en ningún valor',
    j::text not like '%NOTA_SECRETA%' and j::text not like '%musicbrainz%' and j::text not like '%2026-11-01%');

  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(200, ''movie'')');
  perform pg_temp.caso('Un álbum puede vincularse a varios títulos', jsonb_array_length(r.datos) = 1);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(300, ''movie'')');
  perform pg_temp.caso('RPC: vínculo sin publicar no aparece', jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(400, ''movie'')');
  perform pg_temp.caso('RPC: borrador no aparece', jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(500, ''tv'')');
  perform pg_temp.caso('RPC: admite series', jsonb_array_length(r.datos) = 1);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(500, ''movie'')');
  perform pg_temp.caso('RPC: distingue película de serie', jsonb_array_length(r.datos) = 0);

  -- Robustez de la RPC ------------------------------------------------------
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(999999, ''movie'')');
  perform pg_temp.caso('RPC: ID inexistente, cero filas sin error', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(-100, ''movie'')');
  perform pg_temp.caso('RPC: ID negativo, cero filas sin error', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(100, ''persona'')');
  perform pg_temp.caso('RPC: tipo inválido, cero filas sin error', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(null, ''movie'')');
  perform pg_temp.caso('RPC: ID nulo, cero filas', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(100, null)');
  perform pg_temp.caso('RPC: tipo nulo, cero filas', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(null, null)');
  perform pg_temp.caso('RPC: todo nulo no lista el catálogo', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('anon', null, null, $s$select * from public.musica_de_titulo(100, 'movie'' or 1=1--')$s$);
  perform pg_temp.caso('RPC: intento de inyección, cero filas', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('anon', null, null, $s$select * from public.musica_de_titulo(100, '%')$s$);
  perform pg_temp.caso('RPC: comodín, cero filas', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  perform pg_temp.caso('RPC: no aparece como volátil ni sin search_path',
    (select provolatile = 's' and prosecdef and proisstrict and proconfig = array['search_path=""']
       from pg_proc where oid = 'public.musica_de_titulo(integer, text)'::regprocedure));

  -- Límite máximo: 10 álbumes publicados, la RPC devuelve 8.
  for i in 1..10 loop
    with nuevo as (
      insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id, spotify_verificado_en, estado, fuentes, primera_revision_en, segunda_revision_en)
      values ('Lote ' || i, 'score', '{X}', 'L' || lpad(i::text, 21, '0'), '2026-11-02', 'verificado', f2::text[], '2026-11-01', '2026-11-02')
      returning id)
    insert into public.musica_titulos (tmdb_id, tipo, album_id, publicado) select 600, 'movie', id, true from nuevo;
  end loop;
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(600, ''movie'')');
  perform pg_temp.caso('RPC: límite de 8 filas', jsonb_array_length(r.datos) = 8);

  -- Retirar oculta en el acto, sin tocar los vínculos -----------------------
  update public.musica_albumes set estado = 'retirado' where id = a_ok2;
  select * into r from pg_temp.leer('anon', null, null, 'select * from public.musica_de_titulo(500, ''tv'')');
  perform pg_temp.caso('Retirar un álbum lo oculta aunque el vínculo siga publicado',
    jsonb_array_length(r.datos) = 0
    and (select publicado from public.musica_titulos where tmdb_id = 500));
  update public.musica_albumes set estado = 'verificado' where id = a_ok2;

  -- Usuario común -----------------------------------------------------------
  select * into r from pg_temp.leer('authenticated', u_comun, 'aal1', 'select * from public.musica_albumes');
  perform pg_temp.caso('Usuario común: 0 filas de musica_albumes', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.leer('authenticated', u_comun, 'aal1', 'select * from public.musica_titulos');
  perform pg_temp.caso('Usuario común: 0 filas de musica_titulos', r.estado = '00000' and jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.correr('authenticated', u_comun, 'aal1', $s$insert into public.musica_albumes (titulo, clase, artistas) values ('x','score','{x}')$s$);
  perform pg_temp.caso('Usuario común no inserta (42501)', r.estado = '42501');
  select * into r from pg_temp.correr('authenticated', u_comun, 'aal1', 'update public.musica_albumes set titulo = ''x''');
  perform pg_temp.caso('Usuario común no modifica (0 filas)', r.estado = '00000' and r.filas = 0);
  select * into r from pg_temp.correr('authenticated', u_comun, 'aal1', 'delete from public.musica_titulos');
  perform pg_temp.caso('Usuario común no elimina (0 filas)', r.estado = '00000' and r.filas = 0);
  select * into r from pg_temp.correr('authenticated', u_comun, 'aal1', 'truncate public.musica_titulos');
  perform pg_temp.caso('Usuario común no vacía la tabla (42501)', r.estado = '42501');
  select * into r from pg_temp.leer('authenticated', u_comun, 'aal1', 'select * from public.musica_de_titulo(100, ''movie'')');
  perform pg_temp.caso('Usuario común usa la RPC', r.estado = '00000' and jsonb_array_length(r.datos) = 2);

  -- Administradores incompletos ---------------------------------------------
  select * into r from pg_temp.leer('authenticated', u_admin, 'aal1', 'select * from public.musica_albumes');
  perform pg_temp.caso('Admin sin aal2: 0 filas', jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal1', $s$insert into public.musica_albumes (titulo, clase, artistas) values ('x','score','{x}')$s$);
  perform pg_temp.caso('Admin sin aal2 no inserta', r.estado = '42501');
  select * into r from pg_temp.leer('authenticated', u_admin_1f, 'aal2', 'select * from public.musica_albumes');
  perform pg_temp.caso('Admin con un solo factor: 0 filas', jsonb_array_length(r.datos) = 0);
  select * into r from pg_temp.correr('authenticated', u_comun, 'aal2', $s$insert into public.musica_albumes (titulo, clase, artistas) values ('x','score','{x}')$s$);
  perform pg_temp.caso('Usuario común con aal2 no inserta', r.estado = '42501');

  -- Administrador con MFA ---------------------------------------------------
  select * into r from pg_temp.leer('authenticated', u_admin, 'aal2', 'select notas from public.musica_albumes where notas is not null');
  perform pg_temp.caso('Admin con MFA lee campos internos', r.estado = '00000' and jsonb_array_length(r.datos) = 2);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal2', $s$insert into public.musica_albumes (titulo, clase, artistas) values ('x','score','{x}')$s$);
  perform pg_temp.caso('Admin con MFA inserta', r.estado = '00000' and r.filas = 1);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal2', format($s$update public.musica_titulos set publicado = false where album_id = %L$s$, a_ok));
  perform pg_temp.caso('Admin con MFA despublica', r.estado = '00000' and r.filas = 3);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal2', format($s$update public.musica_albumes set estado = 'retirado' where id = %L$s$, a_ok));
  perform pg_temp.caso('Admin con MFA retira un álbum', r.estado = '00000' and r.filas = 1);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal2', format($s$insert into public.musica_titulos (tmdb_id, tipo, album_id, publicado) values (700,'movie',%L,true)$s$, a_ok));
  perform pg_temp.caso('Admin con MFA publica un vínculo a un álbum verificado', r.estado = '00000' and r.filas = 1);
  select * into r from pg_temp.correr('authenticated', u_admin, 'aal2', format($s$delete from public.musica_albumes where id = %L$s$, a_ok));
  perform pg_temp.caso('Un álbum con vínculos no se puede borrar (23503)', r.estado = '23503');

  -- Validación de datos -----------------------------------------------------
  perform pg_temp.caso('Spotify: rechaza longitud incorrecta', pg_temp.rechaza($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id) values ('x','score','{x}','abc')$s$));
  perform pg_temp.caso('Spotify: rechaza una URL', pg_temp.rechaza($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id) values ('x','score','{x}','https://evil.example/aaaa')$s$));
  foreach v in array array[
    'https://evil.example/x', 'evil.example/playlist', 'PLabc123456&list=otro', 'PLabc123456?x=1',
    'PLabc123456#frag', 'PLabc 123456', 'PLabc/123456', 'PLabc%20123456', 'PLabc.123456', '-PLabc12345', 'corto', E'PLabc123456\nPLabc123456'
  ] loop
    perform pg_temp.caso('YouTube: rechaza ' || replace(v, E'\n', '\n'),
      pg_temp.rechaza(format($s$insert into public.musica_albumes (titulo, clase, artistas, youtube_music_id) values ('x','score','{x}',%L)$s$, v)));
  end loop;
  foreach v in array array['OLAK5uy_nRPEHguh4jfQ7EDMCmZdS_lw9fqRSTT80', 'PL4BDLy6aKxBAxpXqaCQSImgxZCddRMuf1', 'RDCLAK5uy_kOsYSBxoUGcH9CVrdvMrd037xXn9e9PKc', 'MPREb_7hJCzLXtQWR'] loop
    select * into r from pg_temp.correr('postgres', null, null, format($s$insert into public.musica_albumes (titulo, clase, artistas, youtube_music_id) values ('x','score','{x}',%L)$s$, v));
    perform pg_temp.caso('YouTube: admite ' || v, r.estado = '00000');
  end loop;
  perform pg_temp.caso('Rechaza clase inválida', pg_temp.rechaza($s$insert into public.musica_albumes (titulo, clase, artistas) values ('x','pop','{x}')$s$));
  perform pg_temp.caso('Rechaza estado inválido', pg_temp.rechaza($s$insert into public.musica_albumes (titulo, clase, artistas, estado) values ('x','score','{x}','publicado')$s$));
  perform pg_temp.caso('Rechaza tipo inválido', pg_temp.rechaza(format($s$insert into public.musica_titulos (tmdb_id, tipo, album_id) values (1,'persona',%L)$s$, a_ok)));
  perform pg_temp.caso('Rechaza relación inválida', pg_temp.rechaza(format($s$insert into public.musica_titulos (tmdb_id, tipo, album_id, relacion) values (1,'movie',%L,'cover')$s$, a_ok)));
  perform pg_temp.caso('Rechaza TMDB ID negativo', pg_temp.rechaza(format($s$insert into public.musica_titulos (tmdb_id, tipo, album_id) values (-1,'movie',%L)$s$, a_ok)));
  perform pg_temp.caso('Rechaza temporada en película', pg_temp.rechaza(format($s$insert into public.musica_titulos (tmdb_id, tipo, album_id, temporada) values (1,'movie',%L,1)$s$, a_ok)));
  perform pg_temp.caso('Rechaza 6 canciones destacadas', pg_temp.rechaza($s$insert into public.musica_albumes (titulo, clase, artistas, destacadas) values ('x','score','{x}','{a,b,c,d,e,f}')$s$));
  select * into r from pg_temp.correr('postgres', null, null, $s$insert into public.musica_albumes (titulo, clase, artistas, destacadas) values ('x','score','{x}','{a,b,c,d,e}')$s$);
  perform pg_temp.caso('Admite 5 canciones destacadas', r.estado = '00000');
  perform pg_temp.caso('Rechaza álbum sin artistas', pg_temp.rechaza($s$insert into public.musica_albumes (titulo, clase, artistas) values ('x','score','{}')$s$));
  perform pg_temp.caso('Rechaza fecha de verificación sin ID', pg_temp.rechaza($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_verificado_en) values ('x','score','{x}','2026-11-01')$s$));

  -- Verificación editorial: se parte de un álbum correcto y se rompe una condición.
  perform pg_temp.caso('Verificado: rechaza una sola fuente', pg_temp.rechaza(format($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id, spotify_verificado_en, estado, fuentes, primera_revision_en, segunda_revision_en) values ('x','score','{x}',%L,'2026-11-02','verificado','{https://musicbrainz.org/x}','2026-11-01','2026-11-02')$s$, repeat('c',22))));
  perform pg_temp.caso('Verificado: rechaza dos URL del mismo dominio', pg_temp.rechaza(format($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id, spotify_verificado_en, estado, fuentes, primera_revision_en, segunda_revision_en) values ('x','score','{x}',%L,'2026-11-02','verificado','{https://en.wikipedia.org/a,https://es.wikipedia.org/b}','2026-11-01','2026-11-02')$s$, repeat('c',22))));
  perform pg_temp.caso('Fuentes: rechaza algo que no es https', pg_temp.rechaza($s$insert into public.musica_albumes (titulo, clase, artistas, fuentes) values ('x','score','{x}','{http://musicbrainz.org/x}')$s$));
  perform pg_temp.caso('Fuentes: rechaza texto libre', pg_temp.rechaza($s$insert into public.musica_albumes (titulo, clase, artistas, fuentes) values ('x','score','{x}','{"lo vi en internet"}')$s$));
  perform pg_temp.caso('Verificado: rechaza sin segunda revisión', pg_temp.rechaza(format($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id, spotify_verificado_en, estado, fuentes, primera_revision_en) values ('x','score','{x}',%L,'2026-11-02','verificado',%L,'2026-11-01')$s$, repeat('c',22), f2)));
  perform pg_temp.caso('Verificado: rechaza sin ninguna revisión', pg_temp.rechaza(format($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id, spotify_verificado_en, estado, fuentes) values ('x','score','{x}',%L,'2026-11-02','verificado',%L)$s$, repeat('c',22), f2)));
  perform pg_temp.caso('Verificado: rechaza segunda revisión anterior a la primera', pg_temp.rechaza(format($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id, spotify_verificado_en, estado, fuentes, primera_revision_en, segunda_revision_en) values ('x','score','{x}',%L,'2026-11-02','verificado',%L,'2026-11-02','2026-11-01')$s$, repeat('c',22), f2)));
  perform pg_temp.caso('Verificado: un borrador no puede pasar a verificado sin cumplir', pg_temp.rechaza(format($s$update public.musica_albumes set estado = 'verificado' where id = %L$s$, a_bor)));
  perform pg_temp.caso('Verificado: rechaza dos revisiones en el mismo momento', pg_temp.rechaza(format($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id, spotify_verificado_en, estado, fuentes, primera_revision_en, segunda_revision_en) values ('x','score','{x}',%L,'2026-11-02','verificado',%L,'2026-11-01','2026-11-01')$s$, repeat('c',22), f2)));
  perform pg_temp.caso('Verificado: rechaza sin enlaces', pg_temp.rechaza(format($s$insert into public.musica_albumes (titulo, clase, artistas, estado, fuentes, primera_revision_en, segunda_revision_en) values ('x','score','{x}','verificado',%L,'2026-11-01','2026-11-02')$s$, f2)));
  perform pg_temp.caso('Verificado: rechaza un ID sin fecha de verificación', pg_temp.rechaza(format($s$insert into public.musica_albumes (titulo, clase, artistas, spotify_album_id, spotify_verificado_en, youtube_music_id, estado, fuentes, primera_revision_en, segunda_revision_en) values ('x','score','{x}',%L,'2026-11-02','PLabc1234567','verificado',%L,'2026-11-01','2026-11-02')$s$, repeat('c',22), f2)));
  select * into r from pg_temp.correr('postgres', null, null, format($s$insert into public.musica_albumes (titulo, clase, artistas, youtube_music_id, youtube_verificado_en, estado, fuentes, primera_revision_en, segunda_revision_en) values ('x','score','{x}','PLabc1234567','2026-11-02','verificado',%L,'2026-11-01','2026-11-02')$s$, f2));
  perform pg_temp.caso('Verificado: admite una sola plataforma', r.estado = '00000');

  -- Publicación -------------------------------------------------------------
  perform pg_temp.caso('No publica sobre un borrador', pg_temp.rechaza(format($s$insert into public.musica_titulos (tmdb_id, tipo, album_id, publicado) values (800,'movie',%L,true)$s$, a_bor)));
  perform pg_temp.caso('No publica sobre un retirado', pg_temp.rechaza(format($s$insert into public.musica_titulos (tmdb_id, tipo, album_id, publicado) values (800,'movie',%L,true)$s$, a_ret)));
  perform pg_temp.caso('No publica un vínculo existente a un borrador', pg_temp.rechaza(format($s$update public.musica_titulos set publicado = true where tmdb_id = 400 and album_id = %L$s$, a_bor)));
  perform pg_temp.caso('No mueve un vínculo publicado a un borrador', pg_temp.rechaza(format($s$update public.musica_titulos set album_id = %L where tmdb_id = 200$s$, a_bor)));
  perform pg_temp.caso('Rechaza vínculo duplicado', pg_temp.rechaza(format($s$insert into public.musica_titulos (tmdb_id, tipo, album_id) values (100,'movie',%L)$s$, a_ok), '23505'));
  select * into r from pg_temp.correr('postgres', null, null, format($s$insert into public.musica_titulos (tmdb_id, tipo, album_id, temporada) values (500,'tv',%L,1),(500,'tv',%L,2)$s$, a_ok, a_ok));
  perform pg_temp.caso('Admite el mismo álbum en dos temporadas', r.estado = '00000');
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
