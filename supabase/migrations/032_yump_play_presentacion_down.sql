-- Revierte 032: `juegos_estado()` vuelve a la forma de 029 y se borran la función y las
-- tablas de la presentación (las vistas registradas se pierden: sólo dicen «ya la vio»).
create or replace function juegos_estado() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('yump_play', juegos_area_publica(), 'acceso', juegos_area_activa())
$$;
revoke all on function juegos_estado() from public;
grant execute on function juegos_estado() to anon, authenticated;

drop function if exists juegos_presentacion_vista();
drop table if exists juegos_presentaciones_vistas;
drop table if exists juegos_presentaciones;
