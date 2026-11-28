-- Revierte 027_trivia_ranking.sql. Borra rankings cerrados y premios otorgados:
-- sólo para la base local o con autorización del dueño.
drop function if exists trivia_racha();
drop function if exists trivia_premio_visto(date);
drop function if exists trivia_mis_premios();
drop function if exists trivia_vitrina();
drop function if exists trivia_ranking(date, int);
drop trigger if exists trivia_ranking_antes_de_baja on auth.users;
drop trigger if exists trivia_ranking_antes_de_anular on trivia_desafio_preguntas;
drop function if exists trivia_ranking_antes_de_baja();
drop function if exists trivia_ranking_antes_de_anular();
drop function if exists trivia_cerrar_pendientes();
drop function if exists trivia_cerrar_mes(date);
drop function if exists trivia_persona(uuid);
drop trigger if exists trivia_totales_anulacion on trivia_desafio_preguntas;
drop function if exists trivia_totales_anulacion();
drop function if exists trivia_mensual_calc(date);
drop function if exists trivia_totalizar(date);
drop function if exists trivia_mes_definitivo_desde(date);
drop function if exists trivia_mes_de(date);
drop table if exists trivia_premios;
drop table if exists trivia_ranking_final;
drop table if exists trivia_meses;
drop table if exists trivia_mensual;
drop table if exists trivia_desafios_totalizados;
drop table if exists trivia_partida_totales;
