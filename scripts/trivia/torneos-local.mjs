#!/usr/bin/env node
// Batería de la ETAPA 3 de «Yump Play» (torneos privados y Mi vitrina) contra Supabase
// LOCAL, con las reglas reales de la migración 028. SÓLO LOCAL.
//
//   node --env-file=.env.comunidad-local scripts/trivia/torneos-local.mjs
//
// Aplica 026, 027 y 028 (idempotentes). FIXTURES: preguntas «[PRUEBA-TORNEO]»,
// desafíos en mayo de 2025 (torneos ya vencidos, que se cierran en la primera
// lectura), torneos escritos directo para los estados «en juego» y «finalizando»
// sobre los desafíos locales de noviembre, y cuentas `torneo-*@banco.test`. Las
// partidas se escriben directo con sus tiempos exactos (la entrega y la respuesta
// reales ya las prueba pruebas-local.mjs). Borra todo lo suyo al terminar.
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
// Escribe partidas en desafíos recientes y cierra torneos: nunca sobre el recorrido manual.
exigirBaseSinRecorrido("torneos-local.mjs");
const opc = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const srv = createClient(URL_API, SRV, opc);
const anon = createClient(URL_API, ANON, opc);
const { prueba, cerrar } = arnes();
const MARCA = "[PRUEBA-TORNEO]";
const MESES_PRUEBA = "('2025-05-01')";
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
  const email = `torneo-${et}-${Date.now()}-${randomBytes(3).toString("hex")}@banco.test`;
  const password = `Pa-${randomBytes(15).toString("base64url")}`;
  const { data, error } = await srv.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const uid = data.user.id;
  cuentas.push(uid);
  sqlOk(`update public.profiles set avatar_seed = 'popcorn', display_name = ${lit(nombre)} where id = ${lit(uid)}`);
  const cli = createClient(URL_API, ANON, opc);
  const s = await cli.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  return { uid, email, cli, nombre };
}
async function rpc(cli, fn, args = {}) {
  const { data, error } = await cli.rpc(fn, args);
  if (error) { const e = new Error(error.message); e.pg = error; throw e; }
  return data;
}
async function falla(promesa, codigo) {
  try { await promesa; } catch (e) { assert.match(String(e.message), new RegExp(codigo)); return; }
  assert.fail(`se esperaba ${codigo}`);
}

// --- Desafíos, partidas y torneos escritos directo --------------------------------------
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
/** spec: 5 elementos [op, µs]. op: 'a' correcta, 'b' incorrecta, null agotada, '-' nunca entregada. */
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
const S = (s) => Math.round(s * 1e6);
const todas = (op, seg) => Array.from({ length: 5 }, () => [op, S(seg)]);

/** Un torneo escrito directo (para fechas pasadas o en curso), con sus participantes. */
function torneoDirecto(nombre, duracion, inicio, organizador, participantes) {
  const fin = sqlOk(`select (${lit(inicio)}::date + ${duracion === "semana" ? 6 : 14})::text`);
  const id = sqlOk(`insert into torneos (nombre, duracion, inicio, fin, creado_el, organizador, token)
    values (${lit(nombre)}, ${lit(duracion)}, ${lit(inicio)}, ${lit(fin)}, ${lit(inicio)}::date - 1, ${lit(organizador)}, torneo_token()) returning id`);
  participantes.forEach((u, i) => sqlOk(`insert into torneo_participantes (torneo_id, user_id, unido_en) values (${lit(id)}, ${lit(u)}, now() - interval '${100 - i} minutes')`));
  return id;
}

function limpiar() {
  sqlOk(`set session_replication_role = replica;
delete from torneo_campeones where torneo_id in (select id from torneos where nombre like 'PT %');
delete from torneo_clasificacion_final where torneo_id in (select id from torneos where nombre like 'PT %');
delete from torneo_bloqueados where torneo_id in (select id from torneos where nombre like 'PT %');
delete from torneo_participantes where torneo_id in (select id from torneos where nombre like 'PT %');
delete from torneos where nombre like 'PT %';
delete from trivia_premios where mes in ${MESES_PRUEBA};
delete from trivia_ranking_final where mes in ${MESES_PRUEBA};
delete from trivia_meses where mes in ${MESES_PRUEBA};
create temp table des_prueba as
  select distinct dp.desafio_id as id from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id where q.texto like ${lit(MARCA + "%")};
delete from trivia_partida_totales where desafio_id in (select id from des_prueba);
delete from trivia_desafios_totalizados where desafio_id in (select id from des_prueba);
delete from trivia_mensual where mes in ${MESES_PRUEBA};
delete from trivia_respuestas where partida_id in (select id from trivia_partidas where desafio_id in (select id from des_prueba));
delete from trivia_partidas where desafio_id in (select id from des_prueba);
delete from trivia_desafio_preguntas where desafio_id in (select id from des_prueba);
delete from trivia_desafios where id in (select id from des_prueba);
delete from trivia_preguntas where texto like ${lit(MARCA + "%")};
set session_replication_role = origin;`);
}
async function borrarCuentas() {
  const { data } = await srv.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) if (/^torneo-.*@banco\.test$/.test(u.email ?? "")) await srv.auth.admin.deleteUser(u.id);
}

async function main() {
  aplicarArchivo("supabase/migrations/026_trivia_partidas.sql");
  aplicarArchivo("supabase/migrations/027_trivia_ranking.sql");
  aplicarArchivo("supabase/migrations/028_torneos.sql");
  aplicarArchivo("supabase/migrations/029_yump_play_acceso_home.sql");
  limpiar();
  await borrarCuentas();
  sqlOk("update juegos_config set activo = true where clave = 'yump_play'");
  const hoy = sqlOk("select trivia_hoy_ar()::text");
  const mas = (n) => sqlOk(`select (${lit(hoy)}::date + ${n})::text`);

  const ana = await cuenta("ana", "Ana Torneo");
  const beto = await cuenta("beto", "Beto Torneo");
  const caro = await cuenta("caro", "Caro Torneo");
  const dani = await cuenta("dani", "Dani Torneo");
  const eli = await cuenta("eli", "Eli Torneo");
  const fede = await cuenta("fede", "Fede Torneo");

  // ------------------------------------------------------------------ Crear
  let copa;
  await prueba("C1 · crear: 7 días desde mañana, quien organiza participa y el enlace es del torneo", async () => {
    const r = await rpc(ana.cli, "torneo_crear", { p_nombre: "  PT   Copa del sillón ", p_duracion: "semana" });
    copa = r.id;
    const t = await rpc(ana.cli, "torneo_ver", { p_id: copa });
    assert.equal(t.nombre, "PT Copa del sillón");
    assert.deepEqual([t.inicio, t.fin, t.dias, t.estado], [mas(1), mas(7), 7, "pendiente"]);
    assert.equal(t.soy_organizador, true);
    assert.equal(t.participantes, 1);
    assert.match(t.token, /^[A-Za-z0-9_-]{12}$/);
    assert.equal(t.inscripcion_efectiva, true);
  });

  await prueba("C2 · fechas: 15 días hasta 14 días adelante; hoy o el día 15 se rechazan; el mes es el siguiente completo", async () => {
    const q = await rpc(beto.cli, "torneo_crear", { p_nombre: "PT Quincena", p_duracion: "quincena", p_inicio: mas(14) });
    const t = await rpc(beto.cli, "torneo_ver", { p_id: q.id });
    assert.deepEqual([t.inicio, t.fin, t.dias], [mas(14), mas(28), 15]);
    await falla(rpc(beto.cli, "torneo_crear", { p_nombre: "PT X", p_duracion: "semana", p_inicio: hoy }), "torneo_inicio_invalido");
    await falla(rpc(beto.cli, "torneo_crear", { p_nombre: "PT X", p_duracion: "semana", p_inicio: mas(15) }), "torneo_inicio_invalido");
    const m = await rpc(beto.cli, "torneo_crear", { p_nombre: "PT Mes", p_duracion: "mes", p_inicio: mas(3) });
    const tm = await rpc(beto.cli, "torneo_ver", { p_id: m.id });
    const esperado = sqlOk(`select to_char(date_trunc('month', ${lit(hoy)}::date) + interval '1 month', 'YYYY-MM-DD') || '|' || to_char(date_trunc('month', ${lit(hoy)}::date) + interval '2 months - 1 day', 'YYYY-MM-DD')`);
    assert.equal(`${tm.inicio}|${tm.fin}`, esperado);
    await falla(rpc(beto.cli, "torneo_crear", { p_nombre: "   ", p_duracion: "semana" }), "torneo_nombre_invalido");
    await falla(rpc(beto.cli, "torneo_crear", { p_nombre: "PT " + "x".repeat(40), p_duracion: "semana" }), "torneo_nombre_invalido");
    await falla(rpc(beto.cli, "torneo_crear", { p_nombre: "PT X", p_duracion: "anio" }), "torneo_duracion_invalida");
  });

  // ------------------------------------------------------------------ Invitación y alta
  let token;
  await prueba("I1 · invitación sin sesión: lo justo para decidir, sin la lista de participantes", async () => {
    token = (await rpc(ana.cli, "torneo_ver", { p_id: copa })).token;
    const inv = await rpc(anon, "torneo_invitacion", { p_token: token });
    assert.equal(inv.estado, "ok");
    assert.equal(inv.con_sesion, false);
    assert.equal(inv.torneo.nombre, "PT Copa del sillón");
    assert.equal(inv.torneo.organizador.nombre, "Ana Torneo");
    assert.equal(inv.torneo.participantes, 1);
    assert.equal(inv.torneo.id, null, "sin participar no se expone el id");
    assert.ok(!("filas" in inv) && !JSON.stringify(inv).includes("@"));
    assert.equal((await rpc(anon, "torneo_invitacion", { p_token: "NoExiste1234" })).estado, "invalido");
    assert.equal((await rpc(anon, "torneo_invitacion", { p_token: "x" })).estado, "invalido");
  });

  await prueba("I2 · unirse: confirmar participación es explícito e idempotente", async () => {
    const r = await rpc(beto.cli, "torneo_unirse", { p_token: token });
    assert.deepEqual([r.id, r.nuevo], [copa, true]);
    assert.equal((await rpc(beto.cli, "torneo_unirse", { p_token: token })).nuevo, false);
    assert.equal((await rpc(beto.cli, "torneo_invitacion", { p_token: token })).estado, "ya_estas");
    const t = await rpc(beto.cli, "torneo_ver", { p_id: copa });
    assert.equal(t.participantes, 2);
    assert.equal(t.token, null, "sólo quien organiza ve el enlace");
    assert.ok(t.filas.every((f) => f.id === null), "sin ids de cuentas para quien no organiza");
  });

  await prueba("I3 · inscripciones: quien organiza las cierra y reabre antes del inicio", async () => {
    await rpc(ana.cli, "torneo_inscripciones", { p_id: copa, p_abierta: false });
    assert.equal((await rpc(caro.cli, "torneo_invitacion", { p_token: token })).estado, "cerradas");
    await falla(rpc(caro.cli, "torneo_unirse", { p_token: token }), "torneo_inscripcion_cerrada");
    await rpc(ana.cli, "torneo_inscripciones", { p_id: copa, p_abierta: true });
    await rpc(caro.cli, "torneo_unirse", { p_token: token });
  });

  await prueba("I4 · renovar el enlace invalida el anterior sin sacar a nadie", async () => {
    const nuevo = (await rpc(ana.cli, "torneo_renovar_enlace", { p_id: copa })).token;
    assert.notEqual(nuevo, token);
    assert.equal((await rpc(dani.cli, "torneo_invitacion", { p_token: token })).estado, "invalido");
    await falla(rpc(dani.cli, "torneo_unirse", { p_token: token }), "torneo_enlace_invalido");
    assert.equal((await rpc(ana.cli, "torneo_ver", { p_id: copa })).participantes, 3);
    token = nuevo;
  });

  await prueba("Q1 · quitar y bloquear sólo antes del inicio; desbloquear permite volver", async () => {
    await rpc(ana.cli, "torneo_quitar", { p_id: copa, p_usuario: caro.uid });
    assert.equal((await rpc(caro.cli, "torneo_invitacion", { p_token: token })).estado, "bloqueado");
    await falla(rpc(caro.cli, "torneo_unirse", { p_token: token }), "torneo_bloqueado");
    await falla(rpc(caro.cli, "torneo_ver", { p_id: copa }), "torneo_sin_acceso");
    const t = await rpc(ana.cli, "torneo_ver", { p_id: copa });
    assert.deepEqual(t.bloqueados.map((b) => b.nombre), ["Caro Torneo"]);
    await rpc(ana.cli, "torneo_desbloquear", { p_id: copa, p_usuario: caro.uid });
    await rpc(caro.cli, "torneo_unirse", { p_token: token });
    await falla(rpc(ana.cli, "torneo_quitar", { p_id: copa, p_usuario: ana.uid }), "torneo_participante_invalido");
  });

  await prueba("P1 · permisos: quien no organiza no administra; quien no participa no ve; sin sesión, nada", async () => {
    for (const [fn, args] of [["torneo_quitar", { p_usuario: caro.uid }], ["torneo_desbloquear", { p_usuario: caro.uid }], ["torneo_transferir", { p_usuario: caro.uid }],
      ["torneo_renombrar", { p_nombre: "PT Hack" }], ["torneo_inscripciones", { p_abierta: false }], ["torneo_renovar_enlace", {}], ["torneo_cancelar", {}]]) {
      await falla(rpc(beto.cli, fn, { p_id: copa, ...args }), "torneo_sin_permiso");
    }
    await falla(rpc(fede.cli, "torneo_ver", { p_id: copa }), "torneo_sin_acceso");
    await falla(rpc(anon, "torneo_ver", { p_id: copa }), "permission denied");
    await falla(rpc(anon, "torneo_unirse", { p_token: token }), "permission denied");
    await falla(rpc(anon, "yump_mi_vitrina"), "permission denied");
    const { error } = await beto.cli.from("torneos").select("*");
    assert.ok(error, "las tablas no se leen directo");
    await falla(rpc(beto.cli, "torneo_cerrar", { p_id: copa }), "permission denied|Could not find");
  });

  await prueba("S1 · salir antes del inicio: se puede volver con el enlace", async () => {
    const r = await rpc(beto.cli, "torneo_salir", { p_id: copa });
    assert.equal(r.antes_del_inicio, true);
    assert.equal((await rpc(beto.cli, "torneo_invitacion", { p_token: token })).estado, "ok");
    await rpc(beto.cli, "torneo_unirse", { p_token: token });
  });

  await prueba("O1 · quien organiza transfiere antes de salir; renombrar y cancelar sólo antes del inicio", async () => {
    await falla(rpc(ana.cli, "torneo_salir", { p_id: copa }), "torneo_organizador_debe_transferir");
    await falla(rpc(ana.cli, "torneo_transferir", { p_id: copa, p_usuario: fede.uid }), "torneo_participante_invalido");
    await rpc(ana.cli, "torneo_transferir", { p_id: copa, p_usuario: beto.uid });
    const t = await rpc(beto.cli, "torneo_ver", { p_id: copa });
    assert.equal(t.soy_organizador, true);
    await rpc(ana.cli, "torneo_salir", { p_id: copa });
    await rpc(beto.cli, "torneo_renombrar", { p_id: copa, p_nombre: "PT Copa renombrada" });
    assert.equal((await rpc(beto.cli, "torneo_ver", { p_id: copa })).nombre, "PT Copa renombrada");
    const c = await rpc(dani.cli, "torneo_crear", { p_nombre: "PT A cancelar", p_duracion: "semana" });
    await rpc(dani.cli, "torneo_cancelar", { p_id: c.id });
    await falla(rpc(dani.cli, "torneo_ver", { p_id: c.id }), "torneo_inexistente");
    assert.ok(!(await rpc(dani.cli, "torneo_mis")).torneos.some((x) => x.id === c.id), "cancelado libera cupo y no se lista");
  });

  // ------------------------------------------------------------------ Límites
  await prueba("L1 · límite de organizados (3) también con pedidos simultáneos", async () => {
    // Eli organiza 1 y pide 4 a la vez: entran exactamente 2.
    await rpc(eli.cli, "torneo_crear", { p_nombre: "PT Eli 1", p_duracion: "semana" });
    const rs = await Promise.allSettled([2, 3, 4, 5].map((i) => rpc(eli.cli, "torneo_crear", { p_nombre: `PT Eli ${i}`, p_duracion: "semana" })));
    assert.equal(rs.filter((r) => r.status === "fulfilled").length, 2);
    assert.ok(rs.filter((r) => r.status === "rejected").every((r) => /torneo_limite_organizados/.test(r.reason.message)));
    assert.equal((await rpc(eli.cli, "torneo_mis")).organizados_abiertos, 3);
  });

  await prueba("L2 · límite de participaciones (10, incluidos los propios), también simultáneo", async () => {
    // Fede ya organiza 0. Se lo anota directo en 8 torneos abiertos y pide 3 a la vez: entran 2.
    const ids = [];
    for (let i = 0; i < 8; i++) {
      const t = torneoDirecto(`PT Lleno ${i}`, "semana", mas(3), eli.uid, [eli.uid, fede.uid]);
      ids.push(t);
    }
    const nuevos = [0, 1, 2].map((i) => torneoDirecto(`PT Extra ${i}`, "semana", mas(3), dani.uid, [dani.uid]));
    const tokens = nuevos.map((id) => sqlOk(`select token from torneos where id = ${lit(id)}`));
    assert.equal((await rpc(fede.cli, "torneo_invitacion", { p_token: tokens[0] })).estado, "ok");
    const rs = await Promise.allSettled(tokens.map((t) => rpc(fede.cli, "torneo_unirse", { p_token: t })));
    assert.equal(rs.filter((r) => r.status === "fulfilled").length, 2);
    assert.ok(rs.filter((r) => r.status === "rejected").every((r) => /torneo_limite_participaciones/.test(r.reason.message)));
    const pendiente = tokens.find((_, i) => rs[i].status === "rejected");
    assert.equal((await rpc(fede.cli, "torneo_invitacion", { p_token: pendiente })).estado, "limite");
    await falla(rpc(fede.cli, "torneo_crear", { p_nombre: "PT Fede", p_duracion: "semana" }), "torneo_limite_participaciones");
    // Terminados y cancelados liberan cupo.
    sqlOk(`update torneos set cancelado_en = now() where id = ${lit(ids[0])}`);
    await rpc(fede.cli, "torneo_unirse", { p_token: pendiente });
    sqlOk(`delete from torneo_participantes where user_id = ${lit(fede.uid)}`);
  });

  await prueba("L3 · capacidad (50, incluida quien organiza), también con altas simultáneas", async () => {
    const id = torneoDirecto("PT Capacidad", "semana", mas(2), dani.uid, [dani.uid]);
    // 48 participantes más: cuentas PROPIAS de la batería (se borran al terminar), sin sesión.
    const relleno = [];
    for (let i = 0; i < 48; i += 12) {
      relleno.push(...await Promise.all(Array.from({ length: Math.min(12, 48 - i) }, async (_, k) => {
        const { data, error } = await srv.auth.admin.createUser({ email: `torneo-cap-${i + k}-${Date.now()}@banco.test`, password: `Pa-${randomBytes(15).toString("base64url")}`, email_confirm: true });
        if (error) throw error;
        return data.user.id;
      })));
    }
    sqlOk(`insert into torneo_participantes (torneo_id, user_id) select ${lit(id)}, u from unnest(array[${relleno.map(lit).join(",")}]::uuid[]) u`);
    assert.equal(sqlOk(`select count(*) from torneo_participantes where torneo_id = ${lit(id)}`), "49");
    const tk = sqlOk(`select token from torneos where id = ${lit(id)}`);
    const rs = await Promise.allSettled([ana, caro].map((c) => rpc(c.cli, "torneo_unirse", { p_token: tk })));
    assert.equal(rs.filter((r) => r.status === "fulfilled").length, 1);
    assert.match(rs.find((r) => r.status === "rejected").reason.message, /torneo_completo/);
    assert.equal(sqlOk(`select count(*) from torneo_participantes where torneo_id = ${lit(id)}`), "50");
    sqlOk(`delete from torneo_participantes where torneo_id = ${lit(id)}; update torneos set cancelado_en = now() where id = ${lit(id)}`);
  });

  // ------------------------------------------------------------------ En juego
  const nov = sqlOk(`select string_agg(id::text || ':' || fecha::text, ',' order by fecha) from trivia_desafios where estado = 'programada' and fecha between ${lit(mas(-7))}::date and ${lit(mas(-1))}::date`)
    .split(",").filter(Boolean).map((x) => { const [id, f] = x.split(":"); return { id: Number(id), fecha: f }; });

  await prueba("A1 · en juego: no entra nadie nuevo, nadie expulsa, salir es definitivo", async () => {
    const id = torneoDirecto("PT En juego", "semana", mas(-3), ana.uid, [ana.uid, beto.uid, caro.uid]);
    const tk = sqlOk(`select token from torneos where id = ${lit(id)}`);
    assert.equal((await rpc(dani.cli, "torneo_invitacion", { p_token: tk })).estado, "empezado");
    await falla(rpc(dani.cli, "torneo_unirse", { p_token: tk }), "torneo_empezado");
    await falla(rpc(ana.cli, "torneo_quitar", { p_id: id, p_usuario: beto.uid }), "torneo_ya_empezo");
    await falla(rpc(ana.cli, "torneo_renombrar", { p_id: id, p_nombre: "PT Otro" }), "torneo_ya_empezo");
    await falla(rpc(ana.cli, "torneo_inscripciones", { p_id: id, p_abierta: false }), "torneo_ya_empezo");
    await falla(rpc(ana.cli, "torneo_renovar_enlace", { p_id: id }), "torneo_ya_empezo");
    await falla(rpc(ana.cli, "torneo_cancelar", { p_id: id }), "torneo_ya_empezo");
    const t = await rpc(ana.cli, "torneo_ver", { p_id: id });
    assert.deepEqual([t.estado, t.token], ["activo", null]);
    const r = await rpc(caro.cli, "torneo_salir", { p_id: id });
    assert.equal(r.antes_del_inicio, false);
    await falla(rpc(caro.cli, "torneo_unirse", { p_token: tk }), "torneo_empezado");
    assert.equal((await rpc(ana.cli, "torneo_ver", { p_id: id })).participantes, 2);
    await rpc(ana.cli, "torneo_transferir", { p_id: id, p_usuario: beto.uid });
  });

  await prueba("F1 · finalizando: tabla provisional, sin campeón; una cuenta eliminada desaparece de la tabla", async () => {
    // El desafío de ayer: el de la base si existe; si no (instancia aislada), uno propio.
    const ult = nov.at(-1)?.fecha === mas(-1) ? nov.at(-1) : { id: desafio(mas(-1)), fecha: mas(-1) };
    const id = torneoDirecto("PT Finalizando", "semana", mas(-7), dani.uid, [dani.uid, eli.uid, fede.uid]);
    // Los desafíos de noviembre ya totalizados no ven partidas nuevas: se rehacen (sólo local).
    sqlOk(`delete from trivia_desafios_totalizados where desafio_id = ${ult.id}`);
    // Opción «b» para los tres: 0 aciertos con cualquier tanda (propia o de la base).
    partida(dani.uid, ult.id, todas("b", 3), `${ult.fecha} 15:00-03`);
    partida(eli.uid, ult.id, todas("b", 2), `${ult.fecha} 16:00-03`);
    partida(fede.uid, ult.id, todas("b", 1), `${ult.fecha} 17:00-03`);
    const t = await rpc(dani.cli, "torneo_ver", { p_id: id });
    assert.equal(t.estado, "en_revision");
    assert.deepEqual(t.campeones, []);
    // Las tres partidas son 0 aciertos: ordena el tiempo (Fede 5 s, Eli 10 s, Dani 15 s).
    assert.deepEqual(t.filas.map((f) => [f.pos, f.nombre]), [[1, "Fede Torneo"], [2, "Eli Torneo"], [3, "Dani Torneo"]]);
    assert.equal(t.filas[0].decimas, 50);
    if (nov.at(-1)?.id !== ult.id) {
      // Sólo con la tanda propia (instancia aislada): una anulación MIENTRAS FINALIZA se incorpora.
      sqlOk(`update trivia_desafio_preguntas set anulada_en = now(), anulada_motivo = 'prueba' where desafio_id = ${ult.id} and orden = 1`);
      const ta = await rpc(dani.cli, "torneo_ver", { p_id: id });
      assert.equal(ta.estado, "en_revision");
      assert.equal(ta.filas[0].decimas, 40, "la pregunta anulada ya no suma tiempo");
    }
    assert.equal(t.definitivo_desde.slice(0, 10), mas(1));
    await srv.auth.admin.deleteUser(fede.uid);
    const t2 = await rpc(dani.cli, "torneo_ver", { p_id: id });
    assert.deepEqual(t2.filas.map((f) => [f.pos, f.nombre]), [[1, "Eli Torneo"], [2, "Dani Torneo"]]);
    await falla(rpc(dani.cli, "torneo_quitar", { p_id: id, p_usuario: eli.uid }), "torneo_ya_empezo");
  });

  // ------------------------------------------------------------------ Cierre, empates y medallas
  const d1 = desafio("2025-05-05"), d2 = desafio("2025-05-06"), d3 = desafio("2025-05-11"), fuera = desafio("2025-05-12");
  // Una partida escrita directo DESPUÉS de que su desafío se totalizó no se vería (en la app
  // real no puede existir: el desafío ya cerró). Sólo para estos fixtures: se rehace.
  const retotalizar = () => sqlOk(`delete from trivia_desafios_totalizados where desafio_id in (${d1}, ${d2}, ${d3})`);
  await prueba("K1 · cierre: sólo desafíos del período, empate exacto comparte puesto, anulación tardía ignorada, dos cierres a la vez", async () => {
    const id = torneoDirecto("PT Mayo", "semana", "2025-05-05", ana.uid, [ana.uid, beto.uid, caro.uid, dani.uid]);
    // Ana y Beto empatan exacto (mismas décimas con microsegundos distintos); Caro con 1 acierto menos; Dani sin jugar.
    partida(ana.uid, d1, todas("a", 4), "2025-05-05 15:00-03");
    partida(beto.uid, d1, [["a", S(4) - 20], ["a", S(4)], ["a", S(4)], ["a", S(4)], ["a", S(4)]], "2025-05-05 16:00-03");
    partida(caro.uid, d1, [["a", S(1)], ["a", S(1)], ["a", S(1)], ["a", S(1)], ["b", S(1)]], "2025-05-05 17:00-03");
    // Segunda partida de Ana y Beto: 90 s sin aciertos (20 s + 90 s; Beto, 20 µs menos: mismas décimas).
    partida(ana.uid, d2, Array.from({ length: 5 }, () => ["b", 18_000_000]), "2025-05-06 15:00-03");
    partida(beto.uid, d2, Array.from({ length: 5 }, () => ["b", 18_000_000]), "2025-05-06 16:00-03");
    // d3: Caro 5 aciertos. Se anula una pregunta DESPUÉS de las 00:00 del segundo día (el
    // fixture es de 2025): el torneo se cierra antes de aplicarla y Caro conserva los 5.
    partida(caro.uid, d3, todas("a", 1), "2025-05-11 15:00-03");
    // Fuera del período: no cuenta.
    partida(dani.uid, fuera, todas("a", 1), "2025-05-12 15:00-03");
    sqlOk(`update trivia_desafio_preguntas set anulada_en = now(), anulada_motivo = 'prueba' where desafio_id = ${d3} and orden = 1`);
    // Dos cierres a la vez + reintento.
    // La anulación tardía ya lo cerró (trigger): dos cierres más a la vez no hacen nada.
    assert.equal(sqlOk(`select cerrado_en is not null from torneos where id = ${lit(id)}`), "t");
    const [x, y] = await Promise.all([psqlAsync(`select torneo_cerrar(${lit(id)})`), psqlAsync(`select torneo_cerrar(${lit(id)})`)]);
    assert.equal(x.status, 0, x.stderr); assert.equal(y.status, 0, y.stderr);
    assert.deepEqual([x.stdout, y.stdout], ["f", "f"]);
    const t = await rpc(ana.cli, "torneo_ver", { p_id: id });
    assert.equal(t.estado, "terminado");
    assert.equal(t.con_premio, true);
    // Caro: 4 + 5 = 9 aciertos (la anulación tardía no cuenta); Ana/Beto: 5 + 0 = 5.
    const orden = (fs) => fs.map((f) => [f.pos, f.nombre, f.aciertos, f.empate]).sort((a, b) => (a[0] ?? 99) - (b[0] ?? 99) || a[1].localeCompare(b[1]));
    assert.deepEqual(orden(t.filas),
      [[1, "Caro Torneo", 9, false], [2, "Ana Torneo", 5, true], [2, "Beto Torneo", 5, true], [null, "Dani Torneo", 0, false]]);
    assert.equal(t.filas[1].decimas, 1100);
    assert.equal(t.filas[2].decimas, 1100);
    assert.deepEqual(t.campeones.map((c) => c.nombre), ["Caro Torneo"]);
    assert.equal(sqlOk(`select count(*) from torneo_campeones where torneo_id = ${lit(id)}`), "1");
  });

  await prueba("K4 · tiempo del torneo: suma de microsegundos exactos y UN redondeo a décimas", async () => {
    const gabi = await cuenta("gabi", "Gabi Torneo");
    const id = torneoDirecto("PT Redondeo", "semana", "2025-05-05", gabi.uid, [gabi.uid, dani.uid]);
    // d2: 5 × 18,000001 s; d3 (pregunta 1 anulada): 4 × 18,000001 s → 162,000009 s → 1621 décimas
    // (redondear cada partida daría 901 + 721 = 1622).
    partida(gabi.uid, d2, Array.from({ length: 5 }, () => ["b", 18_000_001]), "2025-05-06 18:00-03");
    partida(gabi.uid, d3, Array.from({ length: 5 }, () => ["b", 18_000_001]), "2025-05-11 18:00-03");
    retotalizar();
    const t = await rpc(gabi.cli, "torneo_ver", { p_id: id });
    assert.equal(t.filas[0].decimas, 1621);
    assert.equal(t.filas[0].partidas, 2);
  });

  await prueba("K2 · empate exacto en el primer puesto: comparten medalla; una anulación posterior no cambia nada", async () => {
    const id = torneoDirecto("PT Empate", "semana", "2025-05-05", eli.uid, [eli.uid, ana.uid, beto.uid]);
    const t = await rpc(ana.cli, "torneo_ver", { p_id: id });
    assert.deepEqual(t.filas.map((f) => [f.pos, f.nombre]).sort((a, b) => (a[0] ?? 99) - (b[0] ?? 99) || a[1].localeCompare(b[1])),
      [[1, "Ana Torneo"], [1, "Beto Torneo"], [null, "Eli Torneo"]]);
    assert.deepEqual(t.campeones.map((c) => c.nombre).sort(), ["Ana Torneo", "Beto Torneo"]);
    sqlOk(`update trivia_desafio_preguntas set anulada_en = now(), anulada_motivo = 'prueba' where desafio_id = ${d1} and orden = 2`);
    const t2 = await rpc(ana.cli, "torneo_ver", { p_id: id });
    assert.deepEqual(t2.filas, t.filas);
    assert.equal(sqlOk(`select count(*) from torneo_campeones where torneo_id = ${lit(id)}`), "2");
    await falla(rpc(ana.cli, "torneo_salir", { p_id: id }), "torneo_terminado");
  });

  await prueba("K3 · sin medalla con menos de dos jugadores; anotarse sin jugar no alcanza", async () => {
    const id = torneoDirecto("PT Solo", "semana", "2025-05-05", caro.uid, [caro.uid, dani.uid]);
    const t = await rpc(caro.cli, "torneo_ver", { p_id: id });
    assert.equal(t.estado, "terminado");
    assert.equal(t.con_premio, false);
    assert.deepEqual(t.campeones, []);
  });

  await prueba("B1 · baja de cuenta: la organización pasa a quien tiene más antigüedad; en un terminado queda «Cuenta eliminada»", async () => {
    const tmp = await cuenta("tmp", "Tmp Torneo");
    const pend = torneoDirecto("PT Huérfano", "semana", mas(4), tmp.uid, [tmp.uid, caro.uid, beto.uid]);
    const solo = torneoDirecto("PT Vacío", "semana", mas(4), tmp.uid, [tmp.uid]);
    const term = torneoDirecto("PT Con baja", "semana", "2025-05-05", tmp.uid, [tmp.uid, caro.uid]);
    // Tmp supera a Caro (8 aciertos): 4 + 5 + 4 con las anuladas de d1 y d3.
    partida(tmp.uid, d1, todas("a", 1), "2025-05-05 18:00-03");
    partida(tmp.uid, d2, todas("a", 1), "2025-05-06 18:00-03");
    partida(tmp.uid, d3, todas("a", 1), "2025-05-11 18:00-03");
    retotalizar();
    await rpc(caro.cli, "torneo_ver", { p_id: term });   // cierre: Tmp campeón
    assert.deepEqual((await rpc(caro.cli, "torneo_ver", { p_id: term })).campeones.map((c) => c.nombre), ["Tmp Torneo"]);
    await srv.auth.admin.deleteUser(tmp.uid);
    assert.equal(sqlOk(`select organizador from torneos where id = ${lit(pend)}`), caro.uid, "pasa al de más antigüedad");
    assert.equal(sqlOk(`select coalesce(organizador::text, 'nadie') from torneos where id = ${lit(solo)}`), "nadie");
    const t = await rpc(caro.cli, "torneo_ver", { p_id: term });
    assert.equal(t.filas[0].eliminada, true);
    assert.equal(t.filas[0].nombre, null);
    assert.equal(t.campeones.length, 1);
    assert.equal(t.campeones[0].eliminada, true, "la medalla no se reasigna");
  });

  // ------------------------------------------------------------------ Mi vitrina
  // ------------------------------------------------------------------ Cierre sin que nadie abra el torneo
  await prueba("Z1 · cierre sin abrir el torneo: el campeón ve la medalla en Mi vitrina; otra cuenta cualquiera también lo cierra", async () => {
    const hugo = await cuenta("hugo", "Hugo Torneo");
    const ines = await cuenta("ines", "Ines Torneo");
    const juan = await cuenta("juan", "Juan Torneo");
    partida(hugo.uid, d1, todas("a", 1), "2025-05-05 19:00-03");
    partida(ines.uid, d1, todas("b", 1), "2025-05-05 19:30-03");
    partida(juan.uid, d2, todas("a", 1), "2025-05-06 19:00-03");
    retotalizar();
    // B: nadie de B consulta; una cuenta AJENA (Eli) mira Mis torneos y el barrido global lo cierra.
    const b = torneoDirecto("PT Sin abrir B", "semana", "2025-05-05", ines.uid, [ines.uid, juan.uid]);
    assert.equal(sqlOk(`select cerrado_en is null from torneos where id = ${lit(b)}`), "t");
    await rpc(eli.cli, "torneo_mis");
    assert.equal(sqlOk(`select cerrado_en is not null from torneos where id = ${lit(b)}`), "t");
    assert.equal(sqlOk(`select count(*) from torneo_campeones where torneo_id = ${lit(b)}`), "1");
    // A: nadie lo abrió; Hugo (campeón) abre SÓLO Mi vitrina y ya tiene la medalla.
    const a = torneoDirecto("PT Sin abrir A", "semana", "2025-05-05", ines.uid, [ines.uid, hugo.uid]);
    const v = await rpc(hugo.cli, "yump_mi_vitrina");
    assert.deepEqual(v.filter((x) => x.tipo === "torneo").map((x) => x.evento), ["PT Sin abrir A"]);
    assert.equal(sqlOk(`select cerrado_en is not null from torneos where id = ${lit(a)}`), "t");
  });

  await prueba("Z2 · el resultado no depende de cuándo se cierra: anulación tardía y baja tardía", async () => {
    const kike = await cuenta("kike", "Kike Torneo");
    const lola = await cuenta("lola", "Lola Torneo");
    const memo = await cuenta("memo", "Memo Torneo");
    // d3 (pregunta 1 ya anulada): Kike 4 aciertos; d2: Lola 3 aciertos y Memo 5.
    partida(kike.uid, d3, todas("a", 1), "2025-05-11 19:00-03");
    partida(lola.uid, d2, [["a", S(1)], ["a", S(1)], ["a", S(1)], ["b", S(1)], ["b", S(1)]], "2025-05-06 19:30-03");
    partida(memo.uid, d2, todas("a", 1), "2025-05-06 20:00-03");
    retotalizar();
    // Baja tardía: Memo gana un torneo vencido que nadie leyó y borra su cuenta → «Cuenta eliminada» con la medalla.
    const baja = torneoDirecto("PT Baja tardía", "semana", "2025-05-05", lola.uid, [lola.uid, memo.uid]);
    assert.equal(sqlOk(`select cerrado_en is null from torneos where id = ${lit(baja)}`), "t");
    await srv.auth.admin.deleteUser(memo.uid);
    const tb = await rpc(lola.cli, "torneo_ver", { p_id: baja });
    assert.deepEqual(tb.filas.map((f) => [f.pos, f.eliminada]), [[1, true], [2, false]]);
    assert.equal(tb.campeones.length, 1);
    assert.equal(tb.campeones[0].eliminada, true);
    // Anulación tardía: nadie leyó el torneo y se anula otra pregunta de d3 DESPUÉS de las 00:00
    // del segundo día: el torneo se cierra antes de aplicarla, con Kike en 4 aciertos (no 3).
    const ant = torneoDirecto("PT Anulación tardía", "semana", "2025-05-05", kike.uid, [kike.uid, lola.uid]);
    sqlOk(`update trivia_desafio_preguntas set anulada_en = now(), anulada_motivo = 'tardía' where desafio_id = ${d3} and orden = 2`);
    assert.equal(sqlOk(`select cerrado_en is not null from torneos where id = ${lit(ant)}`), "t");
    const t = await rpc(kike.cli, "torneo_ver", { p_id: ant });
    assert.deepEqual(t.filas.map((f) => [f.pos, f.nombre, f.aciertos]), [[1, "Kike Torneo", 4], [2, "Lola Torneo", 3]]);
  });

  await prueba("V1 · Mi vitrina: una fila por victoria, compartidas identificadas, sólo las propias", async () => {
    const v = await rpc(ana.cli, "yump_mi_vitrina");
    const torneos = v.filter((x) => x.tipo === "torneo");
    assert.deepEqual(torneos.map((x) => [x.evento, x.compartido, x.fecha]), [["PT Empate", true, "2025-05-11"]]);
    assert.ok(v.every((x) => x.juego === "trivia"));
    // Mayo 2025 cerrado por la primera lectura: el Don Tito de Oro de ese mes también aparece.
    const dt = v.filter((x) => x.tipo === "don-tito-oro" && x.mes === "2025-05");
    const ganadorMes = sqlOk(`select string_agg(user_id::text, ',') from trivia_premios where mes = '2025-05-01'`);
    assert.equal(dt.length, ganadorMes.includes(ana.uid) ? 1 : 0);
    const c = await rpc(caro.cli, "yump_mi_vitrina");
    assert.deepEqual(c.filter((x) => x.tipo === "torneo").map((x) => x.evento), ["PT Mayo"]);
    assert.deepEqual(await rpc(eli.cli, "yump_mi_vitrina").then((x) => x.filter((y) => y.tipo === "torneo")), []);
  });

  await prueba("M1 · Mis torneos: los propios con puesto y campeones; los cupos se informan", async () => {
    const m = await rpc(ana.cli, "torneo_mis");
    const empate = m.torneos.find((x) => x.nombre === "PT Empate");
    assert.equal(empate.estado, "terminado");
    assert.equal(empate.mi_final.pos, 1);
    assert.deepEqual(empate.campeones.map((c) => c.nombre).sort(), ["Ana Torneo", "Beto Torneo"]);
    assert.ok(!m.torneos.some((x) => x.nombre === "PT Copa renombrada"), "salió de la copa: no se lista");
    assert.deepEqual(m.limites, { organizados: 3, participaciones: 10, participantes: 50 });
  });

  // ------------------------------------------------------------------ Prueba restringida (30/11)
  await prueba("AR1 · prueba restringida: sólo las cuentas de la lista juegan, crean, se suman y leen; vacía, nada cambia", async () => {
    const rita = await cuenta("rita", "Rita Torneo");
    const tomi = await cuenta("tomi", "Tomi Torneo");
    const desafioId = Number(sqlOk("select max(id) from trivia_desafios"));
    const apagada = /area_apagada/;
    const falla = (pr, re) => assert.rejects(pr, re);
    sqlOk("update juegos_config set activo = false where clave = 'yump_play'");
    sqlOk(`insert into juegos_acceso_prueba (user_id, nota) values (${lit(rita.uid)}, 'prueba')`);
    try {
      // El interruptor público sigue apagado; el acceso del Home (029) es sólo para la lista.
      assert.deepEqual(await rpc(rita.cli, "juegos_estado"), { yump_play: false, acceso: true });
      assert.deepEqual(await rpc(tomi.cli, "juegos_estado"), { yump_play: false, acceso: false });
      assert.deepEqual(await rpc(anon, "juegos_estado"), { yump_play: false, acceso: false });
      // Trivia: la de la lista ve el área activa y pasa la compuerta; las demás no.
      assert.equal((await rpc(rita.cli, "trivia_hoy")).activa, true);
      assert.equal((await rpc(tomi.cli, "trivia_hoy")).activa, false);
      assert.equal((await rpc(anon, "trivia_hoy")).activa, false);
      await falla(rpc(rita.cli, "trivia_empezar", { p_desafio: desafioId }), /desafio_no_vigente/);   // pasó el área
      await falla(rpc(tomi.cli, "trivia_empezar", { p_desafio: desafioId }), apagada);
      await falla(rpc(anon, "trivia_invitado_entregar", { p_token: null, p_orden: 1 }), apagada);
      await falla(rpc(tomi.cli, "trivia_archivo_lista"), apagada);
      // Ranking y vitrina: sólo la de la lista.
      assert.ok((await rpc(rita.cli, "trivia_ranking", { p_mes: null, p_limite: 10 })).filas);
      await falla(rpc(tomi.cli, "trivia_ranking", { p_mes: null, p_limite: 10 }), apagada);
      await falla(rpc(anon, "trivia_ranking", { p_mes: null, p_limite: 10 }), apagada);
      await falla(rpc(anon, "trivia_vitrina"), apagada);
      // Torneos: crear sólo la de la lista; la invitación se ve sin sesión (para volver
      // después de iniciar sesión), pero con sesión ajena no, y sumarse tampoco.
      const t = await rpc(rita.cli, "torneo_crear", { p_nombre: "PT Restringido", p_duracion: "semana" });
      await falla(rpc(tomi.cli, "torneo_crear", { p_nombre: "PT Ajeno", p_duracion: "semana" }), apagada);
      const token = sqlOk(`select token from torneos where id = ${lit(t.id)}`);
      assert.equal((await rpc(anon, "torneo_invitacion", { p_token: token })).estado, "ok");
      await falla(rpc(tomi.cli, "torneo_invitacion", { p_token: token }), apagada);
      await falla(rpc(tomi.cli, "torneo_unirse", { p_token: token }), apagada);
      assert.equal((await rpc(rita.cli, "torneo_invitacion", { p_token: token })).estado, "ya_estas");
      // Mi vitrina y premios propios: cada uno ve lo suyo (vacío para la ajena).
      assert.deepEqual(await rpc(tomi.cli, "yump_mi_vitrina"), []);
      // Lista vacía: vuelven las reglas de siempre (E-07, interruptor apagado).
      sqlOk("delete from juegos_acceso_prueba");
      assert.ok((await rpc(anon, "trivia_ranking", { p_mes: null, p_limite: 10 })).filas, "sin lista, el ranking es público");
      assert.equal((await rpc(rita.cli, "trivia_hoy")).activa, false, "sin lista, el área apagada vale para todos");
      assert.equal((await rpc(tomi.cli, "torneo_invitacion", { p_token: token })).estado, "ok");
    } finally {
      sqlOk("delete from juegos_acceso_prueba");
      sqlOk("update juegos_config set activo = true where clave = 'yump_play'");
    }
  });

  limpiar();
  await borrarCuentas();
  cerrar();
}

main().catch(async (e) => { console.error(e); try { limpiar(); await borrarCuentas(); } catch { /* */ } process.exit(1); });
