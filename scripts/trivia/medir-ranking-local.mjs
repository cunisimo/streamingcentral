#!/usr/bin/env node
// Medición LOCAL del ranking mensual (027) con jugadores sintéticos: cuánto tarda
// `trivia_ranking` calculando el mes en vivo y cuánto el mes ya cerrado.
//   node --env-file=.env.comunidad-local scripts/trivia/medir-ranking-local.mjs [jugadores=1000] [dias=30]
// Escribe en junio de 2024 y borra todo al terminar. Sólo compara órdenes de
// magnitud: corre en la misma computadora que la base, sin red real.
import { aplicarArchivo, contenedor, sqlOk } from "../comunidad/local.mjs";

const N = Number(process.argv[2] ?? 1000), DIAS = Number(process.argv[3] ?? 30);
const MARCA = "[MEDIR-RANKING]";
console.log(`base: ${contenedor()} · ${N} jugadores × ${DIAS} partidas`);
aplicarArchivo("supabase/migrations/027_trivia_ranking.sql");

function limpiar() {
  sqlOk(`set session_replication_role = replica;
delete from trivia_premios where mes = '2024-06-01';
delete from trivia_ranking_final where mes = '2024-06-01';
delete from trivia_meses where mes = '2024-06-01';
do $do$ begin if to_regclass('public.trivia_partida_totales') is not null then create temp table meses_tocados as select distinct mes from trivia_partida_totales where partida_id in (select id from trivia_partidas where desafio_id in (select id from trivia_desafios where fecha between '2024-06-01' and '2024-06-30')); delete from trivia_partida_totales where partida_id in (select id from trivia_partidas where desafio_id in (select id from trivia_desafios where fecha between '2024-06-01' and '2024-06-30')); delete from trivia_desafios_totalizados where desafio_id in (select id from trivia_desafios where fecha between '2024-06-01' and '2024-06-30'); delete from trivia_mensual where mes in (select mes from meses_tocados); insert into trivia_mensual (mes, user_id, aciertos, us, partidas) select t.mes, t.user_id, sum(t.aciertos), sum(t.us), count(*) from trivia_partida_totales t where t.mes in (select mes from meses_tocados) group by t.mes, t.user_id; drop table meses_tocados; end if; end $do$;
delete from trivia_respuestas where partida_id in (select id from trivia_partidas where desafio_id in (select id from trivia_desafios where fecha between '2024-06-01' and '2024-06-30'));
delete from trivia_partidas where desafio_id in (select id from trivia_desafios where fecha between '2024-06-01' and '2024-06-30');
delete from trivia_desafio_preguntas where desafio_id in (select id from trivia_desafios where fecha between '2024-06-01' and '2024-06-30');
delete from trivia_desafios where fecha between '2024-06-01' and '2024-06-30';
delete from trivia_preguntas where texto like '${MARCA}%';
delete from auth.users where email like '%@medir.test';
set session_replication_role = origin;`);
}
const ms = (sql) => {
  const out = sqlOk(`\\timing on\n${sql}`);
  const m = [...out.matchAll(/Time: ([\d.,]+) ms/g)].pop();
  return m ? Number(m[1].replace(",", ".")) : NaN;
};

limpiar();
try {
  const t0 = Date.now();
  sqlOk(`set session_replication_role = replica;
insert into auth.users (id, aud, role, email) select gen_random_uuid(), 'authenticated', 'authenticated', 'j' || g || '@medir.test' from generate_series(1, ${N}) g;
insert into trivia_preguntas (texto, opciones, correcta_id, lista)
select '${MARCA} ' || g, '[{"id":"a","texto":"A"},{"id":"b","texto":"B"},{"id":"c","texto":"C"},{"id":"d","texto":"D"}]'::jsonb, 'a', true from generate_series(1, ${DIAS * 5}) g;
insert into trivia_desafios (estado, fecha, plazo_ms, revisada_en, programada_en)
select 'programada', date '2024-06-01' + (g - 1), 20000, now(), now() from generate_series(1, ${DIAS}) g;
insert into trivia_desafio_preguntas (desafio_id, orden, pregunta_id)
select d.id, o, (select id from trivia_preguntas where texto = '${MARCA} ' || ((d.fecha - date '2024-06-01') * 5 + o))
  from trivia_desafios d, generate_series(1, 5) o where d.fecha between '2024-06-01' and '2024-06-30';
insert into trivia_partidas (desafio_id, user_id)
select d.id, u.id from trivia_desafios d, auth.users u where d.fecha between '2024-06-01' and '2024-06-30' and u.email like '%@medir.test';
insert into trivia_respuestas (partida_id, orden, pregunta_id, opciones_orden, entregada_en, vence_en, estado, opcion_id, recibida_en, id_intento)
select p.id, dp.orden, dp.pregunta_id, array['a','b','c','d'], e, e + interval '20 seconds', 'respondida',
       case when random() < .7 then 'a' else 'b' end, e + (random() * 19 + .5) * interval '1 second', gen_random_uuid()
  from trivia_partidas p join trivia_desafios d on d.id = p.desafio_id
  join trivia_desafio_preguntas dp on dp.desafio_id = d.id
  cross join lateral (select (d.fecha + time '15:00') at time zone 'America/Argentina/Buenos_Aires' + dp.orden * interval '30 seconds' as e) x
 where d.fecha between '2024-06-01' and '2024-06-30';
set session_replication_role = origin;
analyze trivia_partidas; analyze trivia_respuestas;`);
  console.log(`datos: ${sqlOk("select count(*) from trivia_partidas p join trivia_desafios d on d.id = p.desafio_id where d.fecha between '2024-06-01' and '2024-06-30'")} partidas en ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  const vivo = [1, 2, 3].map(() => ms("select count(*) from trivia_mensual_calc('2024-06-01');"));
  console.log(`cálculo en vivo del mes (trivia_mensual_calc): ${vivo.map((x) => x.toFixed(0)).join(" / ")} ms`);
  const cierre = ms("select trivia_cerrar_mes('2024-06-01');");
  console.log(`cierre del mes (una vez): ${cierre.toFixed(0)} ms`);
  const cerrado = [1, 2, 3].map(() => ms("select length(trivia_ranking('2024-06-01', 10)::text);"));
  console.log(`trivia_ranking de un mes cerrado: ${cerrado.map((x) => x.toFixed(0)).join(" / ")} ms`);
} finally {
  if (process.env.CONSERVAR) { console.log("datos conservados"); process.exit(0); }
  limpiar();
  console.log("limpio");
}
