-- Revierte 029: `juegos_estado()` vuelve a devolver sólo el interruptor público (026).
create or replace function juegos_estado() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$ select jsonb_build_object('yump_play', juegos_area_publica()) $$;
revoke all on function juegos_estado() from public;
grant execute on function juegos_estado() to anon, authenticated;
