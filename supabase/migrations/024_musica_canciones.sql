-- «Su música», Checkpoint 2D: canciones con enlace propio e IDs TMDB de artistas.
--
-- 🔴 APLICADA EN PRODUCCIÓN el 17/11/2026 00:01 UTC (CP2F, autorizada por el dueño;
-- ver docs/SU-MUSICA.md). NO volver a ejecutarla: se niega a correr dos veces. El
-- SQL sin comentarios no puede cambiar (lo fija lib/su-musica-024.test.ts).
-- Requiere la 023 (aplicada en Producción el 7/11/2026), que NO se modifica.
-- Diseño, pruebas y reversión: docs/SU-MUSICA.md (CP2D), supabase/verificar-024.sql
-- y supabase/musica-reversion.sql (bloques REVERTIR_024_RPC y ELIMINAR_024).
--
-- QUÉ CAMBIA
--   1. `musica_albumes.artistas_tmdb jsonb`: un MAPA nombre → id de persona TMDB,
--      p. ej. {"Hans Zimmer": 947}. La asociación es por NOMBRE, no por posición:
--      reordenar `artistas` no puede pegarle el id de una persona a otra, y si un
--      nombre cambia sin actualizar el mapa, el CHECK rechaza la fila (toda clave
--      tiene que estar en `artistas`). Un artista sin ficha simplemente no figura.
--      `artistas text[]` (023) no se toca.
--   2. `musica_canciones`: hasta 5 canciones por álbum, en posición editorial 1–5,
--      cada una con su id de Spotify (pista) y de YouTube Music (video), opcionales
--      y con su fecha de verificación. Reemplaza a `musica_albumes.destacadas`.
--   3. Las `destacadas` existentes pasan a canciones (sin ids) y la columna se
--      elimina: una sola fuente para los títulos.
--   4. La RPC `musica_de_titulo` se recrea (cambia su resultado; Postgres no deja
--      hacerlo con CREATE OR REPLACE): sale `destacadas`, entran `artistas_tmdb` y
--      `canciones` (jsonb, ordenado, sólo con ids VERIFICADOS). Mismo nombre, misma
--      firma de entrada, mismo dueño, `security definer`, `search_path = ''` y los
--      mismos EXECUTE. Todo en la misma transacción: no hay ventana en la que la
--      RPC falte o quede abierta, y las tablas nunca dejan de tener RLS.
--
-- MODELO DE SEGURIDAD: el de la 023, sin cambios. `anon` no toca las tablas; las
-- policies sólo dejan escribir a `is_admin_mfa()`; la lectura pública es SÓLO la RPC.
--
-- Se aplica como UN envío (transacción implícita; ver docs/SU-MUSICA.md §1C).

do $$
begin
  if to_regclass('public.musica_albumes') is null
     or to_regprocedure('public.musica_de_titulo(integer, text)') is null
     or to_regprocedure('public.is_admin_mfa()') is null then
    raise exception '024 requiere la 023 y la 007 (is_admin_mfa) aplicadas';
  end if;
  if to_regclass('public.musica_canciones') is not null then
    raise exception '024 ya está aplicada (existe public.musica_canciones)';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Artistas: mapa nombre → id de persona TMDB
-- ---------------------------------------------------------------------------

-- Devuelve true sólo si `p_mapa` es un objeto cuyas claves están TODAS en
-- `p_artistas` y cuyos valores son enteros positivos de 32 bits. Nunca NULL (un
-- CHECK que da NULL pasa). Cada valor se mira primero por su tipo: castear un
-- jsonb que no es número lanzaría.
create or replace function public.musica_artistas_tmdb_validos(p_artistas text[], p_mapa jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_mapa is not null
    and jsonb_typeof(p_mapa) = 'object'
    and not exists (
      select 1
        from jsonb_each(p_mapa) e
       where e.key <> all (coalesce(p_artistas, '{}'::text[]))
          or case when jsonb_typeof(e.value) <> 'number' then true
                  else (e.value)::numeric <> trunc((e.value)::numeric)
                    or (e.value)::numeric < 1
                    or (e.value)::numeric > 2147483647
             end
    ),
    false);
$$;

-- Lo invoca el CHECK con el privilegio de quien escribe (el admin entra como
-- `authenticated`); `anon` no.
revoke all on function public.musica_artistas_tmdb_validos(text[], jsonb) from public, anon, authenticated;
grant execute on function public.musica_artistas_tmdb_validos(text[], jsonb) to authenticated;

alter table public.musica_albumes
  add column artistas_tmdb jsonb not null default '{}'::jsonb,
  add constraint musica_artistas_tmdb_validos
    check (public.musica_artistas_tmdb_validos(artistas, artistas_tmdb));

-- ---------------------------------------------------------------------------
-- 2. Canciones
-- ---------------------------------------------------------------------------

create table public.musica_canciones (
  id                     uuid primary key default gen_random_uuid(),
  album_id               uuid not null references public.musica_albumes (id) on delete cascade,
  -- Posición editorial 1–5: con la unicidad por álbum, garantiza el máximo de 5.
  -- El tope editorial de 3 del catálogo inicial NO se impone acá (decisión del dueño).
  posicion               smallint not null check (posicion between 1 and 5),
  titulo                 text not null check (length(btrim(titulo)) between 1 and 200),
  -- Spotify: id de PISTA (base62, 22). Tiene la misma forma que un id de álbum:
  -- lo que lo hace pista es esta columna, nunca el formato.
  spotify_track_id       text check (spotify_track_id ~ '^[0-9A-Za-z]{22}$'),
  spotify_verificado_en  date,
  -- YouTube Music: id de VIDEO (11). Regla editorial: el audio oficial («Topic»),
  -- no un videoclip ni una subida de terceros; el formato no lo distingue.
  youtube_video_id       text check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  youtube_verificado_en  date,
  creado_en              timestamptz not null default now(),

  constraint musica_cancion_posicion_unica unique (album_id, posicion),
  constraint musica_cancion_fecha_spotify_con_id
    check (spotify_verificado_en is null or spotify_track_id is not null),
  constraint musica_cancion_fecha_youtube_con_id
    check (youtube_verificado_en is null or youtube_video_id is not null)
);

alter table public.musica_canciones enable row level security;
revoke all on public.musica_canciones from public, anon, authenticated;
grant select, insert, update, delete on public.musica_canciones to authenticated;
create policy "musica_canciones solo admin con MFA" on public.musica_canciones
  for all to authenticated
  using (public.is_admin_mfa()) with check (public.is_admin_mfa());

-- ---------------------------------------------------------------------------
-- 3. Las destacadas existentes pasan a canciones (sin ids)
-- ---------------------------------------------------------------------------

insert into public.musica_canciones (album_id, posicion, titulo)
select a.id, d.n, btrim(d.t)
  from public.musica_albumes a
 cross join lateral unnest(a.destacadas) with ordinality as d(t, n)
 where d.n <= 5;

-- ---------------------------------------------------------------------------
-- 4. La RPC, con el resultado nuevo. La vieja se suelta ANTES que la columna
--    `destacadas`, que su cuerpo nombra; la nueva se crea y se le restauran los
--    permisos en la misma transacción.
-- ---------------------------------------------------------------------------

drop function public.musica_de_titulo(integer, text);

alter table public.musica_albumes drop column destacadas;

create function public.musica_de_titulo(p_tmdb_id integer, p_tipo text)
returns table (
  titulo           text,
  edicion          text,
  clase            text,
  relacion         text,
  artistas         text[],
  artistas_tmdb    jsonb,
  anio             smallint,
  spotify_album_id text,
  youtube_music_id text,
  temporada        smallint,
  canciones        jsonb
)
language sql
stable
strict
security definer
set search_path = ''
rows 8
as $$
  select a.titulo, a.edicion, a.clase, t.relacion, a.artistas, a.artistas_tmdb, a.anio,
         a.spotify_album_id, a.youtube_music_id, t.temporada,
         -- Sólo título e ids VERIFICADOS, en orden editorial. Un id sin fecha de
         -- verificación viaja como null: el botón no se muestra.
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'titulo', c.titulo,
                    'spotify_track_id', case when c.spotify_verificado_en is not null then c.spotify_track_id end,
                    'youtube_video_id', case when c.youtube_verificado_en is not null then c.youtube_video_id end)
                  order by c.posicion)
             from public.musica_canciones c
            where c.album_id = a.id
         ), '[]'::jsonb)
    from public.musica_titulos t
    join public.musica_albumes a on a.id = t.album_id
   where p_tmdb_id > 0
     and p_tipo in ('movie', 'tv')
     and t.tmdb_id = p_tmdb_id
     and t.tipo = p_tipo
     and t.publicado
     and a.estado = 'verificado'
   order by t.orden, a.titulo, a.id
   limit 8;
$$;

-- Postgres concede EXECUTE a PUBLIC en toda función nueva: hay que revocarlo.
revoke all on function public.musica_de_titulo(integer, text) from public, anon, authenticated;
grant execute on function public.musica_de_titulo(integer, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Comprobaciones finales: si algo no quedó como se espera, la transacción
--    entera se revierte.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
  priv text;
  rol text;
  dueno oid := (select p.proowner from pg_proc p where p.oid = 'public.musica_de_titulo(integer, text)'::regprocedure);
  f record;
begin
  foreach t in array array['public.musica_albumes', 'public.musica_titulos', 'public.musica_canciones'] loop
    if not (select c.relrowsecurity from pg_class c where c.oid = t::regclass) then
      raise exception 'RLS desactivado en %', t;
    end if;
    if (select c.relforcerowsecurity from pg_class c where c.oid = t::regclass) then
      raise exception 'FORCE RLS activo en %: rompería la RPC', t;
    end if;
    if (select c.relowner from pg_class c where c.oid = t::regclass) <> dueno then
      raise exception 'La RPC y % tienen dueños distintos', t;
    end if;
    foreach priv in array array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'] loop
      if has_table_privilege('anon', t, priv) then
        raise exception 'anon tiene % sobre %', priv, t;
      end if;
    end loop;
    foreach priv in array array['truncate', 'references', 'trigger'] loop
      if has_table_privilege('authenticated', t, priv) then
        raise exception 'authenticated tiene % sobre %', priv, t;
      end if;
    end loop;
  end loop;

  select p.prosecdef, p.proconfig, p.provolatile, p.proisstrict into f
    from pg_proc p where p.oid = 'public.musica_de_titulo(integer, text)'::regprocedure;
  if not f.prosecdef or f.proconfig is distinct from array['search_path=""'] or f.provolatile <> 's' or not f.proisstrict then
    raise exception 'La RPC no quedó security definer, search_path vacío, stable y strict';
  end if;
  foreach rol in array array['anon', 'authenticated'] loop
    if not has_function_privilege(rol, 'public.musica_de_titulo(integer, text)', 'execute') then
      raise exception '% no puede ejecutar la RPC pública', rol;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.musica_artistas_tmdb_validos(text[], jsonb)', 'execute')
     or has_function_privilege('anon', 'public.musica_cantidad_fuentes(text[])', 'execute')
     or has_function_privilege('anon', 'public.musica_validar_publicacion()', 'execute') then
    raise exception 'anon puede ejecutar una función interna';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'musica_albumes' and column_name = 'destacadas') then
    raise exception 'destacadas sigue existiendo';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename like 'musica%') <> 3 then
    raise exception 'Se esperaban exactamente 3 policies de música';
  end if;
end;
$$;
