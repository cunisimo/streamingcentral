#!/usr/bin/env node
// Batería de la trivia de «Yump Play» contra Supabase LOCAL (`supabase start`),
// con las reglas REALES de la migración 026: entrega, primera respuesta atómica,
// reintentos, concurrencia, vencimiento, precisión y permisos (P-07 y P-02,
// condiciones del dueño del 22/11/2026). SÓLO LOCAL: no conoce Producción.
//
// Uso (base local con el esquema hasta 025, por ejemplo con
// `node scripts/sala/db-local.mjs`):
//   supabase status -o env > .env.comunidad-local      # ignorado por Git
//   node --env-file=.env.comunidad-local scripts/trivia/pruebas-local.mjs
//
// Aplica 026 (idempotente) antes de empezar. FIXTURES: preguntas «[PRUEBA-TRIVIA]»,
// un desafío para HOY (día argentino) con plazo de 3 s y cuentas
// `trivia-*@banco.test`. Exige que no haya otro desafío de hoy; borra todo lo
// suyo al terminar. Las llamadas van por PostgREST con la sesión de cada cuenta
// (el mismo camino que la app); las superposiciones exactas se fuerzan con una
// segunda sesión de psql.
//
// Lo que esta batería NO mide: latencia de red real. Corre en la misma
// computadora que la base; las cifras de llamadas y escrituras son del flujo,
// los tiempos sólo sirven para comparar dentro de la corrida.
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { aplicarArchivo, arnes, contenedor, exigirBaseSinRecorrido, sqlOk, urlLocal } from "../comunidad/local.mjs";
import { dockerVerificado } from "../comunidad/docker-local.mjs";
import { totalDecimas } from "../../lib/trivia/tiempo-nucleo.ts";

const URL_API = urlLocal(process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.API_URL);
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.ANON_KEY;
const SRV = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SERVICE_ROLE_KEY;
if (!ANON || !SRV) { console.error("Faltan las claves locales (¿--env-file=.env.comunidad-local?)"); process.exit(2); }
console.log(`base: ${contenedor()} · API ${URL_API}\n`);
// Esta batería baja y sube 026/027 y fija relojes de prueba: nunca sobre el recorrido manual.
exigirBaseSinRecorrido("pruebas-local.mjs");
// Desde cuándo corre: al borrar sus cuentas, la baja cierra los meses vencidos (027); los
// que sólo tenían tandas de prueba se borran en la limpieza.
const INICIO = sqlOk("select clock_timestamp()");

const opc = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const srv = createClient(URL_API, SRV, opc);
const { prueba, cerrar } = arnes();
const MARCA = "[PRUEBA-TRIVIA]";
const PLAZO_MS = 3000;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// --- psql asíncrono (para superponer sentencias de verdad) --------------------------
function psqlAsync(sql) {
  return new Promise((res) => {
    const p = spawn("docker", ["exec", "-i", contenedor(), "psql", "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
      { env: dockerVerificado().env });
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; });
    p.on("close", (status) => res({ status, stdout: out.trim(), stderr: err.trim() }));
    p.stdin.end(sql);
  });
}
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
/** Espera a que la OTRA sesión de psql ya esté durmiendo (con su bloqueo tomado),
 *  en vez de suponerlo con una espera fija: con la máquina cargada, docker exec tarda. */
async function hastaQueDuerma(tope = 10_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < tope) {
    if (Number(sqlOk("select count(*) from pg_stat_activity where wait_event = 'PgSleep' and pid <> pg_backend_pid()")) > 0) return;
    await esperar(50);
  }
  throw new Error("la sesión de psql no llegó a dormir");
}

// --- Fixtures -----------------------------------------------------------------------
const DE_PRUEBA = `select dp.desafio_id from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id where q.texto like ${lit(MARCA + "%")}`;
// Tandas creadas por las pruebas que pueden quedar sin preguntas.
const TANDAS = [];
// Las tandas publicadas no se borran (trigger, E-04): la limpieza LOCAL apaga los
// triggers con session_replication_role (sólo superusuario, sólo esta sesión).
function limpiarFixtures() {
  const extra = TANDAS.length ? ` union select unnest(array[${TANDAS.join(",")}]::bigint[])` : "";
  // Las tandas se fijan ANTES de borrar nada: después de borrar sus preguntas ya no
  // se las encuentra por la marca (así quedaban tandas publicadas huérfanas). En
  // modo réplica no corren las cascadas: cada tabla se borra explícitamente.
  sqlOk(`set session_replication_role = replica;
create temp table des_prueba as ${DE_PRUEBA}${extra};
do $do$ begin if to_regclass('public.trivia_partida_totales') is not null then create temp table meses_tocados as select distinct mes from trivia_partida_totales where desafio_id in (select desafio_id from des_prueba); delete from trivia_partida_totales where desafio_id in (select desafio_id from des_prueba); delete from trivia_desafios_totalizados where desafio_id in (select desafio_id from des_prueba); delete from trivia_mensual where mes in (select mes from meses_tocados); insert into trivia_mensual (mes, user_id, aciertos, us, partidas) select t.mes, t.user_id, sum(t.aciertos), sum(t.us), count(*) from trivia_partida_totales t where t.mes in (select mes from meses_tocados) group by t.mes, t.user_id; drop table meses_tocados; end if; end $do$;
delete from trivia_respuestas where partida_id in (select id from trivia_partidas where desafio_id in (select desafio_id from des_prueba));
delete from trivia_partidas where desafio_id in (select desafio_id from des_prueba);
delete from trivia_desafio_preguntas where desafio_id in (select desafio_id from des_prueba);
delete from trivia_desafios where id in (select desafio_id from des_prueba);
delete from trivia_preguntas where texto like ${lit(MARCA + "%")};
set session_replication_role = origin;`);
}
/** Como postgres y SIN triggers: sólo para preparar casos de prueba locales. */
const sinTriggers = (sql) => sqlOk(`set session_replication_role = replica; ${sql}; set session_replication_role = origin;`);
/** Una tanda PUBLICADA para `fechaSql` con 5 preguntas nuevas: borrador → preguntas → revisada y programada. */
function crearTandaPublicada(fechaSql, plazo, et) {
  const ids = [1, 2, 3, 4, 5].map((n) => ["a", "b", "c", "d"].map((l) => `${et}${n}${l}${randomBytes(3).toString("hex")}`));
  const valores = ids.map((o, i) => `(${lit(`${MARCA} ${et} Pregunta ${i + 1}`)}, ${lit(JSON.stringify(o.map((id, k) => ({ id, texto: `Opción ${k + 1}` }))))}::jsonb, ${lit(o[0])}, ${lit(`${MARCA} Explicación ${i + 1}`)}, true)`).join(",");
  const id = Number(sqlOk(`with q as (insert into trivia_preguntas (texto, opciones, correcta_id, explicacion, lista) values ${valores} returning id, texto),
d as (insert into trivia_desafios (plazo_ms) values (${plazo}) returning id),
x as (insert into trivia_desafio_preguntas (desafio_id, orden, pregunta_id)
      select d.id, substring(q.texto from 'Pregunta (\\d)')::int, q.id from d, q returning desafio_id)
select distinct desafio_id from x;`));
  sqlOk(`update trivia_desafios set estado = 'programada', revisada_en = now(), programada_en = now(), fecha = ${fechaSql} where id = ${id}`);
  return { id, ids };
}
/** RELOJ DE PRUEBA (sólo local): reemplaza trivia_hoy_ar() y/o el cierre de una fecha.
 *  restaurarReloj() vuelve a aplicar la 026, que redefine las funciones originales. */
function fijarReloj({ hoy = null, cierre = null } = {}) {
  if (hoy) sqlOk(`create or replace function trivia_hoy_ar() returns date language sql stable as $f$ select ${lit(hoy)}::date $f$`);
  if (cierre) sqlOk(`create or replace function trivia_cierre(p_fecha date) returns timestamptz language sql stable as $f$
  select case when p_fecha = ${lit(cierre.fecha)}::date then ${lit(cierre.en)}::timestamptz
              else ((p_fecha + 1)::timestamp + interval '30 minutes') at time zone 'America/Argentina/Buenos_Aires' end $f$`);
}
const restaurarReloj = () => aplicarArchivo("supabase/migrations/026_trivia_partidas.sql");
const enSegundos = (s) => sqlOk(`select to_char((clock_timestamp() + interval '${s} seconds') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`);
const ayerReal = () => sqlOk("select (trivia_hoy_ar() - 1)::text");
const partidaDirecta = (desafio, uid) => sqlOk(`insert into trivia_partidas (desafio_id, user_id) values (${desafio}, ${lit(uid)}) returning id`);
const OPCIONES = [1, 2, 3, 4, 5].map((n) => ["a", "b", "c", "d"].map((l) => `p${n}${l}${randomBytes(4).toString("hex")}`));
function crearFixtures() {
  const otros = Number(sqlOk("select count(*) from trivia_desafios where fecha = trivia_hoy_ar()"));
  if (otros) throw new Error("Ya hay un desafío de hoy que no es de esta batería: no se toca.");
  const valores = OPCIONES.map((ids, i) => `(${lit(`${MARCA} Pregunta ${i + 1}`)}, ${lit(JSON.stringify(ids.map((id, k) => ({ id, texto: `Opción ${k + 1}` }))))}::jsonb, ${lit(ids[0])}, ${lit(`${MARCA} Explicación ${i + 1}`)}, true)`).join(",");
  const id = Number(sqlOk(`with q as (insert into trivia_preguntas (texto, opciones, correcta_id, explicacion, lista) values ${valores} returning id, texto),
d as (insert into trivia_desafios (plazo_ms) values (${PLAZO_MS}) returning id),
x as (insert into trivia_desafio_preguntas (desafio_id, orden, pregunta_id)
      select d.id, substring(q.texto from 'Pregunta (\\d)')::int, q.id from d, q returning desafio_id)
select distinct desafio_id from x;`));
  // Revisada y programada para hoy: publicada (E-04).
  sqlOk(`update trivia_desafios set estado = 'programada', revisada_en = now(), programada_en = now(), fecha = trivia_hoy_ar() where id = ${id}`);
  return id;
}

// --- TOTP (RFC 6238), para la cuenta admin con dos factores ------------------------
function base32(s) {
  const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of s.replace(/=+$/, "").toUpperCase()) bits += a.indexOf(c).toString(2).padStart(5, "0");
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
function totp(secreto) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", base32(secreto)).update(b).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

// --- Cuentas y llamadas ------------------------------------------------------------
const cuentas = [];
async function cuenta(et) {
  const email = `trivia-${et}-${Date.now()}-${randomBytes(3).toString("hex")}@banco.test`;
  const password = `Pa-${randomBytes(15).toString("base64url")}`;
  const { data, error } = await srv.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  cuentas.push(data.user.id);
  return { uid: data.user.id, dispositivo: () => sesion(email, password) };
}
/** Admin con DOS factores TOTP y sesión aal2: lo que exige is_admin_mfa(). */
async function admin() {
  const c = await cuenta("admin");
  sqlOk(`update public.profiles set is_admin = true where id = ${lit(c.uid)}`);
  const cli = await c.dispositivo();
  for (let i = 0; i < 2; i++) {
    const en = await cli.auth.mfa.enroll({ factorType: "totp", friendlyName: `f${i}-${randomBytes(2).toString("hex")}` });
    if (en.error) throw en.error;
    const ch = await cli.auth.mfa.challenge({ factorId: en.data.id });
    if (ch.error) throw ch.error;
    const v = await cli.auth.mfa.verify({ factorId: en.data.id, challengeId: ch.data.id, code: totp(en.data.totp.secret) });
    if (v.error) throw v.error;
  }
  return cli;
}
async function sesion(email, password) {
  const cli = createClient(URL_API, ANON, opc);
  const s = await cli.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  return cli;
}
let llamadas = 0;
async function rpc(cli, fn, args) {
  llamadas++;
  const { data, error } = await cli.rpc(fn, args);
  if (error) { const e = new Error(error.message); e.pg = error; throw e; }
  return data;
}
async function rechaza(promesa, patron) {
  await assert.rejects(promesa, (e) => { assert.match(String(e.message), patron); return true; });
}
const empezar = (cli) => rpc(cli, "trivia_empezar", { p_desafio: DESAFIO });
const entregar = (cli, p, o) => rpc(cli, "trivia_entregar", { p_partida: p, p_orden: o });
const responder = (cli, p, o, op, id = randomUUID()) => rpc(cli, "trivia_responder", { p_partida: p, p_orden: o, p_opcion: op, p_id_intento: id });
const estado = (cli, p) => rpc(cli, "trivia_estado", { p_partida: p });
const fila = (e, o) => e.preguntas.find((x) => x.orden === o);
/** Espera hasta pasar el vencimiento de una entrega, medido con el reloj del SERVIDOR. */
const hastaVencer = (ent, extra = 300) => esperar(Date.parse(ent.vence_en) - Date.parse(ent.servidor_ahora) + extra);
/** Una cuenta con su partida y la pregunta 1 entregada. */
async function conPregunta1(et) {
  const c = await cuenta(et); const cli = await c.dispositivo();
  const p = (await empezar(cli)).partida;
  const e1 = await entregar(cli, p, 1);
  return { c, cli, p, e1, ids: e1.opciones.map((o) => o.id) };
}

// ====================================================================================
// Base local: se rehace la 026 entera (bajada + subida), así cualquier cambio de
// esquema se prueba desde cero. Sólo local; borra datos de trivia de la base local.
// La 027 (ranking) depende de la 026: se baja antes y se vuelve a aplicar después.
aplicarArchivo("supabase/migrations/027_trivia_ranking_down.sql");
aplicarArchivo("supabase/migrations/026_trivia_partidas_down.sql");
aplicarArchivo("supabase/migrations/026_trivia_partidas.sql");
aplicarArchivo("supabase/migrations/027_trivia_ranking.sql");
limpiarFixtures();
// E-07: el área nace apagada; la batería la enciende y la deja apagada al final.
const area = (activo) => sqlOk(`update juegos_config set activo = ${activo ? "true" : "false"} where clave = 'yump_play'`);
area(true);
const DESAFIO = crearFixtures();
console.log(`desafío de prueba #${DESAFIO} · plazo ${PLAZO_MS} ms\n`);

try {
  await prueba("B1 · banco: sólo el admin con MFA lee y escribe; un borrador puede estar incompleto; una lista, no", async () => {
    const anon = createClient(URL_API, ANON, opc);
    const comun = await (await cuenta("b1")).dispositivo();
    const lecturaAnon = await anon.from("trivia_preguntas").select("id").limit(1);
    assert.ok(lecturaAnon.error || lecturaAnon.data.length === 0, "anon no ve el banco");
    const lecturaComun = await comun.from("trivia_preguntas").select("id, correcta_id");
    assert.ok(!lecturaComun.error); assert.equal(lecturaComun.data.length, 0, "una cuenta común no ve ninguna pregunta (ni las correctas)");
    const altaComun = await comun.from("trivia_preguntas").insert({ texto: `${MARCA} intrusa` });
    assert.ok(altaComun.error, "una cuenta común no puede crear");
    const adm = await admin();
    const borrador = await adm.from("trivia_preguntas").insert({ texto: `${MARCA} borrador` }).select("id, lista").single();
    assert.ok(!borrador.error, borrador.error?.message); assert.equal(borrador.data.lista, false);
    const listaIncompleta = await adm.from("trivia_preguntas").update({ lista: true }).eq("id", borrador.data.id);
    assert.ok(listaIncompleta.error, "una lista incompleta la rechaza la base");
    const ids = ["b1a0000001", "b1b0000002", "b1c0000003", "b1d0000004"];
    const correctaAjena = await adm.from("trivia_preguntas").update({ opciones: ids.map((id, k) => ({ id, texto: `O${k}` })), correcta_id: "otra" }).eq("id", borrador.data.id);
    assert.ok(correctaAjena.error, "la correcta tiene que ser una de las opciones");
    const ok = await adm.from("trivia_preguntas").update({ opciones: ids.map((id, k) => ({ id, texto: `O${k}` })), correcta_id: ids[2], lista: true }).eq("id", borrador.data.id).select("lista, actualizada_en, creada_en").single();
    assert.ok(!ok.error, ok.error?.message); assert.equal(ok.data.lista, true);
    assert.ok(Date.parse(ok.data.actualizada_en) >= Date.parse(ok.data.creada_en));
    const sinMfa = await (await cuenta("b1-sinmfa")).dispositivo();
    assert.equal((await sinMfa.from("trivia_preguntas").select("id")).data.length, 0, "admin sin MFA (o común) no ve nada");
    const borrar = await adm.from("trivia_preguntas").delete().eq("id", borrador.data.id);
    assert.ok(borrar.error || (await adm.from("trivia_preguntas").select("id").eq("id", borrador.data.id)).data.length === 1, "no hay DELETE");
  });

  await prueba("B2 · una tanda sólo acepta preguntas listas", async () => {
    const id = sqlOk(`insert into trivia_preguntas (texto) values (${lit(MARCA + " suelta")}) returning id`);
    const tanda = Number(sqlOk("insert into trivia_desafios default values returning id")); TANDAS.push(tanda);
    const r = await psqlAsync(`insert into trivia_desafio_preguntas (desafio_id, orden, pregunta_id) values (${tanda}, 1, ${lit(id)});`);
    assert.notEqual(r.status, 0); assert.match(r.stderr, /trivia_pregunta_no_lista/);
  });

  await prueba("H1 · trivia_hoy: el invitado ve si hay desafío (sin preguntas); la cuenta, si ya tiene partida", async () => {
    const anon = createClient(URL_API, ANON, opc);
    const h = await rpc(anon, "trivia_hoy", {});
    assert.equal(h.hay_desafio, true); assert.equal(h.desafio, DESAFIO); assert.equal(h.partida, null);
    assert.deepEqual(Object.keys(h).sort(), ["activa", "anterior", "desafio", "fecha", "hay_desafio", "partida", "plazo_ms"]);
    assert.equal(h.activa, true);
    assert.equal(h.anterior, null);
    const c = await cuenta("h1"); const cli = await c.dispositivo();
    assert.equal((await rpc(cli, "trivia_hoy", {})).partida, null, "consultar no crea la partida");
    const p = (await empezar(cli)).partida;
    assert.equal((await rpc(cli, "trivia_hoy", {})).partida, p);
  });

  await prueba("E1 · pedir de nuevo una pregunta entregada devuelve la MISMA, con el mismo inicio y vencimiento", async () => {
    const { cli, p, e1 } = await conPregunta1("e1");
    await esperar(400);
    const otra = await entregar(cli, p, 1);
    assert.equal(otra.reentrega, true);
    assert.equal(otra.entregada_en, e1.entregada_en);
    assert.equal(otra.vence_en, e1.vence_en);
    assert.deepEqual(otra.opciones, e1.opciones, "mismas opciones, mismo orden");
    assert.equal(e1.plazo_ms, PLAZO_MS);
    const empez = await empezar(cli);
    assert.equal(empez.partida, p); assert.equal(empez.nueva, false, "empezar de nuevo devuelve la misma partida");
  });

  await prueba("E2 · nunca entrega preguntas futuras ni la siguiente con la actual abierta; sin la correcta", async () => {
    const { cli, p, e1 } = await conPregunta1("e2");
    await rechaza(entregar(cli, p, 3), /trivia_pregunta_futura/);
    await rechaza(entregar(cli, p, 2), /trivia_pregunta_en_curso/);
    await rechaza(entregar(cli, p, 6), /trivia_orden_invalido/);
    const texto = JSON.stringify(e1);
    assert.doesNotMatch(texto, /correcta|explicacion/i, "la entrega no trae la correcta ni la explicación");
    assert.deepEqual(Object.keys(e1.opciones[0]).sort(), ["id", "texto"]);
  });

  await prueba("E3 · dos dispositivos piden la misma pregunta a la vez: una sola entrega, un solo reloj", async () => {
    const c = await cuenta("e3"); const a = await c.dispositivo(); const b = await c.dispositivo();
    const p = (await empezar(a)).partida;
    assert.equal((await empezar(b)).partida, p, "el segundo dispositivo recupera la misma partida");
    const [x, y] = await Promise.all([entregar(a, p, 1), entregar(b, p, 1)]);
    assert.equal(x.entregada_en, y.entregada_en);
    assert.equal(x.vence_en, y.vence_en);
    assert.equal([x.reentrega, y.reentrega].filter(Boolean).length, 1, "una entregó y la otra recibió la misma");
  });

  await prueba("R1 · reintento de la misma respuesta: la recupera, no la duplica ni mueve el tiempo", async () => {
    const { cli, p, ids } = await conPregunta1("r1");
    const id = randomUUID();
    const r1 = await responder(cli, p, 1, ids[2], id);
    assert.equal(r1.resultado, "aceptada");
    const r2 = await responder(cli, p, 1, ids[2], id);
    assert.equal(r2.resultado, "recuperada");
    assert.equal(r2.recibida_en, r1.recibida_en);
    assert.equal(r2.opcion, ids[2]);
  });

  await prueba("R2 · respuestas distintas simultáneas: se fija UNA y la otra recibe la guardada", async () => {
    const { cli, p, ids } = await conPregunta1("r2");
    const rs = await Promise.all([responder(cli, p, 1, ids[0]), responder(cli, p, 1, ids[1]), responder(cli, p, 1, ids[2])]);
    const aceptadas = rs.filter((r) => r.resultado === "aceptada");
    assert.equal(aceptadas.length, 1, JSON.stringify(rs.map((r) => r.resultado)));
    for (const r of rs) assert.equal(r.opcion, aceptadas[0].opcion, "todas devuelven la opción fijada");
    assert.equal(fila(await estado(cli, p), 1).opcion, aceptadas[0].opcion);
  });

  await prueba("R3 · dos dispositivos sobre la misma partida responden distinto a la vez: gana una, nadie la cambia", async () => {
    const c = await cuenta("r3"); const a = await c.dispositivo(); const b = await c.dispositivo();
    const p = (await empezar(a)).partida;
    const ids = (await entregar(a, p, 1)).opciones.map((o) => o.id);
    assert.deepEqual((await entregar(b, p, 1)).opciones.map((o) => o.id), ids);
    const [x, y] = await Promise.all([responder(a, p, 1, ids[0]), responder(b, p, 1, ids[3])]);
    assert.deepEqual([x.resultado, y.resultado].sort(), ["aceptada", "ya_respondida"]);
    assert.equal(x.opcion, y.opcion);
    const tarde = await responder(b, p, 1, ids[1]);
    assert.equal(tarde.resultado, "ya_respondida"); assert.equal(tarde.opcion, x.opcion);
  });

  await prueba("R4 · respuesta recibida y confirmación perdida: el estado la muestra y el reintento la recupera", async () => {
    const { cli, p, ids } = await conPregunta1("r4");
    const id = randomUUID();
    await responder(cli, p, 1, ids[1], id);            // la confirmación «se pierde»: no se mira
    const f = fila(await estado(cli, p), 1);
    assert.equal(f.estado, "respondida"); assert.equal(f.opcion, ids[1]);
    const r = await responder(cli, p, 1, ids[1], id);
    assert.equal(r.resultado, "recuperada"); assert.equal(r.recibida_en, f.recibida_en);
  });

  await prueba("R5 · reenvío DESPUÉS del vencimiento de una respuesta guardada a tiempo: se recupera y no cambia", async () => {
    const { cli, p, e1, ids } = await conPregunta1("r5");
    const id = randomUUID();
    const r1 = await responder(cli, p, 1, ids[3], id);
    assert.equal(r1.resultado, "aceptada");
    await hastaVencer(e1);
    const r2 = await responder(cli, p, 1, ids[3], id);
    assert.equal(r2.resultado, "recuperada"); assert.equal(r2.recibida_en, r1.recibida_en);
    const r3 = await responder(cli, p, 1, ids[0], randomUUID());
    assert.equal(r3.resultado, "ya_respondida"); assert.equal(r3.opcion, ids[3]);
    assert.ok(Date.parse(r1.recibida_en) <= Date.parse(e1.vence_en));
  });

  await prueba("R6 · respuesta NUEVA fuera de plazo: no se registra; tras el margen queda agotada e inmutable", async () => {
    const { cli, p, e1, ids } = await conPregunta1("r6");
    await hastaVencer(e1);
    const r = await responder(cli, p, 1, ids[0]);
    assert.equal(r.resultado, "fuera_de_plazo");
    assert.ok(Date.parse(r.t0) > Date.parse(r.vence_en));
    let f = fila(await estado(cli, p), 1);
    assert.equal(f.estado, "vencida"); assert.equal(f.opcion, null, "no quedó ninguna opción");
    const e2 = await entregar(cli, p, 2);
    assert.equal(e2.reentrega, false, "la vencida habilita la siguiente");
    const fisico = sqlOk(`select estado from trivia_respuestas where partida_id = ${lit(p)} and orden = 1`);
    assert.equal(fisico, "entregada", "antes del margen no se marca: no le gana a una respuesta en vuelo");
    await esperar(Date.parse(e1.vence_en) + 10_000 - Date.parse(e2.servidor_ahora) + 400);
    f = fila(await estado(cli, p), 1);
    assert.equal(f.estado, "agotada");
    assert.equal((await responder(cli, p, 1, ids[0])).resultado, "fuera_de_plazo");
    const cambio = await psqlAsync(`update trivia_respuestas set estado = 'respondida', opcion_id = ${lit(ids[0])}, recibida_en = entregada_en, id_intento = gen_random_uuid() where partida_id = ${lit(p)} and orden = 1;`);
    assert.notEqual(cambio.status, 0); assert.match(cambio.stderr, /trivia_respuesta_cerrada/, "ni como postgres se reescribe");
    const res = await rpc(cli, "trivia_resultado", { p_partida: p });
    assert.equal(res.listo, false, "con preguntas sin entregar no hay resultado");
  });

  await prueba("R7 · última pregunta agotada: resultado PENDIENTE sin soluciones ni puntaje, y después DEFINITIVO", async () => {
    const c = await cuenta("r7"); const cli = await c.dispositivo();
    const p = (await empezar(cli)).partida;
    for (let o = 1; o <= 4; o++) {
      const e = await entregar(cli, p, o);
      assert.equal((await responder(cli, p, o, OPCIONES[o - 1][0])).resultado, "aceptada");
    }
    const e5 = await entregar(cli, p, 5);
    await hastaVencer(e5);
    const pendiente = await rpc(cli, "trivia_resultado", { p_partida: p });
    assert.equal(pendiente.listo, false);
    assert.deepEqual(Object.keys(pendiente).sort(), ["listo", "preguntas_cerradas", "reintentar_desde", "servidor_ahora"], "sólo el estado: ni soluciones, ni aciertos, ni tiempo");
    assert.equal(pendiente.preguntas_cerradas, 4);
    const esperaMs = Date.parse(pendiente.reintentar_desde) - Date.parse(e5.vence_en);
    assert.equal(esperaMs, 10_000, "reintentar desde vence_en + margen de cierre");
    assert.doesNotMatch(JSON.stringify(pendiente), /correcta|aciertos|total|explicacion/);
    // Una respuesta nueva ya no entra, aunque el resultado todavía no esté.
    assert.equal((await responder(cli, p, 5, e5.opciones[0].id)).resultado, "fuera_de_plazo");
    await esperar(Date.parse(pendiente.reintentar_desde) - Date.parse(e5.vence_en) + 300);
    const final = await rpc(cli, "trivia_resultado", { p_partida: p });
    assert.equal(final.listo, true);
    assert.equal(final.aciertos, 4);
    const q5 = final.preguntas.find((q) => q.orden === 5);
    assert.equal(q5.estado, "agotada");
    assert.equal(q5.us, PLAZO_MS * 1000, "la agotada suma el plazo completo");
    assert.equal(final.total_decimas, totalDecimas(final.preguntas.map((q) => q.us)));
  });

  await prueba("C1 · espera por bloqueo: se registra el INICIO de ejecución; la espera no cuenta y no la rechaza", async () => {
    // Plazo de 6 s sólo para este caso: con la máquina cargada, arrancar la otra
    // sesión puede tardar; 6 s + 0,8 s de traba siguen debajo del lock_timeout (8 s).
    const PLAZO_C = 6000;
    sinTriggers(`update trivia_desafios set plazo_ms = ${PLAZO_C} where id = ${DESAFIO}`);
    let datos;
    try { datos = await conPregunta1("c1"); } finally { sinTriggers(`update trivia_desafios set plazo_ms = ${PLAZO_MS} where id = ${DESAFIO}`); }
    const { cli, p, e1, ids } = datos;
    // Otra transacción toma la fila y la retiene hasta DESPUÉS del vencimiento.
    const retener = (PLAZO_C + 800) / 1000;
    const traba = psqlAsync(`begin; select 1 from trivia_respuestas where partida_id = ${lit(p)} and orden = 1 for update; select pg_sleep(${retener}); select 'SOLTO|' || (extract(epoch from clock_timestamp()) * 1000)::bigint; commit;`);
    await hastaQueDuerma();
    const antes = Date.now();
    const r = await responder(cli, p, 1, ids[1]);
    const espera = Date.now() - antes;
    const t = await traba;
    const solto = Number(t.stdout.split("\n").find((l) => l.startsWith("SOLTO|")).slice(6));
    assert.ok(Number.isFinite(solto), "la traba informó cuándo soltó");
    assert.equal(r.resultado, "aceptada");
    assert.ok(espera >= 1000, `la llamada esperó el bloqueo (${espera} ms)`);
    assert.ok(Date.parse(r.recibida_en) < solto, "recibida_en es anterior a que se soltara el bloqueo");
    assert.ok(Date.parse(r.recibida_en) <= Date.parse(e1.vence_en), "y anterior al vencimiento");
    assert.ok(r.ms < PLAZO_C, `el tiempo registrado (${Math.round(r.ms)} ms) no incluye la espera`);
    assert.ok(solto > Date.parse(e1.vence_en), "la traba se soltó DESPUÉS del vencimiento");
  });

  await prueba("C2 · dos sentencias superpuestas sobre la misma fila: la segunda reevalúa y no pisa", async () => {
    sinTriggers(`update trivia_desafios set plazo_ms = 6000 where id = ${DESAFIO}`);
    let datos;
    try { datos = await conPregunta1("c2"); } finally { sinTriggers(`update trivia_desafios set plazo_ms = ${PLAZO_MS} where id = ${DESAFIO}`); }
    const { c, cli, p, ids } = datos;
    const id1 = randomUUID();
    const primera = psqlAsync(`begin;
set local role authenticated;
select set_config('request.jwt.claims', ${lit(JSON.stringify({ sub: c.uid, role: "authenticated" }))}, true);
select 'R1|' || trivia_responder(${lit(p)}, 1, ${lit(ids[0])}, ${lit(id1)})::text;
select pg_sleep(1.5);
commit;`);
    await hastaQueDuerma();
    const segunda = await responder(cli, p, 1, ids[2]);     // queda esperando el bloqueo de la primera
    const r1 = JSON.parse((await primera).stdout.split("\n").find((l) => l.startsWith("R1|")).slice(3));
    assert.equal(r1.resultado, "aceptada");
    assert.equal(segunda.resultado, "ya_respondida");
    assert.equal(segunda.opcion, ids[0], "devuelve la de la primera");
  });

  await prueba("P1 · precisión: suma primero y redondea una vez, igual en la base y en el núcleo", async () => {
    const c = await cuenta("p1"); const cli = await c.dispositivo();
    const p = (await empezar(cli)).partida;
    const correctas = [];
    for (let o = 1; o <= 5; o++) {
      const e = await entregar(cli, p, o);
      const op = o % 2 ? OPCIONES[o - 1][0] : e.opciones.find((x) => x.id !== OPCIONES[o - 1][0]).id;
      if (o % 2) correctas.push(o);
      assert.equal((await responder(cli, p, o, op)).resultado, "aceptada");
    }
    const res = await rpc(cli, "trivia_resultado", { p_partida: p });
    assert.equal(res.listo, true);
    assert.equal(res.aciertos, correctas.length);
    const us = res.preguntas.map((q) => q.us);
    assert.equal(res.total_us, us.reduce((a, b) => a + b, 0));
    assert.equal(res.total_decimas, totalDecimas(us), "la base y lib/trivia/tiempo-nucleo.ts dan lo mismo");
    // Tiempos fabricados: 5 × 1,01 s. Por pregunta daría 5,5 s; la regla da 5,1 s.
    const d = await cuenta("p1b"); const cli2 = await d.dispositivo();
    const p2 = (await empezar(cli2)).partida;
    sqlOk(`insert into trivia_respuestas (partida_id, orden, pregunta_id, opciones_orden, entregada_en, vence_en, estado, opcion_id, recibida_en, id_intento)
select ${lit(p2)}, dp.orden, dp.pregunta_id, array(select o->>'id' from jsonb_array_elements(q.opciones) o),
       t.base, t.base + interval '3 seconds', 'respondida', q.correcta_id, t.base + interval '1.01 seconds', gen_random_uuid()
  from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id,
       lateral (select now() - interval '1 hour' + dp.orden * interval '1 minute' as base) t
 where dp.desafio_id = ${DESAFIO};`);
    const res2 = await rpc(cli2, "trivia_resultado", { p_partida: p2 });
    assert.equal(res2.total_us, 5_050_000);
    assert.equal(res2.total_decimas, 51);
    assert.equal(res2.aciertos, 5);
  });

  await prueba("S1 · permisos: anon no llama, otra cuenta no ve la partida, las tablas están cerradas, una opción inválida no consume", async () => {
    const { cli, p, ids } = await conPregunta1("s1");
    const anon = createClient(URL_API, ANON, opc);
    await rechaza(entregar(anon, p, 1), /permission denied|trivia_sin_sesion/);
    const intruso = await (await cuenta("s1-otra")).dispositivo();
    await rechaza(entregar(intruso, p, 1), /trivia_partida_inexistente/);
    await rechaza(responder(intruso, p, 1, ids[0]), /trivia_partida_inexistente/);
    const { error } = await cli.from("trivia_respuestas").select("*").limit(1);
    assert.ok(error, "un select directo a la tabla falla");
    await rechaza(responder(cli, p, 1, "no-es-una-opcion"), /trivia_opcion_invalida/);
    await rechaza(rpc(cli, "trivia_responder", { p_partida: p, p_orden: 1, p_opcion: ids[0], p_id_intento: null }), /trivia_intento_invalido/);
    assert.equal(fila(await estado(cli, p), 1).estado, "entregada", "sigue abierta");
    await rechaza(responder(cli, p, 2, ids[0]), /trivia_pregunta_no_entregada/);
  });

  await prueba("M1 · recorrido típico y con recuperación: llamadas y escrituras de fila (local, sin red real)", async () => {
    const c = await cuenta("m1"); const cli = await c.dispositivo();
    const filas = () => Number(sqlOk(`select count(*) from trivia_respuestas r join trivia_partidas p on p.id = r.partida_id where p.user_id = ${lit(c.uid)}`));
    const antes = llamadas; const tiempos = [];
    const medir = async (f) => { const t = performance.now(); const r = await f(); tiempos.push(performance.now() - t); return r; };
    const p = (await medir(() => empezar(cli))).partida;
    for (let o = 1; o <= 5; o++) {
      const e = await medir(() => entregar(cli, p, o));
      const id = randomUUID();
      await medir(() => responder(cli, p, o, e.opciones[0].id, id));
      if (o === 3) await medir(() => responder(cli, p, o, e.opciones[0].id, id)); // confirmación perdida: un reintento
    }
    await medir(() => rpc(cli, "trivia_resultado", { p_partida: p }));
    const n = llamadas - antes;
    assert.equal(n, 13, "1 empezar + 5 entregar + 5 responder + 1 reintento + 1 resultado");
    assert.equal(filas(), 5);
    tiempos.sort((a, b) => a - b);
    const med = tiempos[Math.floor(tiempos.length / 2)], max = tiempos[tiempos.length - 1];
    console.log(`   llamadas: ${n} (12 sin el reintento) · escrituras de fila: 1 partida + 5 entregas + 5 respuestas = 11; el reintento no escribe`);
    console.log(`   duración por llamada en esta máquina (NO es latencia de red): mediana ${med.toFixed(0)} ms, máxima ${max.toFixed(0)} ms`);
  });
  await prueba("A1 · abandono: al cierre, las no entregadas y la vencida suman cero y el plazo completo; el vencimiento no supera el cierre", async () => {
    const PLAZO_A1 = 10_000;   // largo a propósito: el cierre (a ~4 s) tiene que caer antes del vencimiento
    const Y = crearTandaPublicada(`${lit(ayerReal())}::date`, PLAZO_A1, "ab");
    try {
      fijarReloj({ cierre: { fecha: ayerReal(), en: await enSegundos(60) } });
      const c = await cuenta("a1"); const cli = await c.dispositivo();
      const p = partidaDirecta(Y.id, c.uid);                       // la empezó «ayer»
      await entregar(cli, p, 1);
      const r1 = await responder(cli, p, 1, Y.ids[0][0]);           // correcta, se conserva
      assert.equal(r1.resultado, "aceptada");
      // El cierre llega en ~4 s: la pregunta 2 (plazo 10 s) vence AL CIERRE, no después.
      const cierreEn = await enSegundos(4);
      fijarReloj({ cierre: { fecha: ayerReal(), en: cierreEn } });
      const e2 = await entregar(cli, p, 2);
      assert.equal(Date.parse(e2.vence_en), Date.parse(cierreEn), "vence_en = cierre");
      await esperar(Date.parse(cierreEn) - Date.parse(e2.servidor_ahora) + 300);
      await rechaza(entregar(cli, p, 3), /trivia_desafio_cerrado/);
      assert.equal((await responder(cli, p, 2, e2.opciones[0].id)).resultado, "fuera_de_plazo", "desde el cierre no entran respuestas nuevas");
      const pendiente = await rpc(cli, "trivia_resultado", { p_partida: p });
      assert.equal(pendiente.listo, false, "dentro del margen de cierre todavía no hay resultado");
      await esperar(Date.parse(cierreEn) + 10_000 - Date.parse(pendiente.servidor_ahora) + 400);
      const res = await rpc(cli, "trivia_resultado", { p_partida: p });
      assert.equal(res.listo, true);
      assert.equal(res.aciertos, 1);
      assert.equal(res.no_entregadas, 3);
      const [q1, q2, ...resto] = res.preguntas;
      assert.equal(q1.estado, "correcta"); assert.equal(q1.us, Math.round(r1.ms * 1000));
      assert.equal(q2.estado, "agotada"); assert.equal(q2.us, PLAZO_A1 * 1000, "plazo COMPLETO, no el vencimiento recortado");
      for (const q of resto) { assert.equal(q.estado, "agotada"); assert.equal(q.entregada, false); assert.equal(q.us, PLAZO_A1 * 1000); }
      assert.equal(res.total_us, q1.us + 4 * PLAZO_A1 * 1000);
    } finally { restaurarReloj(); }
  });

  await prueba("A2 · cambio de día y de mes: la partida empezada se continúa hasta el cierre y pertenece a su fecha", async () => {
    const FECHA = "2030-12-31";                                     // fin de mes y de año, lejos del calendario real
    const M = crearTandaPublicada(`${lit(FECHA)}::date`, PLAZO_MS, "mes");
    try {
      fijarReloj({ hoy: "2031-01-01", cierre: { fecha: FECHA, en: await enSegundos(120) } });
      const c = await cuenta("a2"); const cli = await c.dispositivo();
      const p = partidaDirecta(M.id, c.uid);
      await entregar(cli, p, 1);                                   // se consumió el 31/12
      const h = await rpc(cli, "trivia_hoy", {});
      assert.equal(h.anterior?.partida, p, "el 1/1 antes de las 00:30 la ofrece para continuar");
      assert.equal(h.anterior.fecha, FECHA);
      for (let o = 1; o <= 5; o++) {
        const e = await entregar(cli, p, o);
        assert.equal((await responder(cli, p, o, e.opciones[0].id)).resultado, "aceptada");
      }
      const res = await rpc(cli, "trivia_resultado", { p_partida: p });
      assert.equal(res.listo, true); assert.equal(res.fecha, FECHA, "pertenece a la fecha (y al mes) del desafío");
      assert.equal((await rpc(cli, "trivia_hoy", {})).anterior, null, "terminada, ya no se ofrece");
      // Sin entregas el intento no se consumió (P-01): no hay nada que continuar ni empezar.
      const d = await cuenta("a2b"); const cli2 = await d.dispositivo();
      partidaDirecta(M.id, d.uid);
      assert.equal((await rpc(cli2, "trivia_hoy", {})).anterior, null);
      await rechaza(rpc(cli2, "trivia_empezar", { p_desafio: M.id }), /trivia_desafio_no_vigente/, "el desafío de ayer no se empieza");
    } finally { restaurarReloj(); }
    assert.equal(sqlOk("select trivia_cierre('2026-11-30')::text"), "2026-12-01 03:30:00+00", "00:30 de Argentina = 03:30 UTC");
  });

  await prueba("T1 · tandas: revisión explícita para programar, editar invalida, desprogramar antes del día, publicada inmutable", async () => {
    const adm = await admin();
    const comun = await (await cuenta("t1-comun")).dispositivo();
    await rechaza(rpc(comun, "trivia_admin_tandas", { p_desde: "2026-01-01", p_hasta: "2026-12-31" }), /trivia_sin_permiso/);
    const preg = sqlOk(`insert into trivia_preguntas (texto, opciones, correcta_id, explicacion, lista)
      select ${lit(MARCA + " T1 ")} || n, jsonb_build_array(jsonb_build_object('id','t1'||n||'a','texto','A'), jsonb_build_object('id','t1'||n||'b','texto','B'),
             jsonb_build_object('id','t1'||n||'c','texto','C'), jsonb_build_object('id','t1'||n||'d','texto','D')), 't1'||n||'a', 'Exp', true
        from generate_series(1, 6) n returning id`).split("\n");
    const t = await rpc(adm, "trivia_admin_crear_tanda", {}); TANDAS.push(t.id);
    await rpc(adm, "trivia_admin_armar", { p_desafio: t.id, p_preguntas: preg.slice(0, 4) });
    await rechaza(rpc(adm, "trivia_admin_marcar_revisada", { p_desafio: t.id }), /trivia_tanda_incompleta/);
    let x = await rpc(adm, "trivia_admin_armar", { p_desafio: t.id, p_preguntas: preg.slice(0, 5) });
    assert.equal(x.estado, "borrador");
    await rechaza(rpc(adm, "trivia_admin_programar", { p_desafio: t.id, p_fecha: "2031-03-01" }), /trivia_tanda_sin_revisar/);
    x = await rpc(adm, "trivia_admin_marcar_revisada", { p_desafio: t.id });
    assert.equal(x.estado, "revisada");
    const hoy = sqlOk("select trivia_hoy_ar()::text");
    await rechaza(rpc(adm, "trivia_admin_programar", { p_desafio: t.id, p_fecha: hoy }), /trivia_fecha_no_futura/);
    await rechaza(rpc(adm, "trivia_admin_programar", { p_desafio: t.id, p_fecha: "2030-12-31" }), /trivia_fecha_ocupada/);
    x = await rpc(adm, "trivia_admin_programar", { p_desafio: t.id, p_fecha: "2031-03-01" });
    assert.equal(x.estado, "programada"); assert.equal(x.publicada, false);
    // Editar una pregunta después de revisar: pierde la revisión y la programación.
    const ed = await adm.from("trivia_preguntas").update({ texto: `${MARCA} T1 editada` }).eq("id", preg[2]);
    assert.ok(!ed.error, ed.error?.message);
    const listado = (await rpc(adm, "trivia_admin_tandas", { p_desde: "2031-01-01", p_hasta: "2031-12-31" })).tandas;
    const tras = listado.find((y) => y.id === t.id);
    assert.equal(tras.estado, "borrador"); assert.equal(tras.fecha, null);
    // Rearmar también invalida.
    await rpc(adm, "trivia_admin_marcar_revisada", { p_desafio: t.id });
    x = await rpc(adm, "trivia_admin_armar", { p_desafio: t.id, p_preguntas: [preg[1], preg[0], preg[2], preg[3], preg[4]] });
    assert.equal(x.estado, "borrador");
    // Desprogramar antes de su día: vuelve a revisada, sin fecha.
    await rpc(adm, "trivia_admin_marcar_revisada", { p_desafio: t.id });
    await rpc(adm, "trivia_admin_programar", { p_desafio: t.id, p_fecha: "2031-03-01" });
    x = await rpc(adm, "trivia_admin_desprogramar", { p_desafio: t.id });
    assert.equal(x.estado, "revisada"); assert.equal(x.fecha, null);
    // La tanda de HOY está publicada: nada de su contenido cambia en silencio.
    const deHoy = sqlOk(`select pregunta_id from trivia_desafio_preguntas where desafio_id = ${DESAFIO} and orden = 1`);
    const cambio = await adm.from("trivia_preguntas").update({ texto: "cambiada" }).eq("id", deHoy);
    assert.match(String(cambio.error?.message), /trivia_pregunta_publicada/);
    const correcta = await adm.from("trivia_preguntas").update({ correcta_id: OPCIONES[0][1] }).eq("id", deHoy);
    assert.match(String(correcta.error?.message), /trivia_pregunta_publicada/);
    const explicacion = await adm.from("trivia_preguntas").update({ explicacion: `${MARCA} explicación corregida` }).eq("id", deHoy);
    assert.ok(!explicacion.error, "la explicación sí se puede corregir");
    await rechaza(rpc(adm, "trivia_admin_armar", { p_desafio: DESAFIO, p_preguntas: preg.slice(0, 5) }), /trivia_tanda_publicada/);
    await rechaza(rpc(adm, "trivia_admin_desprogramar", { p_desafio: DESAFIO }), /trivia_tanda_publicada/);
    await rechaza(rpc(adm, "trivia_admin_borrar_tanda", { p_desafio: DESAFIO }), /trivia_tanda_programada/);
    const directo = await psqlAsync(`update trivia_desafios set plazo_ms = 9000 where id = ${DESAFIO};`);
    assert.match(directo.stderr, /trivia_tanda_publicada/, "ni como postgres, con los triggers activos");
    await rpc(adm, "trivia_admin_borrar_tanda", { p_desafio: t.id });
  });
  // ---------------- Invitado (P-10) ----------------
  const anonimo = () => createClient(URL_API, ANON, opc);
  const filasEnLaBase = () => sqlOk("select (select count(*) from trivia_partidas) || '/' || (select count(*) from trivia_respuestas)");

  await prueba("G1 · invitado real: preguntas de a una con token firmado, mismo reloj al re-pedir, resultado, sin escribir en la base", async () => {
    const inv = anonimo(); const antes = filasEnLaBase();
    const e1 = await rpc(inv, "trivia_invitado_entregar", { p_token: null, p_orden: 1 });
    assert.doesNotMatch(JSON.stringify(e1), /correcta|explicacion/);
    await esperar(300);
    const otra = await rpc(inv, "trivia_invitado_entregar", { p_token: e1.token, p_orden: 1 });
    assert.equal(otra.reentrega, true); assert.equal(otra.vence_en, e1.vence_en); assert.deepEqual(otra.opciones, e1.opciones);
    await rechaza(rpc(inv, "trivia_invitado_entregar", { p_token: e1.token, p_orden: 2 }), /trivia_pregunta_en_curso/);
    await rechaza(rpc(inv, "trivia_invitado_entregar", { p_token: e1.token, p_orden: 3 }), /trivia_pregunta_futura/);
    let token = e1.token, e = e1;
    for (let o = 1; o <= 5; o++) {
      if (o > 1) { e = await rpc(inv, "trivia_invitado_entregar", { p_token: token, p_orden: o }); token = e.token; }
      const op = o === 2 ? e.opciones.find((x) => x.id !== OPCIONES[1][0]).id : OPCIONES[o - 1][0];
      const r = await rpc(inv, "trivia_invitado_responder", { p_token: token, p_opcion: op });
      assert.equal(r.resultado, "aceptada"); token = r.token;
      const rep2 = await rpc(inv, "trivia_invitado_responder", { p_token: token, p_opcion: op });
      assert.equal(rep2.resultado, "recuperada", "re-enviar con el token nuevo recupera, no cambia");
    }
    const res = await rpc(inv, "trivia_invitado_resultado", { p_token: token });
    assert.equal(res.listo, true); assert.equal(res.aciertos, 4);
    assert.equal(res.total_decimas, totalDecimas(res.preguntas.map((q) => q.us)));
    assert.equal(filasEnLaBase(), antes, "el invitado no escribe nada");
    const [carga, firma] = token.split(".");
    const adulterado = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(carga, "base64url").toString()), x: "2099-01-01T00:00:00Z" })).toString("base64url") + "." + firma;
    await rechaza(rpc(inv, "trivia_invitado_responder", { p_token: adulterado, p_opcion: OPCIONES[0][0] }), /trivia_token_invalido/);
  });

  await prueba("G2 · invitado: la pregunta vencida queda agotada y la siguiente sale cuando la pide (P-03)", async () => {
    const inv = anonimo();
    const e1 = await rpc(inv, "trivia_invitado_entregar", { p_token: null, p_orden: 1 });
    await hastaVencer(e1);
    const r = await rpc(inv, "trivia_invitado_responder", { p_token: e1.token, p_opcion: e1.opciones[0].id });
    assert.equal(r.resultado, "fuera_de_plazo");
    const e2 = await rpc(inv, "trivia_invitado_entregar", { p_token: r.token, p_orden: 2 });
    assert.equal(e2.orden, 2);
    assert.ok(Date.parse(e2.entregada_en) > Date.parse(e1.vence_en), "la 2 empezó recién al pedirla");
  });

  // ---------------- Interruptor (E-07) ----------------
  await prueba("I1 · interruptor: apagado oculta y bloquea intentos nuevos; lo empezado se resuelve y los resultados propios se consultan", async () => {
    const adm = await admin();
    const comun = await (await cuenta("i1-comun")).dispositivo();
    await rechaza(rpc(comun, "juegos_admin_area", { p_activo: false }), /trivia_sin_permiso/);
    // Antes de apagar: una partida en curso (1 entregada) y otra creada sin entregas; un invitado en curso.
    const enCurso = await conPregunta1("i1-encurso");
    const c2 = await cuenta("i1-nueva"); const cli2 = await c2.dispositivo(); const p2 = (await empezar(cli2)).partida;
    const inv = anonimo(); const ei = await rpc(inv, "trivia_invitado_entregar", { p_token: null, p_orden: 1 });
    assert.deepEqual(await rpc(adm, "juegos_admin_area", { p_activo: false }), { yump_play: false });
    try {
      assert.deepEqual(await rpc(anonimo(), "juegos_estado", {}), { yump_play: false });
      assert.equal((await rpc(anonimo(), "trivia_hoy", {})).activa, false);
      const c3 = await (await cuenta("i1-tarde")).dispositivo();
      await rechaza(empezar(c3), /trivia_area_apagada/);
      await rechaza(entregar(cli2, p2, 1), /trivia_area_apagada/, "la primera entrega consumiría un intento nuevo");
      await rechaza(rpc(anonimo(), "trivia_invitado_entregar", { p_token: null, p_orden: 1 }), /trivia_area_apagada/);
      await rechaza(rpc(anonimo(), "trivia_archivo_lista", {}), /trivia_area_apagada/);
      // Lo ya empezado se resuelve.
      assert.equal((await responder(enCurso.cli, enCurso.p, 1, enCurso.ids[0])).resultado, "aceptada");
      const e2 = await entregar(enCurso.cli, enCurso.p, 2);
      assert.equal(e2.orden, 2, "una partida empezada sigue hasta el cierre del desafío");
      assert.equal((await rpc(inv, "trivia_invitado_responder", { p_token: ei.token, p_opcion: ei.opciones[0].id })).resultado, "aceptada");
      assert.ok(await estado(enCurso.cli, enCurso.p), "el estado propio se consulta");
    } finally { await rpc(adm, "juegos_admin_area", { p_activo: true }); }
  });

  // ---------------- Archivo (E-05) ----------------
  await prueba("X1 · archivo: sólo tandas con el período competitivo terminado, con soluciones, sin escribir", async () => {
    const Y = crearTandaPublicada("trivia_hoy_ar() - 3", PLAZO_MS, "arch");
    const lista = await rpc(anonimo(), "trivia_archivo_lista", {});
    assert.ok(lista.some((t) => t.desafio === Y.id), "la de ayer (cerrada a las 00:30) está en el archivo");
    assert.ok(!lista.some((t) => t.desafio === DESAFIO), "la de hoy, no");
    const t = await rpc(anonimo(), "trivia_archivo_tanda", { p_desafio: Y.id });
    assert.equal(t.preguntas.length, 5); assert.equal(t.preguntas[0].correcta, Y.ids[0][0]);
    await rechaza(rpc(anonimo(), "trivia_archivo_tanda", { p_desafio: DESAFIO }), /trivia_archivo_no_disponible/);
  });

  // ---------------- Reuso (E-02) y plazo del mes (D-06) ----------------
  await prueba("E2 · reuso a los 180 días por selección explícita; el plazo no cambia dentro de un mes", async () => {
    const adm = await admin();
    const usada = sqlOk(`select pregunta_id from trivia_desafio_preguntas where desafio_id = ${DESAFIO} and orden = 1`);
    const nuevas = sqlOk(`insert into trivia_preguntas (texto, opciones, correcta_id, explicacion, lista)
      select ${lit(MARCA + " E2 ")} || n, jsonb_build_array(jsonb_build_object('id','e2'||n||'a','texto','A'), jsonb_build_object('id','e2'||n||'b','texto','B'),
             jsonb_build_object('id','e2'||n||'c','texto','C'), jsonb_build_object('id','e2'||n||'d','texto','D')), 'e2'||n||'a', 'Exp', true
        from generate_series(1, 9) n returning id`).split("\n");
    const hoy = sqlOk("select trivia_hoy_ar()::text");
    const t = await rpc(adm, "trivia_admin_crear_tanda", {}); TANDAS.push(t.id);
    await rpc(adm, "trivia_admin_armar", { p_desafio: t.id, p_preguntas: [usada, ...nuevas.slice(0, 4)] });
    await rpc(adm, "trivia_admin_marcar_revisada", { p_desafio: t.id });
    const enPlazo = sqlOk(`select (trivia_hoy_ar() + 179)::text`), pasado = sqlOk(`select (trivia_hoy_ar() + 400)::text`);
    // D-06 primero no estorba: una fecha +179 cae en otro mes que no tiene tandas con otro plazo.
    await rechaza(rpc(adm, "trivia_admin_programar", { p_desafio: t.id, p_fecha: enPlazo }), /trivia_reuso_antes_de_180/);
    const x = await rpc(adm, "trivia_admin_programar", { p_desafio: t.id, p_fecha: pasado });
    assert.equal(x.estado, "programada", "pasados 180 días, la selección explícita alcanza");
    assert.ok(x.preguntas[0].usada_en.includes(hoy), "el panel ve dónde se usó (advertencia informativa)");
    // D-06: en el mismo mes que una tanda de 3 s, una de 20 s no se programa.
    const otraFecha = sqlOk(`select (trivia_hoy_ar() + 400 + 1)::text`);
    sinTriggers(`update trivia_desafios set plazo_ms = ${PLAZO_MS} where id = ${t.id}`);
    const u = await rpc(adm, "trivia_admin_crear_tanda", {}); TANDAS.push(u.id);
    await rpc(adm, "trivia_admin_armar", { p_desafio: u.id, p_preguntas: nuevas.slice(4, 9) });
    await rpc(adm, "trivia_admin_marcar_revisada", { p_desafio: u.id });
    const mismoMes = sqlOk(`select case when date_trunc('month', ${lit(otraFecha)}::date) = date_trunc('month', ${lit(pasado)}::date) then ${lit(otraFecha)} else (${lit(pasado)}::date - 1)::text end`);
    await rechaza(rpc(adm, "trivia_admin_programar", { p_desafio: u.id, p_fecha: mismoMes }), /trivia_plazo_distinto_en_el_mes/);
  });

  // ---------------- Anulación (P-05): al final, porque cambia la tanda de hoy ----------------
  await prueba("N1 · anulación: motivo obligatorio, una sola vez, antes del cierre mensual; excluye acierto y tiempo para todos", async () => {
    const adm = await admin();
    const c = await cuenta("n1"); const cli = await c.dispositivo();
    const p = (await empezar(cli)).partida;
    for (let o = 1; o <= 5; o++) {
      const e = await entregar(cli, p, o);
      assert.equal((await responder(cli, p, o, OPCIONES[o - 1][0])).resultado, "aceptada");
    }
    const antes = await rpc(cli, "trivia_resultado", { p_partida: p });
    assert.equal(antes.aciertos, 5);
    await rechaza(rpc(adm, "trivia_admin_anular", { p_desafio: DESAFIO, p_orden: 2, p_motivo: "   " }), /trivia_motivo_obligatorio/);
    const x = await rpc(adm, "trivia_admin_anular", { p_desafio: DESAFIO, p_orden: 2, p_motivo: "La opción correcta estaba mal cargada" });
    assert.equal(x.preguntas[1].anulada_motivo, "La opción correcta estaba mal cargada");
    await rechaza(rpc(adm, "trivia_admin_anular", { p_desafio: DESAFIO, p_orden: 2, p_motivo: "otra vez" }), /trivia_ya_anulada/);
    const desp = await rpc(cli, "trivia_resultado", { p_partida: p });
    assert.equal(desp.aciertos, 4); assert.equal(desp.anuladas, 1);
    const q2 = desp.preguntas[1];
    assert.equal(q2.estado, "anulada"); assert.equal(q2.us, null); assert.equal(q2.motivo_anulacion, "La opción correcta estaba mal cargada");
    assert.equal(desp.total_us, antes.total_us - antes.preguntas[1].us, "su tiempo no cuenta");
    const vieja = crearTandaPublicada("'2026-10-15'::date", PLAZO_MS, "oct");
    await rechaza(rpc(adm, "trivia_admin_anular", { p_desafio: vieja.id, p_orden: 1, p_motivo: "tarde" }), /trivia_mes_cerrado/);
    const t = await rpc(adm, "trivia_admin_crear_tanda", {}); TANDAS.push(t.id);
    await rechaza(rpc(adm, "trivia_admin_anular", { p_desafio: t.id, p_orden: 1, p_motivo: "no publicada" }), /trivia_tanda_no_publicada/);
  });
} finally {
  area(false);
  for (const uid of cuentas) await srv.auth.admin.deleteUser(uid).catch(() => {});
  limpiarFixtures();
  sqlOk(`do $do$ begin if to_regclass('public.trivia_meses') is not null then
    create temp table meses_vacios as select m.mes from trivia_meses m
      where m.cerrado_en >= ${lit(INICIO)}::timestamptz and not exists (select 1 from trivia_desafios d where date_trunc('month', d.fecha)::date = m.mes);
    delete from trivia_premios where mes in (select mes from meses_vacios);
    delete from trivia_ranking_final where mes in (select mes from meses_vacios);
    delete from trivia_meses where mes in (select mes from meses_vacios);
    drop table meses_vacios;
  end if; end $do$`);
  const quedan = sqlOk(`select count(*) from trivia_preguntas where texto like ${lit(MARCA + "%")}`);
  console.log(`\nlimpieza: ${cuentas.length} cuentas borradas · fixtures restantes: ${quedan}`);
}
cerrar();
