-- «Su música», Checkpoint 1: catálogo editorial de álbumes por título.
--
-- ✅ APLICADA EN PRODUCCIÓN el 7/11/2026 (22:36 UTC), autorizada por el dueño. NO
-- volver a ejecutarla. Diseño, pruebas, aplicación (Checkpoint 1C) y reversión:
-- docs/SU-MUSICA.md y supabase/musica-reversion.sql.
--
-- MODELO DE SEGURIDAD
--   - `anon`: ningún permiso sobre las tablas.
--   - `authenticated`: permiso de tabla para que RLS pueda decidir; las policies
--     sólo dejan pasar a `is_admin_mfa()`. Un usuario común ve 0 filas y no escribe.
--   - Lectura pública: SOLO `musica_de_titulo`, un título por vez y sin columnas
--     internas. Una vista o un SELECT con RLS permitirían bajar el catálogo entero
--     paginando, y obligarían a mantener permisos por columna.
--
-- Esta migración no carga datos y no crea cron, Edge Functions ni escrituras
-- públicas. No depende de Redis ni de APIs musicales.
--
-- Depende de `is_admin_mfa()` (007_top_manual.sql) y no la modifica. Aplicarla
-- en una sola transacción.

do $$
begin
  if to_regprocedure('public.is_admin_mfa()') is null then
    raise exception 'Falta is_admin_mfa(): aplicar antes 007_top_manual.sql';
  end if;
end;
$$;

-- ============================================================
-- 1. Funciones puras usadas por los CHECK
-- ============================================================
-- Devuelve cuántos dominios distintos hay entre las fuentes, o -1 si alguna no es
-- una URL https válida.
--
-- "Independiente" se aproxima por dominio registrable (los dos últimos segmentos
-- del host): `en.wikipedia.org` y `es.wikipedia.org` cuentan como UNA fuente. La
-- base no puede juzgar si dos sitios se copian entre sí: eso sigue siendo
-- responsabilidad de la revisión editorial.
--
-- `immutable`: depende únicamente del argumento, requisito para usarla en un CHECK.
-- Lleva EXECUTE para `authenticated` porque un CHECK evalúa sus funciones con los
-- permisos de quien escribe, y el admin entra con ese rol.
create or replace function public.musica_cantidad_fuentes(p_fuentes text[])
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when coalesce(bool_and(coalesce(
           u ~ '^https://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(/[^[:space:]]*)?$',
           false)), true) is false
      then -1
    else count(distinct pg_catalog.regexp_replace(
           substring(u from '^https://([^/]+)'),
           '^.*\.([^.]+\.[^.]+)$', '\1'))::integer
  end
  from pg_catalog.unnest(p_fuentes) as u;
$$;

revoke all on function public.musica_cantidad_fuentes(text[]) from public, anon, authenticated;
grant execute on function public.musica_cantidad_fuentes(text[]) to authenticated;

-- ============================================================
-- 2. Tablas
-- ============================================================
create table public.musica_albumes (
  id                     uuid primary key default gen_random_uuid(),
  titulo                 text not null
                         check (length(btrim(titulo)) between 1 and 200),
  -- Qué edición concreta es esta fila. Otra edición es otra fila.
  edicion                text check (length(btrim(edicion)) between 1 and 120),
  -- Dato neutro: las etiquetas de pantalla viven en el código, no en la base.
  clase                  text not null check (clase in ('score', 'canciones', 'mixto')),
  artistas               text[] not null
                         check (cardinality(artistas) between 1 and 8
                                and array_ndims(artistas) = 1
                                and array_position(artistas, null) is null
                                and array_position(artistas, '') is null
                                and length(array_to_string(artistas, '')) <= 500),
  anio                   smallint check (anio between 1900 and 2100),
  destacadas             text[] not null default '{}'
                         check (cardinality(destacadas) <= 5
                                and coalesce(array_ndims(destacadas), 1) = 1
                                and array_position(destacadas, null) is null
                                and array_position(destacadas, '') is null
                                and length(array_to_string(destacadas, '')) <= 800),

  -- Se guardan identificadores y nunca URL. El frontend arma el enlace con un host
  -- fijo, así que un dato mal cargado no puede mandar a otro dominio.
  spotify_album_id       text unique
                         check (spotify_album_id ~ '^[0-9A-Za-z]{22}$'),
  spotify_verificado_en  date,
  -- No se exige un prefijo: YouTube no publica el formato como contrato. Se admite
  -- solo el alfabeto de sus identificadores, que excluye / ? & = % # : . y espacios,
  -- por lo que no entran una URL, un dominio, un parámetro extra ni un salto de línea.
  youtube_music_id       text unique
                         check (youtube_music_id ~ '^[A-Za-z0-9_][A-Za-z0-9_-]{9,127}$'),
  youtube_verificado_en  date,

  -- No es único: dos ediciones comparten release group.
  mb_release_group       uuid,

  -- Campos internos: nunca salen por la RPC.
  estado                 text not null default 'borrador'
                         check (estado in ('borrador', 'verificado', 'retirado')),
  fuentes                text[] not null default '{}'
                         check (cardinality(fuentes) <= 10
                                and public.musica_cantidad_fuentes(fuentes) >= 0),
  primera_revision_en    timestamptz,
  segunda_revision_en    timestamptz,
  notas                  text check (length(notas) <= 2000),
  creado_en              timestamptz not null default now(),

  -- No puede haber fecha de verificación sin el identificador que verifica.
  constraint musica_fecha_spotify_con_id
    check (spotify_verificado_en is null or spotify_album_id is not null),
  constraint musica_fecha_youtube_con_id
    check (youtube_verificado_en is null or youtube_music_id is not null),
  constraint musica_segunda_revision_con_primera
    check (segunda_revision_en is null or primera_revision_en is not null),

  -- Para estar verificado hacen falta:
  --   1. dos fuentes de dominios distintos;
  --   2. dos revisiones en momentos distintos (puede ser la misma persona);
  --   3. un enlace verificado como mínimo, y ningún identificador sin verificar,
  --      porque la RPC devuelve todo identificador presente.
  constraint musica_album_verificado check (
    estado <> 'verificado' or (
      public.musica_cantidad_fuentes(fuentes) >= 2
      -- 🔴 El `is not null` es imprescindible: un CHECK que evalúa a NULL PASA, así
      -- que `NULL > fecha` por sí solo dejaría verificar sin segunda revisión.
      and primera_revision_en is not null
      and segunda_revision_en is not null
      and segunda_revision_en > primera_revision_en
      and (spotify_verificado_en is not null or youtube_verificado_en is not null)
      and (spotify_album_id is null or spotify_verificado_en is not null)
      and (youtube_music_id is null or youtube_verificado_en is not null)
    )
  )
);

create table public.musica_titulos (
  id         uuid primary key default gen_random_uuid(),
  tmdb_id    integer not null check (tmdb_id > 0),
  tipo       text not null check (tipo in ('movie', 'tv')),
  temporada  smallint check (temporada >= 0),
  -- restrict: un álbum con vínculos no se borra por accidente.
  album_id   uuid not null references public.musica_albumes (id) on delete restrict,
  relacion   text not null default 'oficial' check (relacion in ('oficial', 'inspirado')),
  orden      smallint not null default 0 check (orden >= 0),
  publicado  boolean not null default false,
  creado_en  timestamptz not null default now(),
  constraint musica_temporada_solo_series check (tipo = 'tv' or temporada is null)
);

-- coalesce: en un índice único común, dos NULL no chocan y se podría duplicar el
-- vínculo de una película.
create unique index musica_titulos_vinculo_unico
  on public.musica_titulos (tmdb_id, tipo, album_id, coalesce(temporada, -1));

create index musica_titulos_lectura
  on public.musica_titulos (tmdb_id, tipo, orden) where publicado;

create index musica_titulos_album on public.musica_titulos (album_id);

-- ============================================================
-- 3. Un vínculo no se publica sobre un álbum sin verificar
-- ============================================================
-- Un CHECK no puede mirar otra tabla, por eso es un trigger. `for share` impide
-- que el álbum cambie de estado mientras se publica el vínculo.
--
-- La protección definitiva es el filtro de la RPC: retirar un álbum con vínculos
-- publicados lo oculta en el acto, sin tocar esos vínculos.
create or replace function public.musica_validar_publicacion()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_estado text;
begin
  if new.publicado then
    select a.estado into v_estado
      from public.musica_albumes a
     where a.id = new.album_id
       for share;
    if v_estado is distinct from 'verificado' then
      raise exception 'No se puede publicar un vínculo a un álbum en estado %', coalesce(v_estado, 'desconocido')
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.musica_validar_publicacion() from public, anon, authenticated;

create trigger musica_titulos_validar_publicacion
  before insert or update of publicado, album_id on public.musica_titulos
  for each row execute function public.musica_validar_publicacion();

-- ============================================================
-- 4. RLS y privilegios
-- ============================================================
alter table public.musica_albumes enable row level security;
alter table public.musica_titulos enable row level security;

-- Se parte de cero y no se depende de las default privileges del proyecto:
-- 007_top_manual.sql documenta que difieren entre entornos.
revoke all on public.musica_albumes from public, anon, authenticated;
revoke all on public.musica_titulos from public, anon, authenticated;

-- El grant habilita la operación; la policy decide. Sin truncate, que además
-- saltearía RLS.
grant select, insert, update, delete on public.musica_albumes to authenticated;
grant select, insert, update, delete on public.musica_titulos to authenticated;

create policy "musica_albumes solo admin con MFA" on public.musica_albumes
  for all to authenticated
  using (public.is_admin_mfa()) with check (public.is_admin_mfa());

create policy "musica_titulos solo admin con MFA" on public.musica_titulos
  for all to authenticated
  using (public.is_admin_mfa()) with check (public.is_admin_mfa());

-- ============================================================
-- 5. Única lectura pública
-- ============================================================
-- Garantías:
--   - Exige un título concreto. Sin parámetros no se resuelve, y `strict` devuelve
--     cero filas ante un NULL, así que no puede listar el catálogo.
--   - Los parámetros sólo se comparan: no hay SQL dinámico que inyectar.
--   - Un parámetro inválido devuelve cero filas, no un error.
--   - Lista cerrada de columnas y máximo 8 filas.
--   - `stable`: no puede modificar datos.
--
-- 🔴 `security definer` con `search_path = ''`: todos los objetos llevan esquema,
-- para que nadie pueda interponer una tabla u operador con el mismo nombre.
-- Lee con los permisos del dueño, que no está sujeto a RLS porque las tablas no
-- usan FORCE ROW LEVEL SECURITY. El bloque de abajo comprueba que sea el mismo
-- dueño que el de las tablas.
create or replace function public.musica_de_titulo(p_tmdb_id integer, p_tipo text)
returns table (
  titulo           text,
  edicion          text,
  clase            text,
  relacion         text,
  artistas         text[],
  anio             smallint,
  destacadas       text[],
  spotify_album_id text,
  youtube_music_id text,
  temporada        smallint
)
language sql
stable
strict
security definer
set search_path = ''
rows 8
as $$
  select a.titulo, a.edicion, a.clase, t.relacion, a.artistas, a.anio,
         a.destacadas, a.spotify_album_id, a.youtube_music_id, t.temporada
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

comment on function public.musica_de_titulo(integer, text) is
  'Única lectura pública de «Su música»: un título por vez, solo lo publicado y verificado, sin campos internos, máximo 8 filas.';

-- ============================================================
-- 6. Comprobación al aplicar
-- ============================================================
-- Si algo queda mal, la migración falla en lugar de dejar la fuga andando.
do $$
declare
  t text;
  priv text;
  rol text;
begin
  foreach t in array array['public.musica_albumes', 'public.musica_titulos'] loop
    if not (select c.relrowsecurity from pg_class c where c.oid = t::regclass) then
      raise exception 'RLS desactivado en %', t;
    end if;
    if (select c.relforcerowsecurity from pg_class c where c.oid = t::regclass) then
      raise exception 'FORCE RLS activo en %: rompería la RPC', t;
    end if;
    if (select c.relowner from pg_class c where c.oid = t::regclass)
       <> (select p.proowner from pg_proc p
            where p.oid = 'public.musica_de_titulo(integer, text)'::regprocedure) then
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

  foreach rol in array array['anon', 'authenticated'] loop
    if not has_function_privilege(rol, 'public.musica_de_titulo(integer, text)', 'execute') then
      raise exception '% no puede ejecutar la RPC pública', rol;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.musica_cantidad_fuentes(text[])', 'execute') then
    raise exception 'anon puede ejecutar una función interna';
  end if;
  if has_function_privilege('anon', 'public.musica_validar_publicacion()', 'execute') then
    raise exception 'anon puede ejecutar el trigger';
  end if;
end;
$$;
