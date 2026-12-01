-- «Yump Play»: el acceso del Home para las cuentas de la prueba restringida (01/12/2026).
--
-- Depende de 026 (`juegos_area_publica`, `juegos_area_activa`, `juegos_acceso_prueba`).
--
-- `juegos_estado()` seguía sólo al interruptor PÚBLICO, así que durante la prueba
-- restringida el banner del Home (debajo de «Ruleta Yump») no aparecía ni para las cuentas
-- autorizadas. Ahora devuelve dos datos:
--   - `yump_play`: el interruptor público, como antes (lo usa el panel del área);
--   - `acceso`: si el área está activa PARA QUIEN CONSULTA (`juegos_area_activa()`): el
--     interruptor público o, durante la prueba, una cuenta de la lista.
-- Sin sesión o con una cuenta fuera de la lista, `acceso` = `yump_play` (apagado durante la
-- prueba). Con la lista vacía, las reglas son las de siempre. La restricción real sigue en
-- las compuertas de la base; esto sólo decide si se dibuja el banner.
create or replace function juegos_estado() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('yump_play', juegos_area_publica(), 'acceso', juegos_area_activa())
$$;
revoke all on function juegos_estado() from public;
grant execute on function juegos_estado() to anon, authenticated;
