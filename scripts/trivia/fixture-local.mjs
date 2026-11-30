#!/usr/bin/env node
// Datos de prueba de la trivia en la base LOCAL, para recorrer /jugar/trivia en
// el navegador. SÓLO LOCAL (mismas verificaciones que la batería).
//
//   node --env-file=.env.comunidad-local scripts/trivia/fixture-local.mjs --plazo 20000 --sesion <archivo.json>
//   node --env-file=.env.comunidad-local scripts/trivia/fixture-local.mjs --limpiar
//
// Crea un desafío de HOY con 5 preguntas «[PRUEBA-TRIVIA]» y una cuenta
// `trivia-navegador-*@banco.test`, y guarda la sesión de esa cuenta en el
// archivo indicado (para cargarla en el navegador sin escribir contraseñas).
// --admin: la cuenta es admin con DOS factores TOTP y la sesión guardada es aal2
// (lo que exige is_admin_mfa() para el panel /admin/trivia).
// --limpiar borra las preguntas, desafíos, partidas y cuentas de prueba.
import { createClient } from "@supabase/supabase-js";
import { createHmac, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { aplicarArchivo, exigirBaseSinRecorrido, sqlOk, urlLocal } from "../comunidad/local.mjs";

const URL_API = urlLocal(process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.API_URL);
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.ANON_KEY;
const SRV = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SERVICE_ROLE_KEY;
const opc = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const MARCA = "[PRUEBA-TRIVIA]";
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const srv = createClient(URL_API, SRV, opc);

async function limpiar() {
  const de = `select dp.desafio_id from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id where q.texto like ${lit(MARCA + "%")}`;
  // Las tandas publicadas no se borran (trigger, E-04): la limpieza LOCAL apaga los triggers.
  sqlOk(`set session_replication_role = replica; create temp table des_prueba as ${de}; do $do$ begin if to_regclass('public.trivia_partida_totales') is not null then create temp table meses_tocados as select distinct mes from trivia_partida_totales where partida_id in (select id from trivia_partidas where desafio_id in (select desafio_id from des_prueba)); delete from trivia_partida_totales where partida_id in (select id from trivia_partidas where desafio_id in (select desafio_id from des_prueba)); delete from trivia_desafios_totalizados where desafio_id in (select desafio_id from des_prueba); delete from trivia_mensual where mes in (select mes from meses_tocados); insert into trivia_mensual (mes, user_id, aciertos, us, partidas) select t.mes, t.user_id, sum(t.aciertos), sum(t.us), count(*) from trivia_partida_totales t where t.mes in (select mes from meses_tocados) group by t.mes, t.user_id; drop table meses_tocados; end if; end $do$;
delete from trivia_respuestas where partida_id in (select id from trivia_partidas where desafio_id in (select desafio_id from des_prueba));
delete from trivia_partidas where desafio_id in (select desafio_id from des_prueba); delete from trivia_desafio_preguntas where desafio_id in (select desafio_id from des_prueba); delete from trivia_desafios where id in (select desafio_id from des_prueba); delete from trivia_preguntas where texto like ${lit(MARCA + "%")}; set session_replication_role = origin;`);
  const { data } = await srv.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) if (/^trivia-navegador-.*@banco\.test$/.test(u.email ?? "")) await srv.auth.admin.deleteUser(u.id);
}

// Baja y sube 026/027 (borra la trivia local): nunca sobre el recorrido manual.
exigirBaseSinRecorrido("fixture-local.mjs");
// La 027 (ranking) depende de la 026: se baja antes y se vuelve a aplicar después.
aplicarArchivo("supabase/migrations/027_trivia_ranking_down.sql");
aplicarArchivo("supabase/migrations/026_trivia_partidas_down.sql");
aplicarArchivo("supabase/migrations/026_trivia_partidas.sql");
aplicarArchivo("supabase/migrations/027_trivia_ranking.sql");
await limpiar();
if (process.argv.includes("--limpiar")) { console.log("limpio"); process.exit(0); }

const plazo = Number(arg("--plazo") ?? 20000);
const PREGUNTAS = [
  ["¿Quién dirigió «Relatos salvajes» (2014)?", ["Damián Szifron", "Juan José Campanella", "Lucrecia Martel", "Pablo Trapero"], "La película de seis historias fue escrita y dirigida por Damián Szifron."],
  ["¿En qué serie aparece el personaje de Walter White?", ["Breaking Bad", "Ozark", "Narcos", "Better Call Saul"], "Walter White es el protagonista de «Breaking Bad»."],
  ["¿Qué película ganó el Oscar a Mejor Película en 2020?", ["Parásitos", "1917", "Joker", "Había una vez en Hollywood"], "«Parásitos» fue la primera película en un idioma no inglés en ganarlo."],
  ["¿Cuántas películas tiene la saga original de «El Padrino»?", ["Tres", "Dos", "Cuatro", "Cinco"], "La trilogía de Coppola: 1972, 1974 y 1990."],
  ["¿Cómo se llama el robot de «Interestelar» que tiene humor ajustable?", ["TARS", "HAL", "CASE", "KIPP"], "TARS tiene un ajuste de humor y otro de honestidad."],
];
const ids = PREGUNTAS.map((_, i) => ["a", "b", "c", "d"].map((l) => `n${i + 1}${l}${randomBytes(4).toString("hex")}`));
const valores = PREGUNTAS.map(([t, ops, ex], i) => `(${lit(`${MARCA} ${t}`)}, ${lit(JSON.stringify(ids[i].map((id, k) => ({ id, texto: ops[k] }))))}::jsonb, ${lit(ids[i][0])}, ${lit(ex)}, 'Fuente de prueba', true)`).join(",");
const desafio = sqlOk(`with q as (insert into trivia_preguntas (texto, opciones, correcta_id, explicacion, fuente_nombre, lista) values ${valores} returning id, texto),
d as (insert into trivia_desafios (plazo_ms) values (${plazo}) returning id),
x as (insert into trivia_desafio_preguntas (desafio_id, orden, pregunta_id) select d.id, v.n, q.id from d, q join (values ${PREGUNTAS.map(([t], i) => `(${lit(`${MARCA} ${t}`)}, ${i + 1})`).join(",")}) v(t, n) on v.t = q.texto returning desafio_id)
select distinct desafio_id from x;`);
// Revisada y programada para hoy: publicada (E-04).
sqlOk(`update trivia_desafios set estado = 'programada', revisada_en = now(), programada_en = now(), fecha = trivia_hoy_ar() where id = ${desafio}`);

const email = `trivia-navegador-${Date.now()}@banco.test`;
const password = `Pa-${randomBytes(15).toString("base64url")}`;
const { error } = await srv.auth.admin.createUser({ email, password, email_confirm: true });
if (error) throw error;
const cli = createClient(URL_API, ANON, opc);
const s = await cli.auth.signInWithPassword({ email, password });
if (s.error) throw s.error;
let sesionFinal = s.data.session;
if (process.argv.includes("--admin")) {
  const uid = s.data.user.id;
  sqlOk(`update public.profiles set is_admin = true where id = ${lit(uid)}`);
  const b32 = (x) => { const al = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of x.replace(/=+$/, "").toUpperCase()) bits += al.indexOf(c).toString(2).padStart(5, "0"); const o = []; for (let i = 0; i + 8 <= bits.length; i += 8) o.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(o); };
  const totp = (sec) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = createHmac("sha1", b32(sec)).update(b).digest(); const o = h[h.length - 1] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0"); };
  for (let i = 0; i < 2; i++) {
    const en = await cli.auth.mfa.enroll({ factorType: "totp", friendlyName: `f${i}-${randomBytes(2).toString("hex")}` }); if (en.error) throw en.error;
    const ch = await cli.auth.mfa.challenge({ factorId: en.data.id }); if (ch.error) throw ch.error;
    const v = await cli.auth.mfa.verify({ factorId: en.data.id, challengeId: ch.data.id, code: totp(en.data.totp.secret) }); if (v.error) throw v.error;
  }
  sesionFinal = (await cli.auth.getSession()).data.session;
}
const destino = arg("--sesion");
if (destino) writeFileSync(destino, JSON.stringify(sesionFinal));
console.log(`desafío #${desafio} · plazo ${plazo} ms · cuenta de prueba creada${destino ? " · sesión guardada" : ""}`);
