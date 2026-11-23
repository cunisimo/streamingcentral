-- Revierte 026_trivia_partidas.sql. Borra las partidas y respuestas: sólo para
-- la base local o con autorización del dueño.
drop function if exists trivia_hoy();
drop function if exists trivia_resultado(uuid);
drop function if exists trivia_estado(uuid);
drop function if exists trivia_responder(uuid, int, text, uuid);
drop function if exists trivia_entregar(uuid, int);
drop function if exists trivia_empezar(bigint);
drop function if exists trivia_pregunta_publica(trivia_respuestas);
drop function if exists trivia_cerrar_vencidas(uuid);
drop function if exists trivia_partida_propia(uuid);
drop function if exists trivia_us(interval);
drop function if exists trivia_ordenar_opciones(text[]);
drop function if exists trivia_hoy_ar();
drop function if exists trivia_margen_cierre();
drop table if exists trivia_respuestas;
drop function if exists trivia_respuestas_inmutable();
drop table if exists trivia_partidas;
drop table if exists trivia_desafio_preguntas;
drop function if exists trivia_tanda_solo_listas();
drop table if exists trivia_desafios;
drop table if exists trivia_preguntas;
drop function if exists trivia_preguntas_tocar();
