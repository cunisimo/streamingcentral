-- Limpieza de la PRUEBA RESTRINGIDA de Yump Play en Producción (preparada el 30/11/2026).
--
-- 🔴 NO CORRER HASTA QUE EL DUEÑO TERMINE LA PRUEBA Y LO PIDA. Por defecto es un ENSAYO:
-- termina en ROLLBACK y sólo muestra qué borraría. Para aplicarla, cambiar la última línea
-- a COMMIT (y nada más).
--
--   supabase db query --linked -f scripts/trivia/limpiar-prueba-produccion.sql
--
-- QUÉ BORRA: todo lo que generó la prueba en las tablas de Yump Play (026–028), que antes
-- del 30/11/2026 20:55 UTC estaban vacías:
--   A. partidas, respuestas, totales, rankings cerrados, Don Tito de Oro, torneos,
--      participantes, clasificaciones y medallas;
--   B. las tandas (desafíos) y su armado;
--   C. el banco de preguntas. Si el dueño quiere conservar preguntas revisadas para la
--      apertura, comentar el bloque C (ojo: una pregunta publicada no se reusa hasta 180
--      días después, E-02).
-- QUÉ NO TOCA: cuentas, perfiles, nada fuera de Yump Play, la configuración del área ni la
-- lista de acceso (`juegos_acceso_prueba`; se vacía al abrir al público, ver
-- docs/YUMP-PLAY-ETAPA3.md §11).
--
-- SEGURIDAD: aborta si hay datos de jugadores de cuentas que NO están en la lista de prueba
-- (significaría que ya hubo uso real) o si el interruptor público está encendido.
-- Las guardas de la 026 (tanda publicada, respuesta cerrada) impiden borrar; por eso se
-- desactivan los triggers SÓLO dentro de esta transacción (`set local
-- session_replication_role = replica`) y se borra cada tabla en orden explícito (en ese modo
-- tampoco corren las cascadas).
begin;

do $$
declare ajenas int;
begin
  if (select activo from juegos_config where clave = 'yump_play') then
    raise exception 'limpieza abortada: el interruptor público está encendido (Yump Play ya está abierto)';
  end if;
  if not exists (select 1 from juegos_acceso_prueba) then
    raise exception 'limpieza abortada: la lista de prueba está vacía; no se puede distinguir la prueba del uso real';
  end if;
  select count(*) into ajenas from (
    select user_id from trivia_partidas
    union select user_id from torneo_participantes
    union select organizador from torneos where organizador is not null
  ) u where u.user_id is not null and u.user_id not in (select user_id from juegos_acceso_prueba);
  if ajenas > 0 then
    raise exception 'limpieza abortada: % cuenta(s) fuera de la lista de prueba tienen datos de Yump Play', ajenas;
  end if;
end $$;

-- Antes.
select 'antes' as momento,
  (select count(*) from trivia_partidas) as partidas, (select count(*) from trivia_respuestas) as respuestas,
  (select count(*) from torneos) as torneos, (select count(*) from torneo_campeones) as medallas,
  (select count(*) from trivia_premios) as don_tito, (select count(*) from trivia_meses) as meses_cerrados,
  (select count(*) from trivia_desafios) as tandas, (select count(*) from trivia_preguntas) as preguntas,
  (select count(*) from auth.users) as cuentas, (select count(*) from public.profiles) as perfiles;

set local session_replication_role = replica;

-- A. Datos de jugadores y competencias.
delete from torneo_campeones;
delete from torneo_clasificacion_final;
delete from torneo_bloqueados;
delete from torneo_participantes;
delete from torneos;
delete from trivia_premios;
delete from trivia_ranking_final;
delete from trivia_meses;
delete from trivia_mensual;
delete from trivia_partida_totales;
delete from trivia_desafios_totalizados;
delete from trivia_respuestas;
delete from trivia_partidas;
-- B. Tandas.
delete from trivia_desafio_preguntas;
delete from trivia_desafios;
-- C. Banco de preguntas (comentar para conservarlo).
delete from trivia_preguntas;

set local session_replication_role = origin;

-- Después: Yump Play en cero; cuentas y perfiles, iguales a «antes».
select 'despues' as momento,
  (select count(*) from trivia_partidas) as partidas, (select count(*) from trivia_respuestas) as respuestas,
  (select count(*) from torneos) as torneos, (select count(*) from torneo_campeones) as medallas,
  (select count(*) from trivia_premios) as don_tito, (select count(*) from trivia_meses) as meses_cerrados,
  (select count(*) from trivia_desafios) as tandas, (select count(*) from trivia_preguntas) as preguntas,
  (select count(*) from auth.users) as cuentas, (select count(*) from public.profiles) as perfiles;

rollback;   -- ENSAYO. Cambiar a COMMIT sólo con el pedido del dueño.
