#!/usr/bin/env node
// Batería de «Mundialito Yump» (migración 034) contra la instancia LOCAL AISLADA.
//
//   node scripts/mundialito/instancia.mjs preparar
//   YUMP_PROYECTO_LOCAL=yump-mundialito node --env-file=.env.mundialito-local scripts/mundialito/pruebas-local.mjs
//
// Reaplica 034 (idempotente), FIJA UN RELOJ DE PRUEBA en `mundialito_ahora()` y al terminar
// devuelve el reloj real y borra todo lo suyo (cuentas `mundialito-*@banco.test` y mundiales
// «[PRUEBA]»). Las sesiones se simulan por psql con `role authenticated` y los claims del JWT;
// los votos simultáneos van por conexiones separadas, en paralelo de verdad. Un tramo usa la
// API (PostgREST) para comprobar los permisos tal como los ve la app.
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { aplicarArchivo, arnes, contenedor, exigirBaseSinRecorrido, sqlOk, urlLocal } from "../comunidad/local.mjs";
import { dockerVerificado } from "../comunidad/docker-local.mjs";

const URL_API = urlLocal(process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.API_URL);
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.ANON_KEY;
const SRV = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SERVICE_ROLE_KEY;
if (!ANON || !SRV) { console.error("Faltan las claves locales (¿--env-file=.env.mundialito-local?)"); process.exit(2); }
console.log(`base: ${contenedor()} · API ${URL_API}\n`);
exigirBaseSinRecorrido("mundialito/pruebas-local.mjs");
const opc = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const srv = createClient(URL_API, SRV, opc);
const { prueba, cerrar } = arnes();
const lit = (s) => (s === null || s === undefined ? "null" : `'${String(s).replace(/'/g, "''")}'`);

aplicarArchivo("supabase/migrations/034_mundialito.sql");
// Reloj de prueba: una tabla de una fila. Sin fila, el reloj real.
sqlOk(`create table if not exists public.mundialito_reloj_prueba (id boolean primary key default true check (id), t timestamptz not null);
revoke all on public.mundialito_reloj_prueba from public, anon, authenticated;
create or replace function public.mundialito_ahora() returns timestamptz language sql volatile as $$
  select coalesce((select t from public.mundialito_reloj_prueba), clock_timestamp()) $$;
revoke all on function public.mundialito_ahora() from public, anon, authenticated;`);
const T0 = Date.parse("2027-03-01T15:00:00-03:00");
const H = 3600 * 1000;
const iso = (ms) => new Date(ms).toISOString();
const reloj = (ms) => sqlOk(`insert into public.mundialito_reloj_prueba (id, t) values (true, ${lit(iso(ms))}) on conflict (id) do update set t = excluded.t`);
reloj(T0 - 24 * H);
sqlOk("update public.mundialito_config set activo = true");
// Auditoría SÓLO de la batería: registra cada vez que un cruce pasa a «sorteo».
sqlOk(`create table if not exists public.mundialito_prueba_sorteos (cruce_id uuid, en timestamptz default clock_timestamp());
revoke all on public.mundialito_prueba_sorteos from public, anon, authenticated;
create or replace function public.mundialito_prueba_auditar() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.resolucion = 'sorteo' then insert into public.mundialito_prueba_sorteos (cruce_id) values (new.id); end if; return new; end $$;
drop trigger if exists mundialito_prueba_auditar on public.mundial_cruces;
create trigger mundialito_prueba_auditar after update on public.mundial_cruces for each row
  when (new.resolucion is distinct from old.resolucion or new.sorteo is distinct from old.sorteo) execute function public.mundialito_prueba_auditar();`);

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
/** Ejecuta `expr` como una cuenta (o anon con uid null). Devuelve el JSON o lanza con el error. */
async function como(uid, expr, { admin = false, extra = "" } = {}) {
  const claims = uid ? { sub: uid, role: "authenticated", ...(admin ? { aal: "aal2" } : {}) } : { role: "anon" };
  const r = await psqlAsync(`begin; set local role ${uid ? "authenticated" : "anon"};
select set_config('request.jwt.claims', ${lit(JSON.stringify(claims))}, true) \\g /dev/null
select (${expr})::text; ${extra} commit;`);
  if (r.status !== 0) { const m = r.stderr.match(/ERROR:\s+(.*)/); throw new Error(m ? m[1] : r.stderr); }
  const linea = r.stdout.split("\n").filter(Boolean).pop() ?? "";
  try { return JSON.parse(linea); } catch { return linea; }
}
async function rechaza(promesa, codigo) {
  await assert.rejects(promesa, (e) => { assert.match(String(e.message), new RegExp(codigo)); return true; });
}

// --- Cuentas ----------------------------------------------------------------------------
const cuentas = [];
async function cuenta(et) {
  const email = `mundialito-${et}-${Date.now()}-${randomBytes(3).toString("hex")}@banco.test`;
  const password = `Pa-${randomBytes(15).toString("base64url")}`;
  const { data, error } = await srv.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  cuentas.push(data.user.id);
  return { uid: data.user.id, email, password };
}
const admin = await cuenta("admin");
sqlOk(`update public.profiles set is_admin = true where id = ${lit(admin.uid)};
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), ${lit(admin.uid)}, 'prueba-1', 'totp', 'verified', now(), now()),
       (gen_random_uuid(), ${lit(admin.uid)}, 'prueba-2', 'totp', 'verified', now(), now());`);
const A = (expr) => como(admin.uid, expr, { admin: true });
const gente = [];
for (let i = 0; i < 44; i++) gente.push(await cuenta(`p${i}`));
const [ana, beto, caro, dani] = gente;

const TITULOS = Array.from({ length: 16 }, (_, i) => ({ tipo: i % 3 ? "movie" : "tv", tmdb_id: 900000 + i, titulo: `[PRUEBA] Título ${i + 1}`, anio: 2000 + i, poster: `/prueba${i + 1}.jpg` }));
const j = (x) => lit(JSON.stringify(x));
const mundiales = [];
async function mundialProgramado(nombre, inicioMs) {
  const m = await A(`mundialito_admin_crear(${lit(nombre)}, 'Prueba', 'Bajada de prueba')`);
  mundiales.push(m.id);
  await A(`mundialito_admin_guardar(${lit(m.id)}, ${lit(nombre)}, 'Prueba', 'Bajada de prueba', ${j(TITULOS)}::jsonb)`);
  return A(`mundialito_admin_programar(${lit(m.id)}, ${lit(iso(inicioMs))})`);
}
const cruce = (m, r, n) => m.cruces.find((c) => c.ronda === r && c.numero === n);
const ver = (uid, id) => como(uid, `mundialito_ver(${lit(id)})`);
const votar = (uid, cruceId, lado) => como(uid, `mundialito_votar(${lit(cruceId)}, ${lit(lado)})`);
const votarVarios = (personas, cruceId, lado) => Promise.all(personas.map((p) => votar(p.uid, cruceId, typeof lado === "function" ? lado(p) : lado)));

try {
  // =========================================================== Circuito editorial
  let borrador;
  await prueba("permisos: sin admin+MFA no hay panel; sin sesión no se vota; las tablas están cerradas", async () => {
    await rechaza(como(ana.uid, "mundialito_admin_lista()"), "mundialito_sin_permiso");
    await rechaza(como(admin.uid, "mundialito_admin_lista()"), "mundialito_sin_permiso"); // admin en aal1
    await rechaza(como(null, `mundialito_votar(${lit(randomUUID())}, 'a')`), "permission denied");
    for (const t of ["mundiales", "mundial_titulos", "mundial_cruces", "mundial_votos", "mundialito_config"]) {
      await rechaza(como(ana.uid, `(select count(*) from public.${t})`), "permission denied");
    }
    await rechaza(como(ana.uid, `mundialito_resolver(${lit(randomUUID())})`), "permission denied");
    const p = await como(null, "mundialito_portada()");
    assert.equal(p.sesion, false);
  });

  await prueba("borrador: crear, cargar 16 títulos, reordenar el cuadro y validar", async () => {
    borrador = await A(`mundialito_admin_crear('[PRUEBA] Borrador', 'Tema', '')`);
    mundiales.push(borrador.id);
    assert.equal(borrador.estado, "borrador");
    let m = await A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', 'Tema', 'Bajada', ${j(TITULOS)}::jsonb)`);
    assert.equal(m.titulos.length, 16);
    const reordenados = [...TITULOS].reverse();
    m = await A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', 'Tema', 'Bajada', ${j(reordenados)}::jsonb)`);
    assert.equal(m.titulos[0].tmdb_id, 900015);
    assert.equal(m.titulos[15].tmdb_id, 900000);
    await rechaza(A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', '', '', ${j([TITULOS[0], TITULOS[0]])}::jsonb)`), "mundialito_titulo_repetido");
    await rechaza(A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', '', '', ${j([...TITULOS, { ...TITULOS[0], tmdb_id: 1 }])}::jsonb)`), "mundialito_demasiados_titulos");
    await rechaza(A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', '', '', ${j([{ ...TITULOS[0], poster: "javascript:alert(1)" }])}::jsonb)`), "mundialito_titulos_invalidos");
    // Lo rechazado no borró lo guardado.
    m = await A(`mundialito_admin_ver(${lit(borrador.id)})`);
    assert.equal(m.titulos.length, 16);
  });

  await prueba("programar: exige nombre, temática, 16 títulos y fecha futura (descripción opcional); programado no se edita: se desprograma", async () => {
    await A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', 'Tema', 'Bajada', ${j(TITULOS.slice(0, 15))}::jsonb)`);
    await rechaza(A(`mundialito_admin_programar(${lit(borrador.id)}, ${lit(iso(T0))})`), "mundialito_faltan_titulos");
    // La temática es obligatoria para programar (no para guardar).
    await A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', '', 'Bajada', ${j(TITULOS)}::jsonb)`);
    await rechaza(A(`mundialito_admin_programar(${lit(borrador.id)}, ${lit(iso(T0))})`), "mundialito_falta_tema");
    // Portada: mosaico (null), ilustración o un path de TMDB; nada más.
    await rechaza(A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', 'Tema', 'Bajada', ${j(TITULOS)}::jsonb, 'https://evil.example/x.jpg')`), "mundialito_portada_invalida");
    // La descripción es opcional: sin ella se programa igual.
    let m = await A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', 'Tema', '', ${j(TITULOS.map((t, i) => (i === 0 ? { ...t, fondo: "/fondo1.jpg" } : t)))}::jsonb, '/fondo1.jpg')`);
    assert.equal(m.portada, "/fondo1.jpg");
    assert.equal(m.titulos[0].fondo, "/fondo1.jpg");
    await rechaza(A(`mundialito_admin_programar(${lit(borrador.id)}, ${lit(iso(T0 - 48 * H))})`), "mundialito_inicio_pasado");
    m = await A(`mundialito_admin_programar(${lit(borrador.id)}, ${lit(iso(T0))})`);
    assert.equal(m.estado, "programado");
    assert.equal(m.fase, "programado");
    assert.equal(m.bajada, "");
    assert.equal(m.editable, false, "programado no se edita");
    assert.equal(m.cruces.length, 15);
    assert.deepEqual(m.cruces.filter((c) => c.ronda === 1).map((c) => [c.a, c.b]), [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16]]);
    assert.ok(m.cruces.filter((c) => c.ronda > 1).every((c) => c.fase === "espera"));
    const r1 = cruce(m, 1, 1);
    assert.equal(Date.parse(r1.cierra) - Date.parse(r1.abre), 48 * H);
    // Programado: ni guardar, ni reprogramar, ni tocar títulos por debajo.
    await rechaza(A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', 'Tema', 'Bajada', ${j(TITULOS)}::jsonb)`), "mundialito_congelado");
    await rechaza(A(`mundialito_admin_programar(${lit(borrador.id)}, ${lit(iso(T0 + 24 * H))})`), "mundialito_congelado");
    const r = await psqlAsync(`update public.mundial_titulos set titulo = 'Otro' where mundial_id = ${lit(borrador.id)} and posicion = 1`);
    assert.notEqual(r.status, 0); assert.match(r.stderr, /mundialito_congelado/);
    // Invisible y sin votos antes del comienzo.
    await rechaza(ver(ana.uid, borrador.id), "mundialito_inexistente");
    const p = await como(ana.uid, "mundialito_portada()");
    assert.ok(!p.vigentes.some((x) => x.id === borrador.id));
    await rechaza(votar(ana.uid, r1.id, "a"), "mundialito_cruce_cerrado");
    // Para editar: desprogramar (vuelve a borrador sin fecha ni cruces), revisar y volver a programar.
    m = await A(`mundialito_admin_desprogramar(${lit(borrador.id)})`);
    assert.equal(m.estado, "borrador");
    assert.equal(m.inicio, null);
    assert.equal(m.cruces.length, 0);
    assert.equal(m.editable, true);
    const cambiados = [{ ...TITULOS[15], tmdb_id: 990001, titulo: "[PRUEBA] Reemplazo" }, ...TITULOS.slice(1, 15), TITULOS[0]];
    m = await A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', 'Tema', 'Bajada', ${j(cambiados)}::jsonb)`);
    assert.equal(m.titulos[0].titulo, "[PRUEBA] Reemplazo");
    assert.equal(m.portada, null, "guardar sin portada vuelve al mosaico");
    await A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] Borrador', 'Tema', 'Bajada', ${j(TITULOS)}::jsonb)`);
    m = await A(`mundialito_admin_programar(${lit(borrador.id)}, ${lit(iso(T0))})`);
    assert.equal(m.cruces.length, 15);
    assert.equal(Date.parse(cruce(m, 1, 1).abre), T0);
  });

  await prueba("al comenzar se congela: ni títulos, ni cuadro, ni fecha, ni ganador a mano", async () => {
    reloj(T0 + H);
    await rechaza(A(`mundialito_admin_guardar(${lit(borrador.id)}, '[PRUEBA] X', '', '', ${j(TITULOS)}::jsonb)`), "mundialito_congelado");
    await rechaza(A(`mundialito_admin_programar(${lit(borrador.id)}, ${lit(iso(T0 + 100 * H))})`), "mundialito_congelado");
    assert.equal((await A(`mundialito_admin_ver(${lit(borrador.id)})`)).editable, false);
    await rechaza(A(`mundialito_admin_desprogramar(${lit(borrador.id)})`), "mundialito_congelado");
    await rechaza(A(`mundialito_admin_borrar(${lit(borrador.id)})`), "mundialito_congelado");
    // Aun como dueño de la base (sin pasar por las funciones), los triggers lo impiden.
    const intentos = [
      `update public.mundial_titulos set titulo = 'Otro' where mundial_id = ${lit(borrador.id)} and posicion = 1`,
      `delete from public.mundial_titulos where mundial_id = ${lit(borrador.id)}`,
      `update public.mundial_cruces set a = 2, b = 1 where mundial_id = ${lit(borrador.id)} and ronda = 1 and numero = 1`,
      `update public.mundiales set inicio = inicio + interval '1 day' where id = ${lit(borrador.id)}`,
      `update public.mundial_cruces set ganador = a, fase = 'resuelto', resolucion = 'votos', resuelto_en = now(), votos_a = 1, votos_b = 0 where mundial_id = ${lit(borrador.id)} and ronda = 1 and numero = 2`,
      `delete from public.mundial_cruces where mundial_id = ${lit(borrador.id)}`,
    ];
    for (const sql of intentos) {
      const r = await psqlAsync(sql);
      assert.notEqual(r.status, 0, sql);
      assert.match(r.stderr, /mundialito_congelado|mundialito_ganador_manual/, sql);
    }
    const sinFuncion = sqlOk(`select count(*) from pg_proc where proname like 'mundialito%' and (proname like '%ganador%' or proname like '%elegir%')`);
    assert.equal(sinFuncion, "0");
  });

  // =================================================================== Votación
  let m1; // borrador ya en juego
  await prueba("votar: exige sesión; un voto por cuenta y cruce; sin cambios después", async () => {
    m1 = await ver(ana.uid, borrador.id);
    assert.equal(m1.fase, "en_juego");
    assert.equal(m1.ronda, 1);
    const c = cruce(m1, 1, 1);
    await rechaza(como(null, `mundialito_votar(${lit(c.id)}, 'a')`), "permission denied");
    let r = await votar(ana.uid, c.id, "a");
    assert.deepEqual(r, { resultado: "registrado", lado: "a" });
    r = await votar(ana.uid, c.id, "b");
    assert.deepEqual(r, { resultado: "ya_votado", lado: "a" });
    await rechaza(votar(ana.uid, c.id, "c"), "mundialito_lado_invalido");
    await rechaza(psqlAsync(`update public.mundial_votos set lado = 'b'`).then((x) => { if (x.status) throw new Error(x.stderr); }), "mundialito_voto_definitivo");
    assert.equal(sqlOk(`select lado from public.mundial_votos where cruce_id = ${lit(c.id)} and user_id = ${lit(ana.uid)}`), "a");
  });

  await prueba("parciales: sólo para quien votó; nunca conteos antes del cierre", async () => {
    const c = cruce(m1, 1, 1);
    await votar(beto.uid, c.id, "b");
    await votar(caro.uid, c.id, "a");
    const vistaAna = cruce(await ver(ana.uid, borrador.id), 1, 1);
    assert.equal(vistaAna.mi_voto, "a");
    assert.equal(vistaAna.pct_a, 67);
    assert.equal(vistaAna.pct_b, 33);
    assert.equal(vistaAna.parcial, true);
    assert.equal(vistaAna.votos_a, null);
    const vistaDani = cruce(await ver(dani.uid, borrador.id), 1, 1);
    assert.equal(vistaDani.pct_a, null);
    assert.equal(vistaDani.mi_voto, null);
    const vistaAnon = cruce(await ver(null, borrador.id), 1, 1);
    assert.equal(vistaAnon.pct_a, null);
  });

  await prueba("votos simultáneos: 40 cuentas a la vez en el mismo cruce, todos contados una vez", async () => {
    const c = cruce(m1, 1, 2);
    const res = await votarVarios(gente.slice(4, 44), c.id, (p) => (gente.indexOf(p) % 2 ? "a" : "b"));
    assert.equal(res.filter((x) => x.resultado === "registrado").length, 40);
    assert.equal(sqlOk(`select count(*) from public.mundial_votos where cruce_id = ${lit(c.id)}`), "40");
  });

  await prueba("votos duplicados simultáneos: la misma cuenta 12 veces a la vez → un solo voto", async () => {
    const c = cruce(m1, 1, 3);
    const res = await Promise.all(Array.from({ length: 12 }, (_, i) => votar(dani.uid, c.id, i % 2 ? "a" : "b")));
    assert.equal(res.filter((x) => x.resultado === "registrado").length, 1);
    const lado = sqlOk(`select lado from public.mundial_votos where cruce_id = ${lit(c.id)} and user_id = ${lit(dani.uid)}`);
    assert.ok(res.every((x) => x.lado === lado));
    assert.equal(sqlOk(`select count(*) from public.mundial_votos where cruce_id = ${lit(c.id)}`), "1");
  });

  // ===================================================================== Cierres
  await prueba("cierre al límite: un voto en curso antes del cierre entra y la resolución lo espera", async () => {
    const c = cruce(m1, 1, 4);
    await votar(ana.uid, c.id, "b"); // 0 a 1 hasta acá
    reloj(T0 + 48 * H - 1000);
    // Voto de Beto que se queda abierto 2 s con el candado compartido tomado.
    const lento = como(beto.uid, `mundialito_votar(${lit(c.id)}, 'a')`, { extra: "select pg_sleep(2);" });
    await new Promise((r) => setTimeout(r, 600));
    reloj(T0 + 48 * H + 1000);
    const t = Date.now();
    const resolucion = como(caro.uid, `mundialito_ver(${lit(borrador.id)})`);
    assert.equal((await lento).resultado, "registrado");
    const vista = await resolucion;
    assert.ok(Date.now() - t > 900, "la resolución tenía que esperar al voto en curso");
    const cc = cruce(vista, 1, 4);
    // 1 a 1: el voto lento se contó (si no, ganaba B 1 a 0) → sorteo por empate.
    assert.equal(cc.fase, "resuelto");
    assert.equal(cc.resolucion, "sorteo");
    assert.equal(cc.sorteo.motivo, "empate");
    assert.deepEqual([cc.votos_a, cc.votos_b], [1, 1]);
  });

  await prueba("cierre: más votos avanza; empate con votos y sin votos se sortean; nadie queda pendiente", async () => {
    const vista = await ver(dani.uid, borrador.id);
    const c1 = cruce(vista, 1, 1);
    assert.equal(c1.fase, "resuelto");
    assert.equal(c1.resolucion, "votos");
    assert.equal(c1.sorteo, null);
    assert.equal(c1.ganador, 1);
    assert.deepEqual([c1.votos_a, c1.votos_b, c1.pct_a, c1.pct_b], [2, 1, 67, 33]);
    assert.equal(c1.parcial, false);
    await rechaza(votar(dani.uid, c1.id, "a"), "mundialito_cruce_cerrado");
    // Empate con votos (20 a 20): sorteo, con las cantidades publicadas.
    const c2 = cruce(vista, 1, 2);
    assert.equal(c2.resolucion, "sorteo");
    assert.equal(c2.sorteo.motivo, "empate");
    assert.deepEqual([c2.votos_a, c2.votos_b, c2.pct_a], [20, 20, 50]);
    // Sin votos (5 a 8): sorteo con motivo propio, distinto del empate.
    for (const n of [5, 6, 7, 8]) {
      const c = cruce(vista, 1, n);
      assert.equal(c.fase, "resuelto", `cruce ${n}`);
      assert.equal(c.resolucion, "sorteo");
      assert.equal(c.sorteo.motivo, "sin_votos");
      assert.deepEqual([c.votos_a, c.votos_b, c.pct_a], [0, 0, null]);
      assert.ok(Number.isInteger(c.sorteo.valor));
      assert.match(c.sorteo.regla, /par/);
      assert.equal(c.ganador, c.sorteo.valor % 2 === 0 ? c.a : c.b);
    }
    await rechaza(votar(dani.uid, cruce(vista, 1, 5).id, "a"), "mundialito_cruce_cerrado");
    // No hay fases intermedias ni funciones para reabrir.
    assert.ok(vista.cruces.every((c) => ["espera", "votacion", "resuelto"].includes(c.fase)));
    assert.equal(sqlOk(`select count(*) from pg_proc where proname like 'mundialito%' and (proname like '%reabrir%' or proname like '%prorroga%')`), "0");
    // La ronda 2 ya abrió, con todos sus participantes y sus 48 h completas desde el cierre.
    const r2 = vista.cruces.filter((c) => c.ronda === 2);
    assert.ok(r2.every((c) => c.fase === "votacion" && Date.parse(c.abre) === T0 + 48 * H && Date.parse(c.cierra) === T0 + 96 * H));
    assert.deepEqual(r2.map((c) => [c.a, c.b]), [0, 1, 2, 3].map((k) => [cruce(vista, 1, k * 2 + 1).ganador, cruce(vista, 1, k * 2 + 2).ganador]));
    assert.equal(vista.ronda, 2);
    assert.equal(sqlOk(`select count(*) from public.mundialito_prueba_sorteos where cruce_id in (select id from public.mundial_cruces where mundial_id = ${lit(borrador.id)})`), "6");
  });

  await prueba("cierres simultáneos: diez lecturas a la vez al vencer la ronda 2 → un solo sorteo por cruce", async () => {
    const v = await ver(null, borrador.id);
    const [k1, k2, k3, k4] = [1, 2, 3, 4].map((n) => cruce(v, 2, n));
    await votarVarios([ana], k1.id, "a");
    await votarVarios([beto], k1.id, "b"); // 1 a 1
    // k2 sin votos
    await votarVarios([ana, beto, caro], k3.id, "a");
    await votarVarios([ana, beto, caro], k4.id, "b");
    reloj(T0 + 96 * H + 1000);
    const vistas = await Promise.all(Array.from({ length: 10 }, (_, i) => ver(i % 2 ? null : gente[i].uid, borrador.id)));
    const huellas = new Set(vistas.map((x) => JSON.stringify(x.cruces.map((c) => [c.id, c.fase, c.ganador, c.resolucion, c.sorteo, c.abre, c.cierra]))));
    assert.equal(huellas.size, 1);
    const r2 = vistas[0].cruces.filter((c) => c.ronda === 2);
    assert.deepEqual(r2.map((c) => c.sorteo?.motivo ?? c.resolucion), ["empate", "sin_votos", "votos", "votos"]);
    assert.equal(vistas[0].ronda, 3);
    assert.ok(vistas[0].cruces.filter((c) => c.ronda === 3).every((c) => Date.parse(c.abre) === T0 + 96 * H && Date.parse(c.cierra) === T0 + 144 * H));
    // Auditoría de la batería: cada cruce sorteado se escribió UNA vez.
    assert.equal(sqlOk(`select count(*) || '/' || count(distinct cruce_id) from public.mundialito_prueba_sorteos where cruce_id in (select id from public.mundial_cruces where mundial_id = ${lit(borrador.id)})`), "8/8");
    assert.equal(sqlOk(`select count(*) from public.mundial_cruces where mundial_id = ${lit(borrador.id)}`), "15");
  });

  await prueba("el sorteo no cambia: recargas, reintentos y escrituras directas lo dejan igual", async () => {
    const foto = (x) => JSON.stringify(x.cruces.filter((c) => c.resolucion === "sorteo").map((c) => [c.id, c.ganador, c.sorteo]));
    const antes = foto(await ver(null, borrador.id));
    for (let i = 0; i < 5; i++) assert.equal(foto(await ver(ana.uid, borrador.id)), antes);
    await Promise.all(Array.from({ length: 6 }, () => como(ana.uid, "mundialito_portada()")));
    assert.equal(foto(await ver(null, borrador.id)), antes);
    const c = JSON.parse(antes)[0];
    const intentos = [
      `update public.mundial_cruces set sorteo = sorteo || '{"valor": 1}' where id = ${lit(c[0])}`,
      `begin; select set_config('mundialito.resolviendo', 'si', true); update public.mundial_cruces set ganador = case when ganador = a then b else a end where id = ${lit(c[0])}; commit;`,
      `update public.mundial_cruces set fase = 'votacion', ganador = null, resolucion = null, sorteo = null where id = ${lit(c[0])}`,
    ];
    for (const sql of intentos) {
      const r = await psqlAsync(sql);
      assert.notEqual(r.status, 0, sql);
      assert.match(r.stderr, /mundialito_congelado/, sql);
    }
    assert.equal(foto(await ver(null, borrador.id)), antes);
  });

  await prueba("final empatada: campeona por sorteo en «Ganadores»; los votos de quien se va de la cuenta se borran sin tocar lo cerrado", async () => {
    let v = await ver(null, borrador.id);
    for (const c of v.cruces.filter((x) => x.ronda === 3)) await votarVarios([ana, beto], c.id, "b");
    reloj(Date.parse(cruce(v, 3, 1).cierra) + 1000);
    v = await ver(null, borrador.id);
    const f = cruce(v, 4, 1);
    assert.equal(Date.parse(f.abre), T0 + 144 * H);
    assert.equal(Date.parse(f.cierra), T0 + 192 * H);
    await votarVarios([ana, beto], f.id, "a");
    await votarVarios([caro, dani], f.id, "b");
    reloj(Date.parse(f.cierra) + 1000);
    const p = await como(null, "mundialito_portada()");
    const t = p.terminados.find((x) => x.id === borrador.id);
    assert.ok(t, "el mundial tenía que figurar entre los terminados");
    assert.equal(t.fase, "terminado");
    assert.equal(Date.parse(t.terminado_en), T0 + 192 * H);
    const fr = cruce(await ver(null, borrador.id), 4, 1);
    assert.equal(fr.resolucion, "sorteo");
    assert.equal(t.campeon.pos, fr.ganador);
    assert.equal(t.final.resolucion, "sorteo");
    assert.equal(t.final.motivo_sorteo, "empate");
    assert.equal(t.final.pct_ganador, 50);
    assert.deepEqual([t.final.votos_ganador, t.final.votos_rival], [2, 2]);
    assert.ok(!p.vigentes.some((x) => x.id === borrador.id));
    const antes = sqlOk(`select votos_a || '-' || votos_b from public.mundial_cruces where id = ${lit(f.id)}`);
    await srv.auth.admin.deleteUser(dani.uid);
    cuentas.splice(cuentas.indexOf(dani.uid), 1);
    assert.equal(sqlOk(`select count(*) from public.mundial_votos where user_id = ${lit(dani.uid)}`), "0");
    assert.equal(sqlOk(`select votos_a || '-' || votos_b from public.mundial_cruces where id = ${lit(f.id)}`), antes);
  });

  await prueba("mundial sin ningún voto: termina solo en 8 días, todo por sorteo, aunque nadie consulte hasta el final", async () => {
    const m = await mundialProgramado("[PRUEBA] Sin votos", T0 + 200 * H);
    reloj(T0 + 200 * H + 8 * 24 * H + 50 * H); // primera consulta, mucho después del final lógico
    const v = await ver(null, m.id);
    assert.equal(v.fase, "terminado");
    assert.equal(Date.parse(v.terminado_en), T0 + 200 * H + 192 * H);
    assert.ok(v.cruces.every((c) => c.fase === "resuelto" && c.resolucion === "sorteo" && c.sorteo.motivo === "sin_votos"));
    for (const r of [2, 3, 4]) {
      const rr = v.cruces.filter((c) => c.ronda === r);
      assert.ok(rr.every((c) => Date.parse(c.abre) === T0 + 200 * H + (r - 1) * 48 * H && Date.parse(c.cierra) - Date.parse(c.abre) === 48 * H), `ronda ${r}`);
    }
    assert.equal(v.final.motivo_sorteo, "sin_votos");
    assert.equal(v.campeon.pos, cruce(v, 4, 1).ganador);
  });

  await prueba("mis votos: cada voto con su estado; sin sesión no hay nada", async () => {
    const mv = await como(ana.uid, "mundialito_mis_votos()");
    const g = mv.mundiales.find((x) => x.id === borrador.id);
    assert.ok(g.votos.length >= 6);
    assert.ok(g.votos.every((x) => x.elegido && x.rival && x.cruce.fase === "resuelto"));
    const anon = await como(null, "mundialito_mis_votos()");
    assert.deepEqual(anon, { sesion: false, mundiales: [] });
  });

  await prueba("interruptor: apagado, el público no ve nada; el admin con MFA sí (para revisarlo)", async () => {
    sqlOk("update public.mundialito_config set activo = false");
    const p = await como(ana.uid, "mundialito_portada()");
    assert.equal(p.terminados.length + p.vigentes.length, 0);
    await rechaza(ver(ana.uid, borrador.id), "mundialito_inexistente");
    const e = await como(ana.uid, "juegos_estado()");
    assert.equal(e.mundialito, false);
    const pa = await A("mundialito_portada()");
    assert.ok(pa.terminados.some((x) => x.id === borrador.id));
    sqlOk("update public.mundialito_config set activo = true");
  });

  await prueba("API (PostgREST): la cuenta vota por la app; anon lee pero no vota ni lee tablas", async () => {
    reloj(T0 + 300 * H);
    const m2 = await mundialProgramado("[PRUEBA] Por la API", T0 + 301 * H);
    reloj(T0 + 302 * H);
    const cli = createClient(URL_API, ANON, opc);
    const s = await cli.auth.signInWithPassword({ email: ana.email, password: ana.password });
    assert.ifError(s.error);
    const { data: vista, error } = await cli.rpc("mundialito_ver", { p_id: m2.id });
    assert.ifError(error);
    const c = cruce(vista, 1, 1);
    const { data: voto, error: e2 } = await cli.rpc("mundialito_votar", { p_cruce: c.id, p_lado: "b" });
    assert.ifError(e2);
    assert.equal(voto.resultado, "registrado");
    const anon = createClient(URL_API, ANON, opc);
    const { error: e3 } = await anon.rpc("mundialito_votar", { p_cruce: c.id, p_lado: "a" });
    assert.ok(e3, "anon no tenía que poder votar");
    const { error: e4 } = await anon.from("mundial_votos").select("*");
    assert.ok(e4, "anon no tenía que leer los votos");
    const { data: port, error: e5 } = await anon.rpc("mundialito_portada");
    assert.ifError(e5);
    assert.ok(port.vigentes.some((x) => x.id === m2.id));
  });

  await prueba("permisos de las acciones nuevas: sin admin+MFA no se cancela, retira ni duplica", async () => {
    const m = await mundialProgramado("[PRUEBA] Permisos", T0 + 390 * H);
    for (const expr of [`mundialito_admin_cancelar(${lit(m.id)}, 'Motivo de prueba')`, `mundialito_admin_retirar(${lit(m.id)}, true)`, `mundialito_admin_duplicar(${lit(m.id)})`]) {
      await rechaza(como(ana.uid, expr), "mundialito_sin_permiso");
      await rechaza(como(null, expr), "permission denied");
    }
    assert.equal((await A(`mundialito_admin_ver(${lit(m.id)})`)).estado, "programado");
  });

  await prueba("cancelar antes del comienzo: motivo obligatorio; no se publica ni se reprograma; un borrador se borra", async () => {
    reloj(T0 + 380 * H);
    const m3 = await mundialProgramado("[PRUEBA] Cancelable", T0 + 400 * H);
    await rechaza(A(`mundialito_admin_cancelar(${lit(m3.id)}, '  ')`), "mundialito_motivo_invalido");
    await rechaza(A(`mundialito_admin_cancelar(${lit(m3.id)}, null)`), "mundialito_motivo_invalido");
    const c = await A(`mundialito_admin_cancelar(${lit(m3.id)}, 'Se pasó para el año que viene.')`);
    assert.equal(c.estado, "cancelado");
    assert.equal(c.motivo_cancelacion, "Se pasó para el año que viene.");
    assert.equal(c.cancelado_en_curso, false);
    await rechaza(A(`mundialito_admin_cancelar(${lit(m3.id)}, 'Otra vez')`), "mundialito_ya_cancelado");
    await rechaza(A(`mundialito_admin_programar(${lit(m3.id)}, ${lit(iso(T0 + 500 * H))})`), "mundialito_congelado");
    await rechaza(A(`mundialito_admin_desprogramar(${lit(m3.id)})`), "mundialito_congelado");
    await rechaza(A(`mundialito_admin_guardar(${lit(m3.id)}, '[PRUEBA] X', 'Tema', '', ${j(TITULOS)}::jsonb)`), "mundialito_congelado");
    reloj(T0 + 401 * H); // ya pasó su fecha: igual nunca se publica
    await rechaza(ver(ana.uid, m3.id), "mundialito_inexistente");
    const p = await como(null, "mundialito_portada()");
    assert.ok(![...p.vigentes, ...p.terminados, ...p.cancelados].some((x) => x.id === m3.id));
    const b = await A(`mundialito_admin_crear('[PRUEBA] Borrable', '', '')`);
    await rechaza(A(`mundialito_admin_cancelar(${lit(b.id)}, 'Motivo de prueba')`), "mundialito_congelado");
    assert.equal(await A(`mundialito_admin_borrar(${lit(b.id)})`), true);
  });

  let enCurso;
  await prueba("cancelar en curso: detiene los votos, conserva el historial y muestra «Cancelado» con el motivo, sin campeona", async () => {
    reloj(T0 + 410 * H);
    enCurso = await mundialProgramado("[PRUEBA] Cancelado en curso", T0 + 411 * H);
    reloj(T0 + 412 * H);
    const v0 = await ver(ana.uid, enCurso.id);
    await votar(ana.uid, cruce(v0, 1, 1).id, "a");
    await votarVarios([beto, caro], cruce(v0, 1, 2).id, "b");
    // Vence la ronda 1 (se resuelve al cancelar) y la 2 abre; en la 2 vota Ana.
    reloj(T0 + 411 * H + 48 * H + 60 * 1000);
    const v1 = await ver(ana.uid, enCurso.id);
    assert.equal(cruce(v1, 2, 1).abierto, true);
    await votar(ana.uid, cruce(v1, 2, 1).id, "a");
    const votosAntes = sqlOk(`select count(*) from public.mundial_votos v join public.mundial_cruces c on c.id = v.cruce_id where c.mundial_id = ${lit(enCurso.id)}`);
    await rechaza(A(`mundialito_admin_retirar(${lit(enCurso.id)}, true)`), "mundialito_en_curso");
    const c = await A(`mundialito_admin_cancelar(${lit(enCurso.id)}, 'Problema con los derechos de un título.')`);
    assert.equal(c.estado, "cancelado");
    assert.equal(c.cancelado_en_curso, true);
    // Los votos se detienen (también los que ya estaban en vuelo: lo comprueba el candado).
    await rechaza(votar(beto.uid, cruce(v1, 2, 1).id, "b"), "mundialito_cancelado");
    // El público lo ve cancelado, con el motivo y sin campeona; nada abierto.
    const v2 = await ver(null, enCurso.id);
    assert.equal(v2.fase, "cancelado");
    assert.equal(v2.motivo_cancelacion, "Problema con los derechos de un título.");
    assert.equal(v2.campeon, null);
    assert.equal(v2.final, null);
    assert.equal(v2.abiertos, 0);
    assert.equal(v2.ronda, 2, "se detuvo en cuartos");
    assert.ok(v2.cruces.every((x) => !x.abierto));
    assert.equal(cruce(v2, 1, 2).ganador, 4, "la ronda cerrada conserva su resultado");
    assert.equal(cruce(v2, 2, 1).fase, "votacion");
    assert.equal(cruce(v2, 2, 1).ganador, null);
    const p = await como(null, "mundialito_portada()");
    assert.ok(p.cancelados.some((x) => x.id === enCurso.id));
    assert.ok(![...p.vigentes, ...p.terminados].some((x) => x.id === enCurso.id), "ni vigente ni en «Ganadores»");
    const mv = await como(ana.uid, "mundialito_mis_votos()");
    const g = mv.mundiales.find((x) => x.id === enCurso.id);
    assert.equal(g.fase, "cancelado");
    assert.equal(g.votos.length, 2);
    // Pasado el cierre de la ronda detenida, nada se resuelve ni se sortea.
    reloj(T0 + 411 * H + 200 * H);
    const v3 = await ver(null, enCurso.id);
    assert.equal(cruce(v3, 2, 1).fase, "votacion");
    assert.equal(v3.terminado_en, null);
    assert.equal(sqlOk(`select count(*) from public.mundial_votos v join public.mundial_cruces c on c.id = v.cruce_id where c.mundial_id = ${lit(enCurso.id)}`), votosAntes);
    // Ni a mano: no se reanuda, no se cierra un cruce, no se reprograma.
    for (const sql of [
      `update public.mundiales set estado = 'programado', cancelado_en = null, motivo_cancelacion = null where id = ${lit(enCurso.id)}`,
      `update public.mundiales set motivo_cancelacion = 'Otro motivo' where id = ${lit(enCurso.id)}`,
      `update public.mundial_cruces set cierra = cierra + interval '1 day' where mundial_id = ${lit(enCurso.id)} and ronda = 2 and numero = 1`,
      `delete from public.mundial_cruces where mundial_id = ${lit(enCurso.id)}`,
    ]) {
      const r = await psqlAsync(sql);
      assert.notEqual(r.status, 0, sql); assert.match(r.stderr, /mundialito_congelado/, sql);
    }
  });

  await prueba("un mundial terminado no se cancela: conserva su resultado", async () => {
    const t = await A(`mundialito_admin_ver(${lit(borrador.id)})`);
    assert.equal(t.fase, "terminado");
    await rechaza(A(`mundialito_admin_cancelar(${lit(borrador.id)}, 'Motivo de prueba')`), "mundialito_terminado");
    const despues = await A(`mundialito_admin_ver(${lit(borrador.id)})`);
    assert.equal(despues.estado, "programado");
    assert.deepEqual(despues.cruces.map((c) => c.ganador), t.cruces.map((c) => c.ganador));
  });

  await prueba("retirar y restaurar: oculta de listas y pantallas, el enlace dice que no está disponible; registros intactos; no reanuda un cancelado", async () => {
    const fotoAntes = sqlOk(`select string_agg(id::text || ganador::text || coalesce(sorteo::text, ''), ',' order by id) from public.mundial_cruces where mundial_id = ${lit(borrador.id)}`);
    const votosAntes = sqlOk(`select count(*) from public.mundial_votos v join public.mundial_cruces c on c.id = v.cruce_id where c.mundial_id = ${lit(borrador.id)}`);
    const r = await A(`mundialito_admin_retirar(${lit(borrador.id)}, true)`);
    assert.equal(r.oculto, true);
    assert.equal(r.fase, "terminado");
    await rechaza(ver(null, borrador.id), "mundialito_no_disponible");
    await rechaza(ver(ana.uid, borrador.id), "mundialito_no_disponible");
    await rechaza(A(`mundialito_ver(${lit(borrador.id)})`), "mundialito_no_disponible");
    const p = await como(ana.uid, "mundialito_portada()");
    assert.ok(![...p.vigentes, ...p.terminados, ...p.cancelados].some((x) => x.id === borrador.id), "fuera de portada y «Ganadores»");
    const mv = await como(ana.uid, "mundialito_mis_votos()");
    assert.ok(!mv.mundiales.some((x) => x.id === borrador.id), "fuera de «Mis votos»");
    // Sigue en el panel y los registros no cambiaron.
    assert.ok((await A("mundialito_admin_lista()")).mundiales.some((x) => x.id === borrador.id && x.oculto));
    assert.equal(sqlOk(`select count(*) from public.mundial_votos v join public.mundial_cruces c on c.id = v.cruce_id where c.mundial_id = ${lit(borrador.id)}`), votosAntes);
    // Restaurar: vuelve igual.
    const b = await A(`mundialito_admin_retirar(${lit(borrador.id)}, false)`);
    assert.equal(b.oculto, false);
    const v = await ver(ana.uid, borrador.id);
    assert.equal(v.fase, "terminado");
    assert.ok(v.campeon);
    assert.equal(sqlOk(`select string_agg(id::text || ganador::text || coalesce(sorteo::text, ''), ',' order by id) from public.mundial_cruces where mundial_id = ${lit(borrador.id)}`), fotoAntes);
    // Cancelado en curso: se retira y se restaura, y sigue cancelado (no se reanuda).
    await A(`mundialito_admin_retirar(${lit(enCurso.id)}, true)`);
    await rechaza(ver(null, enCurso.id), "mundialito_no_disponible");
    await rechaza(votar(ana.uid, cruce(await A(`mundialito_admin_ver(${lit(enCurso.id)})`), 2, 2).id, "a"), "mundialito_inexistente");
    const rc = await A(`mundialito_admin_retirar(${lit(enCurso.id)}, false)`);
    assert.equal(rc.estado, "cancelado");
    assert.equal((await ver(null, enCurso.id)).fase, "cancelado");
    await rechaza(votar(ana.uid, cruce(rc, 2, 2).id, "a"), "mundialito_cancelado");
    // Un programado o un borrador no se retira.
    const pr = await mundialProgramado("[PRUEBA] No retirable", T0 + 900 * H);
    await rechaza(A(`mundialito_admin_retirar(${lit(pr.id)}, true)`), "mundialito_no_retirable");
    // Ni a mano: oculto en un mundial en curso o programado.
    const x = await psqlAsync(`update public.mundiales set oculto = true, oculto_en = now() where id = ${lit(pr.id)}`);
    assert.notEqual(x.status, 0);
  });

  await prueba("duplicar como borrador: datos, portada, participantes y cuadro; sin fechas, votos, resultados, sorteos ni ganadora; al programar, los mismos octavos", async () => {
    sqlOk(`set session_replication_role = replica; update public.mundiales set portada = 'ilustracion' where id = ${lit(borrador.id)}; set session_replication_role = origin;`);
    const o = await A(`mundialito_admin_ver(${lit(borrador.id)})`);
    const d = await A(`mundialito_admin_duplicar(${lit(borrador.id)})`);
    mundiales.push(d.id);
    assert.notEqual(d.id, o.id);
    assert.equal(d.estado, "borrador");
    assert.equal(d.nombre, `Copia de ${o.nombre}`.slice(0, 60).trim());
    assert.equal(d.tema, o.tema);
    assert.equal(d.bajada, o.bajada);
    assert.equal(d.portada, "ilustracion");
    assert.deepEqual(d.titulos, o.titulos, "mismos participantes en las mismas posiciones");
    assert.equal(d.inicio, null); assert.equal(d.programado_en, null); assert.equal(d.terminado_en, null);
    assert.equal(d.cruces.length, 0);
    assert.equal(d.sorteos, 0);
    assert.equal(d.editable, true);
    assert.equal(sqlOk(`select count(*) from public.mundial_votos v join public.mundial_cruces c on c.id = v.cruce_id where c.mundial_id = ${lit(d.id)}`), "0");
    // De un cancelado también, y la copia se programa normalmente.
    const dc = await A(`mundialito_admin_duplicar(${lit(enCurso.id)})`);
    mundiales.push(dc.id);
    assert.equal(dc.estado, "borrador");
    assert.equal(dc.motivo_cancelacion, null);
    const pr = await A(`mundialito_admin_programar(${lit(dc.id)}, ${lit(iso(T0 + 1000 * H))})`);
    assert.equal(pr.estado, "programado");
    // Al programar, los octavos se arman de las posiciones copiadas: los mismos emparejamientos
    // (los mismos dos títulos en cada cruce) que el original, y nada heredado de su juego.
    const octavos = (id) => sqlOk(`select string_agg(c.numero || ':' || ta.tipo || ta.tmdb_id || '-' || tb.tipo || tb.tmdb_id, ',' order by c.numero)
      from public.mundial_cruces c join public.mundial_titulos ta on ta.mundial_id = c.mundial_id and ta.posicion = c.a
      join public.mundial_titulos tb on tb.mundial_id = c.mundial_id and tb.posicion = c.b where c.mundial_id = ${lit(id)} and c.ronda = 1`);
    assert.equal(octavos(dc.id), octavos(enCurso.id), "mismos emparejamientos de octavos");
    assert.equal(octavos(dc.id).split(",").length, 8);
    assert.equal(sqlOk(`select count(*) from public.mundial_cruces where mundial_id = ${lit(dc.id)} and (ganador is not null or resolucion is not null or sorteo is not null or (ronda > 1 and (a is not null or b is not null)))`), "0", "sin resultados, sorteos ni ganadora");
    assert.equal(sqlOk(`select count(*) from public.mundial_votos v join public.mundial_cruces c on c.id = v.cruce_id where c.mundial_id = ${lit(dc.id)}`), "0");
    assert.equal(sqlOk(`select (terminado_en is null and cancelado_en is null)::text from public.mundiales where id = ${lit(dc.id)}`), "true");
    // El original sigue intacto.
    assert.equal((await A(`mundialito_admin_ver(${lit(enCurso.id)})`)).estado, "cancelado");
  });
} finally {
  // Limpieza: los triggers impiden borrar mundiales empezados; acá se apagan sólo para esto.
  const ids = sqlOk(`select coalesce(string_agg(quote_literal(id), ','), '') from public.mundiales where nombre like '%[PRUEBA]%'`);
  if (ids) sqlOk(`set session_replication_role = replica; delete from public.mundial_votos where cruce_id in (select id from public.mundial_cruces where mundial_id in (${ids})); delete from public.mundial_cruces where mundial_id in (${ids}); delete from public.mundial_titulos where mundial_id in (${ids}); delete from public.mundiales where id in (${ids}); set session_replication_role = origin;`);
  // Los factores 2FA del admin se insertan por SQL, sin secreto, y con ellos Auth no puede leer la
  // cuenta para borrarla (500): se quitan antes. Un borrado fallido se informa, no se calla.
  if (cuentas.length) sqlOk(`delete from auth.mfa_factors where user_id in (${cuentas.map(lit).join(",")})`);
  const sinBorrar = [];
  for (const uid of cuentas) { const { error } = await srv.auth.admin.deleteUser(uid); if (error) sinBorrar.push(uid); }
  if (sinBorrar.length) { console.error(`limpieza: ${sinBorrar.length} cuentas de la batería no se pudieron borrar.`); process.exitCode = 1; }
  // El reloj real vuelve (la definición de 034).
  aplicarArchivo("supabase/migrations/034_mundialito.sql");
  sqlOk("drop trigger if exists mundialito_prueba_auditar on public.mundial_cruces; drop function if exists public.mundialito_prueba_auditar(); drop table if exists public.mundialito_prueba_sorteos;");
  sqlOk("drop table if exists public.mundialito_reloj_prueba; update public.mundialito_config set activo = false;");
  console.log("\nlimpieza: mundiales [PRUEBA] y cuentas de la batería borrados; reloj real restituido.");
}
cerrar();
