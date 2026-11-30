#!/usr/bin/env node
// Batería de la ETAPA 2 de «Yump Play» (ranking mensual y Don Tito de Oro) contra
// Supabase LOCAL, con las reglas reales de la migración 027. SÓLO LOCAL.
//
//   node --env-file=.env.comunidad-local scripts/trivia/ranking-local.mjs
//
// Aplica 026 y 027 (idempotentes). FIXTURES: preguntas «[PRUEBA-RANKING]»,
// desafíos en enero y febrero de 2025 (meses cerrados) y en el mes en curso, y
// cuentas `ranking-*@banco.test`. Las partidas se escriben directo con sus
// tiempos exactos (la entrega y la respuesta reales ya las prueba
// pruebas-local.mjs): acá se prueba el AGREGADO. Exige que hoy no haya desafío.
// Borra todo lo suyo al terminar.
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { aplicarArchivo, arnes, contenedor, exigirBaseSinRecorrido, sqlOk, urlLocal } from "../comunidad/local.mjs";
import { dockerVerificado } from "../comunidad/docker-local.mjs";

const URL_API = urlLocal(process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.API_URL);
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.ANON_KEY;
const SRV = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SERVICE_ROLE_KEY;
if (!ANON || !SRV) { console.error("Faltan las claves locales (¿--env-file=.env.comunidad-local?)"); process.exit(2); }
console.log(`base: ${contenedor()} · API ${URL_API}\n`);
// Fija el cierre de un desafío (reloj de prueba) y crea tandas recientes: nunca sobre el recorrido manual.
exigirBaseSinRecorrido("ranking-local.mjs");
const opc = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const srv = createClient(URL_API, SRV, opc);
const anon = createClient(URL_API, ANON, opc);
const { prueba, cerrar } = arnes();
const MARCA = "[PRUEBA-RANKING]";
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

function psqlAsync(sql) {
  return new Promise((res) => {
    const p = spawn("docker", ["exec", "-i", contenedor(), "psql", "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"], { env: dockerVerificado().env });
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; });
    p.on("close", (status) => res({ status, stdout: out.trim(), stderr: err.trim() }));
    p.stdin.end(sql);
  });
}

// --- Cuentas -------------------------------------------------------------------------
const cuentas = [];
async function cuenta(et, nombre) {
  const email = `ranking-${et}-${Date.now()}-${randomBytes(3).toString("hex")}@banco.test`;
  const password = `Pa-${randomBytes(15).toString("base64url")}`;
  const { data, error } = await srv.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const uid = data.user.id;
  cuentas.push(uid);
  // D-03: el nombre público es el del PERFIL de registro.
  sqlOk(`update public.profiles set avatar_seed = 'popcorn', display_name = ${nombre ? lit(nombre) : "null"} where id = ${lit(uid)}`);
  const cli = createClient(URL_API, ANON, opc);
  const s = await cli.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  return { uid, email, cli };
}
async function rpc(cli, fn, args) {
  const { data, error } = await cli.rpc(fn, args);
  if (error) { const e = new Error(error.message); e.pg = error; throw e; }
  return data;
}

// --- Desafíos y partidas escritos directo ----------------------------------------------
const OPC = JSON.stringify(["a", "b", "c", "d"].map((id) => ({ id, texto: id.toUpperCase() })));
function desafio(fecha, plazo = 20000) {
  return Number(sqlOk(`set session_replication_role = replica;
with d as (insert into trivia_desafios (estado, fecha, plazo_ms, revisada_en, programada_en)
           values ('programada', ${lit(fecha)}, ${plazo}, now(), now()) returning id),
     q as (insert into trivia_preguntas (texto, opciones, correcta_id, lista)
           select ${lit(MARCA + " ")} || ${lit(fecha)} || ' #' || g, ${lit(OPC)}::jsonb, 'a', true from generate_series(1, 5) g returning id),
     n as (select id, row_number() over () as orden from q)
insert into trivia_desafio_preguntas (desafio_id, orden, pregunta_id) select d.id, n.orden, n.id from d, n;
select id from trivia_desafios where fecha = ${lit(fecha)};
set session_replication_role = origin;`).split("\n").filter(Boolean).pop());
}
/** spec: 5 elementos [op, µs]. op: 'a' correcta, 'b' incorrecta, null agotada, '-' nunca entregada.
 *  `base`: instante de entrega (texto timestamptz); cada pregunta se entrega 30 s después de la anterior. */
function partida(uid, desafioId, spec, base, plazo = 20000) {
  const filas = spec.map(([op, us], i) => {
    if (op === "-") return null;
    const e = `(${lit(base)}::timestamptz + interval '${30 * i} seconds')`;
    const v = `${e} + interval '${plazo} milliseconds'`;
    if (op === null) return `(${i + 1}, ${e}, ${v}, 'agotada', null, null, null)`;
    return `(${i + 1}, ${e}, ${v}, 'respondida', ${lit(op)}, ${e} + interval '${us} microseconds', ${lit(randomUUID())}::uuid)`;
  }).filter(Boolean);
  sqlOk(`with p as (insert into trivia_partidas (desafio_id, user_id) values (${desafioId}, ${lit(uid)}) returning id)
insert into trivia_respuestas (partida_id, orden, pregunta_id, opciones_orden, entregada_en, vence_en, estado, opcion_id, recibida_en, id_intento)
select p.id, x.orden, dp.pregunta_id, array['a','b','c','d'], x.e, x.v, x.estado, x.op, x.rec, x.intento
  from p, (values ${filas.join(",")}) as x(orden, e, v, estado, op, rec, intento)
  join trivia_desafio_preguntas dp on dp.desafio_id = ${desafioId} and dp.orden = x.orden;`);
}
const S = (s) => Math.round(s * 1e6);   // segundos → µs
const todas = (op, seg) => Array.from({ length: 5 }, () => [op, S(seg)]);

const hoy = sqlOk("select trivia_hoy_ar()");
const mesActual = hoy.slice(0, 7);
const diaPasado = sqlOk(`select greatest(date_trunc('month', trivia_hoy_ar())::date, trivia_hoy_ar() - 2)`);

function limpiar() {
  sqlOk(`set session_replication_role = replica;
delete from trivia_premios where mes in ('2025-01-01', '2025-02-01', '2025-03-01', '2025-04-01', '2025-07-01', '2025-08-01');
delete from trivia_ranking_final where mes in ('2025-01-01', '2025-02-01', '2025-03-01', '2025-04-01', '2025-07-01', '2025-08-01');
delete from trivia_meses where mes in ('2025-01-01', '2025-02-01', '2025-03-01', '2025-04-01', '2025-07-01', '2025-08-01');
-- En modo réplica no corren las cascadas: se borra cada tabla explícitamente.
create temp table des_prueba as
  select distinct dp.desafio_id as id from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id where q.texto like ${lit(MARCA + "%")};
do $do$ begin if to_regclass('public.trivia_partida_totales') is not null then create temp table meses_tocados as select distinct mes from trivia_partida_totales where partida_id in (select id from trivia_partidas where desafio_id in (select id from des_prueba)); delete from trivia_partida_totales where partida_id in (select id from trivia_partidas where desafio_id in (select id from des_prueba)); delete from trivia_desafios_totalizados where desafio_id in (select id from des_prueba); delete from trivia_mensual where mes in (select mes from meses_tocados); insert into trivia_mensual (mes, user_id, aciertos, us, partidas) select t.mes, t.user_id, sum(t.aciertos), sum(t.us), count(*) from trivia_partida_totales t where t.mes in (select mes from meses_tocados) group by t.mes, t.user_id; drop table meses_tocados; end if; end $do$;
delete from trivia_respuestas where partida_id in (select id from trivia_partidas where desafio_id in (select id from des_prueba));
delete from trivia_partidas where desafio_id in (select id from des_prueba);
delete from trivia_desafio_preguntas where desafio_id in (select id from des_prueba);
delete from trivia_desafios where id in (select id from des_prueba);
delete from trivia_preguntas where texto like ${lit(MARCA + "%")};
set session_replication_role = origin;`);
}

async function main() {
  aplicarArchivo("supabase/migrations/026_trivia_partidas.sql");
  aplicarArchivo("supabase/migrations/027_trivia_ranking.sql");
  limpiar();
  if (sqlOk(`select count(*) from trivia_desafios where fecha = trivia_hoy_ar()`) !== "0") throw new Error("Hay un desafío de hoy: terminá el recorrido local antes de correr esta batería.");
  if (sqlOk(`select count(*) from trivia_meses where mes in ('2025-01-01','2025-02-01','2025-03-01','2025-04-01','2025-07-01','2025-08-01')`) !== "0") throw new Error("Quedaron meses de prueba cerrados");

  const ana = await cuenta("ana", "Ana Prueba");
  const beto = await cuenta("beto", "Beto Prueba");
  const caro = await cuenta("caro", "Caro Prueba");
  const dani = await cuenta("dani", "Dani Prueba");
  const eli = await cuenta("eli", "Eli Prueba");
  const sinNombre = await cuenta("sin-nombre", null);

  // --- Enero 2025: orden, borde de mes y redondeo único. Febrero: empate en el primer puesto.
  const e1 = desafio("2025-01-10"), e2 = desafio("2025-01-31"), f1 = desafio("2025-02-12");
  // Caro: 9 aciertos (lenta). Beto y Ana: 8; Beto con menos tiempo.
  partida(caro.uid, e1, todas("a", 15), "2025-01-10 15:00-03");
  partida(caro.uid, e2, [["a", S(15)], ["a", S(15)], ["a", S(15)], ["a", S(15)], ["b", S(15)]], "2025-01-31 23:58-03");   // termina el 1/2: cuenta en ENERO
  partida(beto.uid, e1, todas("a", 2), "2025-01-10 16:00-03");
  partida(beto.uid, e2, [["a", S(2)], ["a", S(2)], ["a", S(2)], ["b", S(2)], [null, 0]], "2025-01-31 20:00-03");
  partida(ana.uid, e1, todas("a", 3), "2025-01-10 17:00-03");
  partida(ana.uid, e2, [["a", S(3)], ["a", S(3)], ["a", S(3)], ["-", 0], ["-", 0]], "2025-01-31 21:00-03");
  // Redondeo único: Dani, dos partidas de 90,000005 s exactos cada una (0 aciertos).
  partida(dani.uid, e1, [["b", 18_000_001], ["b", 18_000_001], ["b", 18_000_001], ["b", 18_000_001], ["b", 18_000_001]], "2025-01-10 18:00-03");
  partida(dani.uid, e2, [["b", 18_000_001], ["b", 18_000_001], ["b", 18_000_001], ["b", 18_000_001], ["b", 18_000_001]], "2025-01-31 18:00-03");
  // Febrero: Dani y Eli empatan exacto arriba (mismas décimas con microsegundos distintos).
  partida(dani.uid, f1, todas("a", 4), "2025-02-12 15:00-03");
  partida(eli.uid, f1, [["a", S(4) - 20], ["a", S(4)], ["a", S(4)], ["a", S(4)], ["a", S(4)]], "2025-02-12 16:00-03");
  partida(ana.uid, f1, todas("a", 6), "2025-02-12 17:00-03");

  await prueba("K1 · cierre concurrente: dos cierres a la vez otorgan el premio una sola vez", async () => {
    const [x, y] = await Promise.all([psqlAsync("select trivia_cerrar_mes('2025-01-01')"), psqlAsync("select trivia_cerrar_mes('2025-01-01')")]);
    assert.equal(x.status, 0, x.stderr); assert.equal(y.status, 0, y.stderr);
    assert.deepEqual([x.stdout, y.stdout].sort(), ["f", "t"]);
    assert.equal(sqlOk("select count(*) from trivia_premios where mes = '2025-01-01'"), "1");
    assert.equal(sqlOk("select trivia_cerrar_mes('2025-01-01')"), "f");   // reintento: nada nuevo
    assert.equal(sqlOk("select count(*) from trivia_ranking_final where mes = '2025-01-01'"), "4");
  });

  await prueba("R1 · orden: más aciertos; a igualdad, menos tiempo total (incluye incorrectas y agotadas)", async () => {
    const r = await rpc(ana.cli, "trivia_ranking", { p_mes: "2025-01-01", p_limite: 10 });
    assert.equal(r.estado, "cerrado");
    assert.deepEqual(r.filas.map((f) => [f.pos, f.nombre, f.aciertos]), [[1, "Caro Prueba", 9], [2, "Beto Prueba", 8], [3, "Ana Prueba", 8], [4, "Dani Prueba", 0]]);
    // Beto: 9 × 2 s + 1 agotada de 20 s = 38 s. Ana: 8 × 3 s + 2 nunca entregadas × 20 s = 64 s.
    assert.equal(r.filas[1].decimas, 380);
    assert.equal(r.filas[2].decimas, 640);
    assert.equal(r.yo.pos, 3);
    assert.ok(!JSON.stringify(r).includes("@"), "nunca un correo");
    assert.equal(r.filas[0].avatar, "popcorn");
  });

  await prueba("R2 · borde de mes: la partida del 31 que termina el 1 cuenta en el mes del desafío", async () => {
    const r = await rpc(anon, "trivia_ranking", { p_mes: "2025-01-01", p_limite: 10 });
    assert.equal(r.filas[0].partidas, 2);
    assert.equal(r.filas[0].aciertos, 9);
    const feb = await rpc(anon, "trivia_ranking", { p_mes: "2025-02-01", p_limite: 10 });
    assert.ok(!feb.filas.some((f) => f.nombre === "Caro Prueba"));
  });

  await prueba("R3 · tiempo del mes: suma de microsegundos exactos y UN redondeo a décimas", async () => {
    // 2 × 90,000005 s = 180,00001 s → 1801 décimas (redondear cada partida daría 901 + 901 = 1802).
    const r = await rpc(anon, "trivia_ranking", { p_mes: "2025-01-01", p_limite: 10 });
    assert.equal(r.filas.find((f) => f.nombre === "Dani Prueba").decimas, 1801);
  });

  await prueba("E1 · empate exacto: comparten puesto y premio; la vitrina muestra a los dos", async () => {
    const r = await rpc(eli.cli, "trivia_ranking", { p_mes: "2025-02-01", p_limite: 10 });
    assert.deepEqual(r.filas.map((f) => [f.pos, f.empate]), [[1, true], [1, true], [3, false]]);
    assert.equal(r.yo.pos, 1);
    assert.equal(sqlOk("select count(*) from trivia_premios where mes = '2025-02-01'"), "2");
    const v = await rpc(anon, "trivia_vitrina", {});
    const feb = v.find((m) => m.mes === "2025-02");
    assert.deepEqual(feb.ganadores.map((g) => g.nombre).sort(), ["Dani Prueba", "Eli Prueba"]);
    assert.equal(v.find((m) => m.mes === "2025-01").ganadores[0].nombre, "Caro Prueba");
  });

  await prueba("P1 · premios propios: insignia permanente y presentación una sola vez", async () => {
    const p = await rpc(eli.cli, "trivia_mis_premios", {});
    const feb = p.find((x) => x.mes === "2025-02");
    assert.equal(feb.visto, false);
    assert.equal(feb.compartido, true);
    await rpc(eli.cli, "trivia_premio_visto", { p_mes: "2025-02-01" });
    await rpc(eli.cli, "trivia_premio_visto", { p_mes: "2025-02-01" });
    assert.equal((await rpc(eli.cli, "trivia_mis_premios", {})).find((x) => x.mes === "2025-02").visto, true);
    assert.equal((await rpc(beto.cli, "trivia_mis_premios", {})).length, 0);
  });

  await prueba("D1 · nombre público: el del perfil; nunca el nombre comunitario ni algo con «@»", async () => {
    const nadie = await cuenta("arroba", "alguien@correo.com");
    sqlOk(`insert into comunidad.participantes (user_id, nombre_comunitario) values (${lit(sinNombre.uid)}, 'Alias Comunitario') on conflict (user_id) do update set nombre_comunitario = excluded.nombre_comunitario`);
    const f2 = desafio("2025-04-05");
    partida(nadie.uid, f2, todas("a", 2), "2025-04-05 15:00-03");
    partida(sinNombre.uid, f2, todas("a", 3), "2025-04-05 16:00-03");
    const r = await rpc(anon, "trivia_ranking", { p_mes: "2025-04-01", p_limite: 10 });
    assert.deepEqual(r.filas.map((x) => x.nombre), [null, null]);
    assert.ok(!JSON.stringify(r).includes("@") && !JSON.stringify(r).includes("Alias Comunitario"));
    assert.equal((await rpc(anon, "trivia_ranking", { p_mes: "2025-01-01", p_limite: 1 })).filas[0].nombre, "Caro Prueba");
  });

  await prueba("RV1 · mes anterior EN REVISIÓN hasta el día 2: sin premio, no cierra y la baja lo borra", async () => {
    // Se simula que marzo de 2025 todavía no llegó a su cierre (las 00:00 del día 2 siguiente).
    sqlOk(`create or replace function trivia_cierre_mensual(p_fecha date) returns timestamptz language sql stable as $f$
      select case when date_trunc('month', p_fecha)::date = '2025-03-01' then clock_timestamp() + interval '1 day'
                  else ((date_trunc('month', p_fecha) + interval '1 month')::date + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires' end $f$`);
    try {
      const fran = await cuenta("fran", "Fran Prueba");
      const f3 = desafio("2025-03-12");
      partida(fran.uid, f3, todas("a", 1), "2025-03-12 15:00-03");
      const r = await rpc(anon, "trivia_ranking", { p_mes: "2025-03-01", p_limite: 10 });
      assert.equal(r.estado, "en_revision");
      assert.equal(r.filas[0].nombre, "Fran Prueba");
      assert.equal(sqlOk("select count(*) from trivia_meses where mes = '2025-03-01'"), "0");
      assert.equal(sqlOk("select count(*) from trivia_premios where mes = '2025-03-01'"), "0");
      await assert.rejects(psqlAsync("select trivia_cerrar_mes('2025-03-01')").then((x) => { if (x.status) throw new Error(x.stderr); }), /trivia_mes_abierto/);
      // Las anulaciones siguen permitidas hasta el cierre.
      assert.equal(sqlOk("select clock_timestamp() < trivia_cierre_mensual('2025-03-12')"), "t");
      // Baja: sale del mes en revisión, sin dejar fila.
      const { error } = await srv.auth.admin.deleteUser(fran.uid);
      if (error) throw error;
      cuentas.splice(cuentas.indexOf(fran.uid), 1);
      const r2 = await rpc(anon, "trivia_ranking", { p_mes: "2025-03-01", p_limite: 10 });
      assert.ok(!r2.filas.some((x) => x.nombre === "Fran Prueba" || x.eliminada));
      assert.equal(r2.filas.length, 0);
    } finally {
      aplicarArchivo("supabase/migrations/026_trivia_partidas.sql");   // restaura el cierre real
    }
  });

  // --- Mes en curso: cálculo en vivo, anulación y partida sin terminar.
  const d1 = desafio(diaPasado);
  const dHoy = desafio(hoy);
  partida(ana.uid, d1, todas("a", 5), `${diaPasado} 12:00-03`);
  partida(beto.uid, d1, [["a", S(1)], ["a", S(1)], ["a", S(1)], ["a", S(1)], ["b", S(1)]], `${diaPasado} 13:00-03`);
  partida(sinNombre.uid, d1, todas("b", 1), `${diaPasado} 14:00-03`);

  await prueba("V1 · mes en curso: se calcula en vivo; sin cerrar ni premio; posición propia fuera del top", async () => {
    const r = await rpc(sinNombre.cli, "trivia_ranking", { p_mes: null, p_limite: 2 });
    assert.equal(r.mes, mesActual);
    assert.equal(r.estado, "en_curso");
    assert.deepEqual(r.filas.map((f) => f.nombre), ["Ana Prueba", "Beto Prueba"]);
    assert.equal(r.yo.pos, 3);
    assert.equal(r.yo.nombre, null);          // sin nombre comunitario (D-03 pendiente)
    assert.equal(r.participantes, 3);
    await assert.rejects(psqlAsync(`select trivia_cerrar_mes(${lit(mesActual + "-01")})`).then((x) => { if (x.status) throw new Error(x.stderr); }), /trivia_mes_abierto/);
  });

  await prueba("V2 · una partida en curso no mueve la tabla hasta tener el resultado", async () => {
    sqlOk(`with p as (insert into trivia_partidas (desafio_id, user_id) values (${dHoy}, ${lit(caro.uid)}) returning id)
insert into trivia_respuestas (partida_id, orden, pregunta_id, opciones_orden, entregada_en, vence_en, estado, opcion_id, recibida_en, id_intento)
select p.id, 1, dp.pregunta_id, array['a','b','c','d'], now() - interval '3 seconds', now() + interval '17 seconds', 'respondida', 'a', now() - interval '1 second', gen_random_uuid()
  from p join trivia_desafio_preguntas dp on dp.desafio_id = ${dHoy} and dp.orden = 1`);
    const r = await rpc(anon, "trivia_ranking", { p_mes: null, p_limite: 10 });
    assert.ok(!r.filas.some((f) => f.nombre === "Caro Prueba"));
  });

  await prueba("A1 · anular una pregunta antes del cierre recalcula: sin acierto ni tiempo para nadie", async () => {
    const antes = await rpc(ana.cli, "trivia_ranking", { p_mes: null, p_limite: 10 });
    assert.equal(antes.yo.aciertos, 5); assert.equal(antes.yo.decimas, 250);
    sqlOk(`update trivia_desafio_preguntas set anulada_en = now(), anulada_motivo = 'prueba' where desafio_id = ${d1} and orden = 5`);
    const r = await rpc(ana.cli, "trivia_ranking", { p_mes: null, p_limite: 10 });
    assert.equal(r.yo.aciertos, 4); assert.equal(r.yo.decimas, 200);
    // Beto había errado la 5: ahora empata en aciertos con Ana y gana por tiempo.
    assert.deepEqual(r.filas.slice(0, 2).map((f) => [f.pos, f.nombre, f.aciertos]), [[1, "Beto Prueba", 4], [2, "Ana Prueba", 4]]);
  });

  await prueba("T1 · totales incrementales: lecturas concurrentes no cuentan dos veces una partida nueva", async () => {
    const antes = (await rpc(dani.cli, "trivia_ranking", { p_mes: null, p_limite: 10 })).yo;
    assert.equal(antes, null);
    // Partida de HOY ya terminada (las 5 cerradas): el desafío sigue abierto, así que se totaliza en la lectura.
    partida(dani.uid, dHoy, todas("a", 2), sqlOk("select (now() - interval '5 minutes')::text"));
    const [x, y, z] = await Promise.all([1, 2, 3].map(() => psqlAsync(`select count(*) from trivia_mensual_calc(${lit(mesActual + "-01")})`)));
    for (const r of [x, y, z]) assert.equal(r.status, 0, r.stderr);
    const yo = (await rpc(dani.cli, "trivia_ranking", { p_mes: null, p_limite: 10 })).yo;
    assert.equal(yo.partidas, 1);
    assert.equal(yo.aciertos, 5);
    assert.equal(yo.decimas, 100);
  });

  await prueba("T2 · invariante: el agregado del mes es exactamente la suma de los totales por partida", async () => {
    const dif = sqlOk(`select count(*) from (
      select mes, user_id, sum(aciertos) a, sum(us) u, count(*) n from trivia_partida_totales group by mes, user_id) t
      full join trivia_mensual m using (mes, user_id)
      where m.user_id is null or t.user_id is null or m.aciertos <> t.a or m.us <> t.u or m.partidas <> t.n`);
    assert.equal(dif, "0");
  });

  await prueba("RC1 · racha: completados seguidos; el abandono corta; el día sin tanda y el de hoy abierto no", async () => {
    const rafa = await cuenta("rafa", "Rafa Prueba");
    const sofi = await cuenta("sofi", "Sofi Prueba");
    // Publicados hasta hoy, del más reciente al más viejo: hoy (abierto), el del mes en curso y los de 2025.
    const [, ...previos] = sqlOk("select string_agg(id::text, ',' order by fecha desc) from trivia_desafios where estado = 'programada' and fecha <= trivia_hoy_ar()").split(",").map(Number);
    for (const id of previos.slice(0, 3)) partida(rafa.uid, id, [["a", S(2)], ["b", S(3)], [null, 0], ["a", S(2)], ["b", S(4)]], "2025-01-01 12:00-03");
    assert.equal((await rpc(rafa.cli, "trivia_racha", {})).dias, 3);
    // Sofi: el más reciente lo abandona (2 entregadas) y el anterior lo completa: racha 0.
    partida(sofi.uid, previos[0], [["a", S(2)], ["a", S(2)], ["-", 0], ["-", 0], ["-", 0]], "2025-01-01 12:00-03");
    partida(sofi.uid, previos[1], todas("a", 2), "2025-01-01 12:00-03");
    assert.equal((await rpc(sofi.cli, "trivia_racha", {})).dias, 0);
    // Sin sesión no hay racha de cuenta.
    await assert.rejects(rpc(anon, "trivia_racha", {}));
  });

  await prueba("B1 · baja de cuenta: sale del mes abierto; en los cerrados y la vitrina queda «Cuenta eliminada»", async () => {
    const { error } = await srv.auth.admin.deleteUser(caro.uid);
    if (error) throw error;
    cuentas.splice(cuentas.indexOf(caro.uid), 1);
    const ene = await rpc(anon, "trivia_ranking", { p_mes: "2025-01-01", p_limite: 10 });
    assert.equal(ene.filas[0].pos, 1);
    assert.equal(ene.filas[0].eliminada, true);
    assert.equal(ene.filas[0].nombre, null);
    const v = await rpc(anon, "trivia_vitrina", {});
    assert.equal(v.find((m) => m.mes === "2025-01").ganadores[0].eliminada, true);
    assert.equal(sqlOk(`select count(*) from trivia_partidas where user_id = ${lit(caro.uid)}`), "0");
  });

  // --- Mes vencido que NADIE consultó todavía: el resultado no depende de cuándo se cierra.
  await prueba("BX1 · baja después del cierre sin que nadie consultara: queda «Cuenta eliminada» con su puesto y su premio", async () => {
    const gabi = await cuenta("gabi", "Gabi Prueba");
    const hugo = await cuenta("hugo", "Hugo Prueba");
    const j1 = desafio("2025-07-10");
    partida(gabi.uid, j1, todas("a", 2), "2025-07-10 15:00-03");
    partida(hugo.uid, j1, [["a", S(2)], ["a", S(2)], ["a", S(2)], ["b", S(2)], ["b", S(2)]], "2025-07-10 16:00-03");
    assert.equal(sqlOk("select count(*) from trivia_meses where mes = '2025-07-01'"), "0", "julio todavía sin consultar");
    const { error } = await srv.auth.admin.deleteUser(gabi.uid);
    if (error) throw error;
    cuentas.splice(cuentas.indexOf(gabi.uid), 1);
    // La baja cerró julio ANTES de borrar: Gabi sigue primera, sin datos personales.
    assert.equal(sqlOk("select count(*) from trivia_meses where mes = '2025-07-01'"), "1");
    const r = await rpc(anon, "trivia_ranking", { p_mes: "2025-07-01", p_limite: 10 });
    assert.equal(r.estado, "cerrado");
    assert.deepEqual(r.filas.map((f) => [f.pos, f.eliminada, f.nombre, f.avatar, f.aciertos]), [[1, true, null, null, 5], [2, false, "Hugo Prueba", "popcorn", 3]]);
    assert.ok(!JSON.stringify(r).includes("Gabi"));
    const v = await rpc(anon, "trivia_vitrina", {});
    assert.deepEqual(v.find((m) => m.mes === "2025-07").ganadores.map((g) => [g.eliminada, g.nombre, g.aciertos]), [[true, null, 5]]);
    // Ni duplicado ni reasignado: un premio, desvinculado; Hugo no hereda nada.
    assert.equal(sqlOk("select trivia_cerrar_mes('2025-07-01')"), "f");
    assert.equal(sqlOk("select count(*) || ':' || count(*) filter (where user_id is null) from trivia_premios where mes = '2025-07-01'"), "1:1");
    assert.equal((await rpc(hugo.cli, "trivia_mis_premios", {})).length, 0);
    assert.equal(sqlOk(`select count(*) from trivia_partidas where user_id = ${lit(gabi.uid)}`), "0");
  });

  await prueba("AX1 · anulación después del cierre sin que nadie consultara: el ranking final y el premio no cambian", async () => {
    const ivo = await cuenta("ivo", "Ivo Prueba");
    const juli = await cuenta("juli", "Juli Prueba");
    const k1 = desafio("2025-08-10");
    // Ivo 5 aciertos en 15 s; Juli erra la 1 y acierta 4 en 5 s. Anular la 1 daría ganadora a Juli.
    partida(ivo.uid, k1, todas("a", 3), "2025-08-10 15:00-03");
    partida(juli.uid, k1, [["b", S(1)], ["a", S(1)], ["a", S(1)], ["a", S(1)], ["a", S(1)]], "2025-08-10 16:00-03");
    assert.equal(sqlOk("select count(*) from trivia_meses where mes = '2025-08-01'"), "0", "agosto todavía sin consultar");
    sqlOk(`update trivia_desafio_preguntas set anulada_en = now(), anulada_motivo = 'tardía' where desafio_id = ${k1} and orden = 1`);
    assert.equal(sqlOk("select count(*) from trivia_meses where mes = '2025-08-01'"), "1", "la anulación cerró agosto antes");
    const r = await rpc(anon, "trivia_ranking", { p_mes: "2025-08-01", p_limite: 10 });
    assert.deepEqual(r.filas.map((f) => [f.pos, f.nombre, f.aciertos, f.decimas]), [[1, "Ivo Prueba", 5, 150], [2, "Juli Prueba", 4, 50]]);
    assert.equal(sqlOk("select string_agg(user_id::text, ',') from trivia_premios where mes = '2025-08-01'"), ivo.uid);
    assert.equal(sqlOk("select trivia_cerrar_mes('2025-08-01')"), "f");
    // La app ya rechaza esa anulación: el plazo de anular de agosto terminó.
    assert.equal(sqlOk("select clock_timestamp() >= trivia_cierre_mensual('2025-08-10')"), "t");
  });

  await prueba("S1 · permisos: lecturas públicas; el cierre y el cálculo no se llaman desde afuera", async () => {
    const r = await rpc(anon, "trivia_ranking", { p_mes: null, p_limite: 3 });
    assert.equal(r.yo, null); assert.equal(r.con_sesion, false);
    await assert.rejects(rpc(anon, "trivia_mis_premios", {}));
    for (const [fn, args] of [["trivia_cerrar_mes", { p_mes: "2025-03-01" }], ["trivia_mensual_calc", { p_mes: "2025-01-01" }], ["trivia_cerrar_pendientes", {}]]) {
      await assert.rejects(rpc(ana.cli, fn, args), undefined, fn);
      await assert.rejects(rpc(anon, fn, args), undefined, fn);
    }
    assert.equal((await anon.from("trivia_premios").select("*")).data?.length ?? 0, 0);
  });
}

try { await main(); }
catch (e) { console.log("✖ preparación:", e.message); process.exitCode = 1; }
finally {
  try { limpiar(); } catch (e) { console.log("limpieza:", e.message); }
  for (const uid of cuentas) await srv.auth.admin.deleteUser(uid).catch(() => {});
}
cerrar();
