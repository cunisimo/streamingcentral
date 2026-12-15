-- Revierte 034: borra Mundialito Yump (tablas, votos y funciones) y devuelve `juegos_estado()`
-- a la forma de 032. 🔴 Borra los votos: sólo para la base local o con autorización del dueño.
create or replace function juegos_estado() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'yump_play', juegos_area_publica(),
    'acceso', juegos_area_activa(),
    'presentacion', coalesce((select activa from juegos_presentaciones where clave = 'yump-play-1.4'), false),
    'presentacion_vista', auth.uid() is not null and exists (
      select 1 from juegos_presentaciones_vistas where user_id = auth.uid() and clave = 'yump-play-1.4'
    )
  )
$$;
revoke all on function juegos_estado() from public;
grant execute on function juegos_estado() to anon, authenticated;

drop table if exists mundial_votos, mundial_cruces, mundial_titulos, mundiales, mundialito_config cascade;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'mundialito\_%'
  loop
    execute format('drop function if exists %s cascade', f);
  end loop;
end $$;
