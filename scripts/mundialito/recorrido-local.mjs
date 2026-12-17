#!/usr/bin/env node
// Recorrido LOCAL de «Mundialito Yump» para la revisión del dueño. SÓLO en la instancia aislada
// `yump-mundialito` (nunca la base local de `streamingcentral` ni `yump-pruebas`).
//
//   node scripts/mundialito/instancia.mjs preparar
//   YUMP_PROYECTO_LOCAL=yump-mundialito node --env-file=.env.mundialito-local scripts/mundialito/recorrido-local.mjs preparar
//   YUMP_PROYECTO_LOCAL=yump-mundialito node --env-file=.env.mundialito-local scripts/mundialito/recorrido-local.mjs codigo
//   YUMP_PROYECTO_LOCAL=yump-mundialito node --env-file=.env.mundialito-local scripts/mundialito/recorrido-local.mjs acceso
//   YUMP_PROYECTO_LOCAL=yump-mundialito node --env-file=.env.mundialito-local scripts/mundialito/recorrido-local.mjs estado
//   YUMP_PROYECTO_LOCAL=yump-mundialito node --env-file=.env.mundialito-local scripts/mundialito/recorrido-local.mjs terminar
//
// `preparar` arma, con el reloj REAL de hoy como referencia, ocho mundiales en estados distintos:
// cinco en juego (octavos, cuartos y semifinales con cruces definidos por penales, final abierta)
// y tres terminados: uno por votos, uno con la final EMPATADA y otro con la final SIN VOTOS, las
// dos por penales; además un borrador y uno programado para el panel. Los títulos, años y
// pósters son REALES del catálogo (los de la muestra aprobada); los votos son de cuentas
// FICTICIAS locales. Para eso fija por un rato un reloj de prueba en `mundialito_ahora()`, juega
// las rondas en el pasado y lo devuelve: desde ahí todo avanza solo con la hora real.
// Cuentas: un admin con dos factores TOTP, una persona «revisora» con votos hechos y 24 votantes
// ficticios. Correos y contraseñas quedan en `.recorrido-mundialito.local.json` (ignorado por Git).
// Opcional: `MUNDIALITO_CLAVE_VERIFICACION` crea además una cuenta de verificación sin votos.
// Además, para el panel: uno CANCELADO en curso (con motivo) y uno RETIRADO de la vista pública.
// `codigo`: el código TOTP vigente del admin, para entrar a /admin/mundialito.
// `acceso`: para que el DUEÑO entre en su terminal: direcciones, correo y contraseña de la cuenta
//   admin local y de la revisora, y el código 2FA vigente. Son cuentas DESCARTABLES de la
//   instancia aislada (no son cuentas reales); el comando no se corre en sesiones automatizadas.
// `terminar`: borra los mundiales y las cuentas del recorrido y apaga el interruptor.
import { createClient } from "@supabase/supabase-js";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";
import { aplicarArchivo, contenedor, psql, sqlOk, urlLocal } from "../comunidad/local.mjs";

const ARCHIVO = ".recorrido-mundialito.local.json";
const URL_API = urlLocal(process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.API_URL);
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.ANON_KEY;
const SRV = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SERVICE_ROLE_KEY;
if (!ANON || !SRV) { console.error("Faltan las claves locales (¿--env-file=.env.mundialito-local?)"); process.exit(2); }
if (!/mundialito/.test(contenedor())) { console.error(`Este recorrido sólo corre en la instancia aislada (base: ${contenedor()}). Usá YUMP_PROYECTO_LOCAL=yump-mundialito.`); process.exit(2); }
const opc = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const srv = createClient(URL_API, SRV, opc);
const lit = (s) => (s === null || s === undefined ? "null" : `'${String(s).replace(/'/g, "''")}'`);
const H = 3600_000, MIN = 60_000;
const iso = (ms) => new Date(ms).toISOString();

function base32(s) {
  const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = "";
  for (const c of s.replace(/=+$/, "").toUpperCase()) bits += a.indexOf(c).toString(2).padStart(5, "0");
  const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
function totp(secreto) {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", base32(secreto)).update(b).digest(); const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
const leer = () => (existsSync(ARCHIVO) ? JSON.parse(readFileSync(ARCHIVO, "utf8")) : null);

// --- Títulos reales de la muestra aprobada ------------------------------------------------
const ctx = { window: {} };
vm.runInNewContext(readFileSync("docs/yump-play/prototipo-mundialito/titulos.js", "utf8"), ctx);
vm.runInNewContext(readFileSync("docs/yump-play/prototipo-mundialito/datos.js", "utf8"), ctx);
const TIT = ctx.window.TITULOS;
const DEF = Object.fromEntries(ctx.window.MUNDIALES.map((m) => [m.id, m]));
const titulo = (k) => {
  const [nombre, anio, poster] = TIT[k];
  return { tipo: k[0] === "t" ? "tv" : "movie", tmdb_id: Number(k.slice(1)), titulo: nombre, anio, poster: poster ? `/${poster}` : null };
};

// --- Reloj de prueba (el de la batería) ---------------------------------------------------
function instalarReloj() {
  sqlOk(`create table if not exists public.mundialito_reloj_prueba (id boolean primary key default true check (id), t timestamptz not null);
revoke all on public.mundialito_reloj_prueba from public, anon, authenticated;
create or replace function public.mundialito_ahora() returns timestamptz language sql volatile as $$
  select coalesce((select t from public.mundialito_reloj_prueba), clock_timestamp()) $$;
revoke all on function public.mundialito_ahora() from public, anon, authenticated;`);
}
function quitarReloj() {
  aplicarArchivo("supabase/migrations/034_mundialito.sql"); // vuelve la definición real
  sqlOk("drop table if exists public.mundialito_reloj_prueba");
}
const AHORA = Date.now();
function reloj(ms) {
  if (ms >= AHORA) throw new Error("el reloj de prueba tiene que quedar en el pasado");
  sqlOk(`insert into public.mundialito_reloj_prueba (id, t) values (true, ${lit(iso(ms))}) on conflict (id) do update set t = excluded.t`);
}

// --- Cuentas --------------------------------------------------------------------------------
async function borrarCorreo(email) {
  const { data } = await srv.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) if (u.email === email) await srv.auth.admin.deleteUser(u.id);
}
async function cuenta(et, { admin = false, password = null } = {}) {
  const email = `mundialito-${et}@recorrido.test`;
  password ??= `Mu-${randomBytes(12).toString("base64url")}`;
  await borrarCorreo(email);
  const { data, error } = await srv.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const uid = data.user.id;
  sqlOk(`update public.profiles set onboarding_completed = true${admin ? ", is_admin = true" : ""} where id = ${lit(uid)}`);
  const c = { email, password, uid };
  if (admin) {
    const cli = createClient(URL_API, ANON, opc);
    const s = await cli.auth.signInWithPassword({ email, password }); if (s.error) throw s.error;
    c.totp = [];
    for (let i = 0; i < 2; i++) {
      const en = await cli.auth.mfa.enroll({ factorType: "totp", friendlyName: `recorrido-${i}` }); if (en.error) throw en.error;
      const ch = await cli.auth.mfa.challenge({ factorId: en.data.id }); if (ch.error) throw ch.error;
      const v = await cli.auth.mfa.verify({ factorId: en.data.id, challengeId: ch.data.id, code: totp(en.data.totp.secret) }); if (v.error) throw v.error;
      c.totp.push(en.data.totp.secret);
    }
  }
  return c;
}

/** Ejecuta `expr` como una cuenta (admin en aal2). Devuelve el JSON o lanza con el error. */
function como(uid, expr, admin = false) {
  const claims = { sub: uid, role: "authenticated", ...(admin ? { aal: "aal2" } : {}) };
  const r = psql(`begin; set local role authenticated;
select set_config('request.jwt.claims', ${lit(JSON.stringify(claims))}, true) \\g /dev/null
select (${expr})::text; commit;`);
  if (r.status !== 0) { const m = String(r.stderr).match(/ERROR:\s+(.*)/); throw new Error(m ? m[1] : r.stderr); }
  return JSON.parse(String(r.stdout).trim().split("\n").filter(Boolean).pop());
}
/** Muchos votos en UNA llamada a psql: una transacción por persona. */
function votarLote(votos) {
  const porUid = new Map();
  for (const v of votos) porUid.set(v.uid, [...(porUid.get(v.uid) ?? []), v]);
  let sql = "";
  for (const [uid, vs] of porUid) {
    sql += `begin; set local role authenticated;
select set_config('request.jwt.claims', ${lit(JSON.stringify({ sub: uid, role: "authenticated" }))}, true) \\g /dev/null
${vs.map((v) => `select mundialito_votar(${lit(v.cruce)}, ${lit(v.lado)}) \\g /dev/null`).join("\n")}
commit;\n`;
  }
  if (sql) sqlOk(sql);
}

// Generador determinístico (mulberry32): el mismo recorrido cada vez.
function rng(semilla) {
  let a = semilla >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// --- Escenarios ------------------------------------------------------------------------------
// haceH: horas desde el comienzo (cada ronda dura 48 h: 0-48 octavos, 48-96 cuartos, 96-144
// semifinales, 144-192 final). especiales["r-n"]: "empate" (cierra con los mismos votos → penales)
// o "vacio" (cierra sin votos → penales). revisor: cruces que votó la persona revisora.
const ESCENARIOS = [
  { id: "terror", haceH: 10, revisor: ["1-1", "1-3", "1-5"] },
  { id: "argentino", haceH: 52, especiales: { "1-3": "empate", "1-7": "vacio" }, revisor: ["1-*"] },
  { id: "futuro", haceH: 125, especiales: { "1-6": "empate", "2-2": "vacio" }, revisor: ["1-*", "2-1", "2-2"] },
  { id: "animadas", haceH: 150, especiales: { "3-1": "empate" }, revisor: ["1-2", "2-1", "3-1"] },
  { id: "noventa", haceH: 56, especiales: { "1-4": "vacio" }, revisor: ["1-1", "1-2"] },
  { id: "series", haceH: 222, especiales: { "2-3": "vacio" }, revisor: ["1-*", "2-*", "3-*", "4-*"] },
  { id: "policiales", haceH: 240, especiales: { "4-1": "empate" }, revisor: ["1-*", "4-1"] },
  { id: "sitcoms", haceH: 200, especiales: { "1-5": "vacio", "4-1": "vacio" }, revisor: ["1-1"] },
];
const tocaRevisor = (esc, r, n) => esc.revisor.some((x) => x === `${r}-${n}` || x === `${r}-*`);

function planCruce(azar, esp) {
  if (esp === "vacio") return { a: 0, b: 0 };
  if (esp === "empate") { const k = 5 + Math.floor(azar() * 5); return { a: k, b: k }; }
  const total = 7 + Math.floor(azar() * 14);
  let a = Math.round(total * (0.28 + azar() * 0.44));
  if (a * 2 === total) a += 1;
  return { a, b: total - a };
}

// `verif` (opcional): la cuenta de verificación vota del MISMO lado que la revisora en los cruces
// que terminan empatados, para ver «Tu voto» en un cruce resuelto por sorteo. Se descuenta un voto
// ficticio de ese lado, así que el empate se mantiene.
async function jugar(esc, gente, revisor, adminUid, verif = null) {
  const d = DEF[esc.id];
  const A = (expr) => como(adminUid, expr, true);
  const inicio = AHORA - esc.haceH * H;
  const azar = rng([...esc.id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7));
  reloj(inicio - 2 * H);
  const tema = d.tema.replace(/^Género · /, "");
  // Programar exige descripción breve: la del prototipo o una genérica (datos de muestra locales).
  const bajada = (d.bajada || `Dieciséis títulos de ${tema.toLowerCase()} cara a cara. Votá en cada cruce.`).slice(0, 160);
  const m0 = A(`mundialito_admin_crear(${lit(d.nombre)}, ${lit(tema)}, ${lit(bajada)})`);
  A(`mundialito_admin_guardar(${lit(m0.id)}, ${lit(d.nombre)}, ${lit(tema)}, ${lit(bajada)}, ${lit(JSON.stringify(d.titulos.map(titulo)))}::jsonb)`);
  A(`mundialito_admin_programar(${lit(m0.id)}, ${lit(iso(inicio))})`);
  const esp = esc.especiales ?? {};
  for (let r = 1; r <= 4; r++) {
    const cs = A(`mundialito_admin_ver(${lit(m0.id)})`).cruces.filter((c) => c.ronda === r);
    if (cs.some((c) => !c.abre) || cs.length === 0) break;
    const abre = Math.max(...cs.map((c) => Date.parse(c.abre)));
    if (abre + 30 * MIN >= AHORA) break;
    reloj(abre + 30 * MIN);
    const votos = [];
    for (const c of cs) {
      if (c.fase !== "votacion") continue;
      const e = esp[`${r}-${c.numero}`];
      const p = planCruce(azar, e);
      const rev = e !== "vacio" && tocaRevisor(esc, r, c.numero) ? (azar() < 0.5 ? "a" : "b") : null;
      if (rev) p[rev] = Math.max(0, p[rev] - 1);
      const conVerif = !!(rev && verif && e === "empate");
      if (conVerif) p[rev] = Math.max(0, p[rev] - 1);
      const orden = [...gente].sort(() => azar() - 0.5);
      orden.slice(0, p.a).forEach((g) => votos.push({ uid: g.uid, cruce: c.id, lado: "a" }));
      orden.slice(p.a, p.a + p.b).forEach((g) => votos.push({ uid: g.uid, cruce: c.id, lado: "b" }));
      if (rev) votos.push({ uid: revisor.uid, cruce: c.id, lado: rev });
      if (conVerif) votos.push({ uid: verif.uid, cruce: c.id, lado: rev });
    }
    votarLote(votos);
    const cierra = Math.max(...cs.map((c) => Date.parse(c.cierra)));
    if (cierra + MIN >= AHORA) break; // ronda abierta: queda para votar
    reloj(cierra + MIN);
    sqlOk(`select public.mundialito_resolver(${lit(m0.id)})`);
  }
  return m0.id;
}

async function preparar() {
  const previo = leer();
  if (previo?.admin) { console.error("Ya hay un recorrido preparado: corré `terminar` antes."); process.exit(2); }
  aplicarArchivo("supabase/migrations/034_mundialito.sql");
  const tenia = sqlOk("select has_table_privilege('authenticated', 'public.profiles', 'select')") === "t";
  if (!tenia) sqlOk("grant select on public.profiles to authenticated");
  const admin = await cuenta("admin", { admin: true });
  const revisor = await cuenta("revisora");
  const verificacion = process.env.MUNDIALITO_CLAVE_VERIFICACION ? await cuenta("verificacion", { password: process.env.MUNDIALITO_CLAVE_VERIFICACION }) : null;
  const gente = [];
  for (let i = 1; i <= 24; i++) gente.push(await cuenta(`ficticio-${String(i).padStart(2, "0")}`));
  const estado = { creado: new Date(AHORA).toISOString(), permisoProfilesConcedido: !tenia, admin, revisor, verificacion: verificacion ? { email: verificacion.email, uid: verificacion.uid } : null, ficticios: gente.map(({ uid, email }) => ({ uid, email })), mundiales: [] };
  writeFileSync(ARCHIVO, JSON.stringify(estado, null, 2));
  instalarReloj();
  sqlOk("update public.mundialito_config set activo = true"); // sin el interruptor, sólo un admin vota
  try {
    for (const esc of ESCENARIOS) {
      estado.mundiales.push(await jugar(esc, gente, revisor, admin.uid, verificacion));
      writeFileSync(ARCHIVO, JSON.stringify(estado, null, 2));
      console.log(`  ✓ ${DEF[esc.id].nombre}`);
    }
    // Para el panel: uno programado (empieza en 2 días, todavía editable) y el BORRADOR DE EJEMPLO
    // a medio armar (9 de 16 participantes, sin descripción ni fecha) para recorrer la carga completa.
    const A = (expr) => como(admin.uid, expr, true);
    reloj(AHORA - MIN);
    const mezcla = [...DEF.futuro.titulos.slice(0, 8), ...DEF.policiales.titulos.slice(0, 8)].map(titulo);
    const prog = A(`mundialito_admin_crear('Duelo de clásicos', 'Clásicos', 'Ciencia ficción contra mafia: ¿cuál llega a la final?')`);
    A(`mundialito_admin_guardar(${lit(prog.id)}, 'Duelo de clásicos', 'Clásicos', 'Ciencia ficción contra mafia: ¿cuál llega a la final?', ${lit(JSON.stringify(mezcla))}::jsonb)`);
    const manana = new Date(AHORA + 2 * 24 * H); manana.setUTCMinutes(0, 0, 0);
    A(`mundialito_admin_programar(${lit(prog.id)}, ${lit(iso(manana.getTime()))})`);
    const bor = A(`mundialito_admin_crear('Maratón de sagas', 'Sagas', '')`);
    A(`mundialito_admin_guardar(${lit(bor.id)}, 'Maratón de sagas', 'Sagas', '', ${lit(JSON.stringify(DEF.animadas.titulos.slice(0, 9).map(titulo)))}::jsonb)`);
    estado.mundiales.push(prog.id, bor.id);
  } finally {
    quitarReloj();
    writeFileSync(ARCHIVO, JSON.stringify(estado, null, 2));
  }
  sqlOk("update public.mundialito_config set activo = true");
  // El área Yump Play también, para ver la tarjeta en /jugar (sólo en esta instancia aislada).
  estado.areaYumpPlayApagada = sqlOk("select activo from public.juegos_config where clave = 'yump_play'") !== "t";
  sqlOk("update public.juegos_config set activo = true where clave = 'yump_play'");
  writeFileSync(ARCHIVO, JSON.stringify(estado, null, 2));
  // Con el reloj real: resolver lo que haya vencido mientras tanto.
  for (const id of estado.mundiales) sqlOk(`select public.mundialito_resolver(${lit(id)})`);
  // Para el panel: uno CANCELADO en curso y uno RETIRADO de la vista pública (datos de muestra).
  const A = (expr) => como(admin.uid, expr, true);
  const idDe = (nombre) => sqlOk(`select id from public.mundiales where nombre = ${lit(nombre)}`);
  A(`mundialito_admin_cancelar(${lit(idDe(DEF.noventa.nombre))}, 'Ejemplo local: uno de los títulos dejó de estar disponible.')`);
  A(`mundialito_admin_retirar(${lit(idDe(DEF.series.nombre))}, true)`);
  console.log(`\nListo: ${estado.mundiales.length} mundiales, interruptor ENCENDIDO en la instancia aislada.`);
  console.log(`Credenciales locales en ${ARCHIVO} (ignorado por Git). Código del admin: … recorrido-local.mjs codigo`);
}

async function terminar() {
  const r = leer();
  const ids = sqlOk(`select coalesce(string_agg(quote_literal(id), ','), '') from public.mundiales where creado_por = ${lit(r?.admin?.uid ?? "00000000-0000-0000-0000-000000000000")}`);
  if (ids) sqlOk(`set session_replication_role = replica; delete from public.mundial_votos where cruce_id in (select id from public.mundial_cruces where mundial_id in (${ids})); delete from public.mundial_cruces where mundial_id in (${ids}); delete from public.mundial_titulos where mundial_id in (${ids}); delete from public.mundiales where id in (${ids}); set session_replication_role = origin;`);
  for (const c of [r?.admin, r?.revisor, r?.verificacion, ...(r?.ficticios ?? [])].filter(Boolean)) await srv.auth.admin.deleteUser(c.uid).catch(() => {});
  if (r?.permisoProfilesConcedido) sqlOk("revoke select on public.profiles from authenticated");
  if (r?.areaYumpPlayApagada) sqlOk("update public.juegos_config set activo = false where clave = 'yump_play'");
  sqlOk("drop table if exists public.mundialito_reloj_prueba; update public.mundialito_config set activo = false;");
  aplicarArchivo("supabase/migrations/034_mundialito.sql");
  if (r) writeFileSync(ARCHIVO, JSON.stringify({ terminado: new Date().toISOString() }, null, 2));
  console.log("Recorrido terminado: mundiales y cuentas borrados, interruptor apagado.");
}

const accion = process.argv[2];
if (accion === "preparar") await preparar();
else if (accion === "codigo") { const r = leer(); console.log(r?.admin?.totp ? totp(r.admin.totp[0]) : "No hay recorrido preparado."); }
else if (accion === "acceso") {
  // Para el dueño, en SU terminal. Cuentas descartables de la instancia aislada.
  const r = leer();
  if (!r?.admin) { console.log("No hay recorrido preparado."); process.exit(1); }
  console.log(`App local:      http://localhost:3195/jugar/mundialito`);
  console.log(`Panel:          http://localhost:3195/admin/mundialito  (redirige al ingreso del panel)`);
  console.log(`\nAdministradora local (crear, editar, programar, cancelar, retirar, restaurar, duplicar):`);
  console.log(`  correo:       ${r.admin.email}\n  contraseña:   ${r.admin.password}\n  código 2FA:   ${totp(r.admin.totp[0])}  (cambia cada 30 s; volvé a correr «codigo»)`);
  console.log(`\nRevisora local (votos hechos, también en los cruces empatados que se sortearon):`);
  console.log(`  ingreso:      http://localhost:3195/cuenta\n  correo:       ${r.revisor.email}\n  contraseña:   ${r.revisor.password}`);
}
else if (accion === "estado") {
  const r = leer();
  console.log(r?.admin ? `admin ${r.admin.email} · revisora ${r.revisor.email} · ${r.ficticios.length} ficticios · mundiales ${sqlOk("select count(*) from public.mundiales")} · interruptor ${sqlOk("select activo from public.mundialito_config") === "t" ? "encendido" : "apagado"}` : "No hay recorrido preparado.");
}
else if (accion === "terminar") await terminar();
else { console.error("Uso: preparar | codigo | acceso | estado | terminar"); process.exit(2); }
