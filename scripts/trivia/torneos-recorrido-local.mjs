#!/usr/bin/env node
// Recorrido LOCAL de la ETAPA 3 de «Yump Play» (torneos privados y Mi vitrina) para la
// prueba manual del dueño, con datos FICTICIOS. SÓLO LOCAL: exige la URL de
// `supabase start` y nunca lee `.env.local`. Requiere 026, 027 y 028 aplicadas y, para
// jugar, el recorrido de las etapas 1 y 2 (`recorrido-local.mjs preparar`).
//
//   node --env-file=.env.comunidad-local scripts/trivia/torneos-recorrido-local.mjs preparar
//   node --env-file=.env.comunidad-local scripts/trivia/torneos-recorrido-local.mjs terminar
//
// `preparar` crea tres cuentas con contraseña (guardadas en
// `.recorrido-torneos.local.json`, ignorado por Git) y participantes ficticios sin acceso:
//   - ORGANIZADORA (Alex): organiza «Copa del sillón» (programado, con el enlace de
//     invitación) y «Semana de cine» (en juego); participa en «Quincena de estrenos»
//     (finalizando); ganó el Don Tito de Oro de junio de 2025 y dos torneos de junio de
//     2025 (uno con empate exacto): su Mi vitrina tiene premios.
//   - PARTICIPANTE (Martina): organiza «Quincena de estrenos» y participa en los demás.
//   - NUEVA (Juli): sin torneos ni premios, para abrir la invitación y para Mi vitrina vacía.
// `terminar` borra todo lo del recorrido (cuentas, torneos, desafíos y premios de junio de 2025).
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { writeFileSync, existsSync, rmSync } from "node:fs";
import { aplicarArchivo, sqlOk, urlLocal } from "../comunidad/local.mjs";

const ARCHIVO = ".recorrido-torneos.local.json";
const URL_API = urlLocal(process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.API_URL);
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.ANON_KEY;
const SRV = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SERVICE_ROLE_KEY;
if (!ANON || !SRV) { console.error("Faltan las claves locales (¿--env-file=.env.comunidad-local?)"); process.exit(2); }
const opc = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const srv = createClient(URL_API, SRV, opc);
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const MARCA = "[RECORRIDO-TORNEO]";
const MES = "2025-06-01";

async function cuenta(et, nombre, avatar, conClave) {
  const email = `torneo-${et}@recorrido.test`;
  const password = conClave ? `Yp-${randomBytes(9).toString("base64url")}` : `x-${randomBytes(18).toString("base64url")}`;
  const { data, error } = await srv.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  sqlOk(`update public.profiles set onboarding_completed = true, display_name = ${lit(nombre)}, avatar_seed = ${lit(avatar)} where id = ${lit(data.user.id)}`);
  const c = { email, uid: data.user.id, nombre };
  if (conClave) c.password = password;
  return c;
}

const OPC = JSON.stringify(["a", "b", "c", "d"].map((id) => ({ id, texto: id.toUpperCase() })));
function desafio(fecha) {
  return Number(sqlOk(`set session_replication_role = replica;
with d as (insert into trivia_desafios (estado, fecha, plazo_ms, revisada_en, programada_en)
           values ('programada', ${lit(fecha)}, 20000, now(), now()) returning id),
     q as (insert into trivia_preguntas (texto, opciones, correcta_id, lista)
           select ${lit(MARCA + " ")} || ${lit(fecha)} || ' #' || g, ${lit(OPC)}::jsonb, 'a', true from generate_series(1, 5) g returning id),
     n as (select id, row_number() over () as orden from q)
insert into trivia_desafio_preguntas (desafio_id, orden, pregunta_id) select d.id, n.orden, n.id from d, n;
select id from trivia_desafios where fecha = ${lit(fecha)};
set session_replication_role = origin;`).split("\n").filter(Boolean).pop());
}
/** Partida con `ok` aciertos (sólo vale en desafíos propios, cuya correcta es 'a') y `seg` por respuesta. */
function partida(uid, desafioId, fecha, ok, seg) {
  const filas = Array.from({ length: 5 }, (_, i) => {
    const e = `(${lit(`${fecha} 15:00-03`)}::timestamptz + interval '${30 * i} seconds')`;
    return `(${i + 1}, ${e}, ${e} + interval '20 seconds', 'respondida', ${lit(i < ok ? "a" : "b")}, ${e} + interval '${Math.round(seg * 1e6)} microseconds', ${lit(randomUUID())}::uuid)`;
  });
  sqlOk(`with p as (insert into trivia_partidas (desafio_id, user_id) values (${desafioId}, ${lit(uid)}) on conflict do nothing returning id)
insert into trivia_respuestas (partida_id, orden, pregunta_id, opciones_orden, entregada_en, vence_en, estado, opcion_id, recibida_en, id_intento)
select p.id, x.orden, dp.pregunta_id, array['a','b','c','d'], x.e, x.v, x.estado, x.op, x.rec, x.intento
  from p, (values ${filas.join(",")}) as x(orden, e, v, estado, op, rec, intento)
  join trivia_desafio_preguntas dp on dp.desafio_id = ${desafioId} and dp.orden = x.orden;`);
}
function torneo(nombre, duracion, inicio, organizador, participantes) {
  const fin = sqlOk(`select (${lit(inicio)}::date + ${duracion === "semana" ? 6 : 14})::text`);
  const id = sqlOk(`insert into torneos (nombre, duracion, inicio, fin, creado_el, organizador, token)
    values (${lit(nombre)}, ${lit(duracion)}, ${lit(inicio)}, ${lit(fin)}, ${lit(inicio)}::date - 1, ${lit(organizador)}, torneo_token()) returning id`);
  participantes.forEach((u, i) => sqlOk(`insert into torneo_participantes (torneo_id, user_id, unido_en) values (${lit(id)}, ${lit(u)}, now() - interval '${100 - i} minutes')`));
  return id;
}

async function terminar() {
  sqlOk(`set session_replication_role = replica;
delete from torneo_campeones where torneo_id in (select t.id from torneos t where exists (select 1 from torneo_participantes p join auth.users u on u.id = p.user_id where p.torneo_id = t.id and u.email like 'torneo-%@recorrido.test') or t.organizador in (select id from auth.users where email like 'torneo-%@recorrido.test'));
create temp table t_rec as select t.id from torneos t where t.organizador in (select id from auth.users where email like 'torneo-%@recorrido.test')
  or exists (select 1 from torneo_participantes p join auth.users u on u.id = p.user_id where p.torneo_id = t.id and u.email like 'torneo-%@recorrido.test');
delete from torneo_campeones where torneo_id in (select id from t_rec);
delete from torneo_clasificacion_final where torneo_id in (select id from t_rec);
delete from torneo_bloqueados where torneo_id in (select id from t_rec);
delete from torneo_participantes where torneo_id in (select id from t_rec);
delete from torneos where id in (select id from t_rec);
delete from trivia_premios where mes = ${lit(MES)};
delete from trivia_ranking_final where mes = ${lit(MES)};
delete from trivia_meses where mes = ${lit(MES)};
create temp table des_rec as select distinct dp.desafio_id as id from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id where q.texto like ${lit(MARCA + "%")};
delete from trivia_partida_totales where desafio_id in (select id from des_rec);
delete from trivia_desafios_totalizados where desafio_id in (select id from des_rec);
delete from trivia_mensual where mes = ${lit(MES)};
delete from trivia_respuestas where partida_id in (select id from trivia_partidas where desafio_id in (select id from des_rec));
delete from trivia_partidas where desafio_id in (select id from des_rec);
delete from trivia_desafio_preguntas where desafio_id in (select id from des_rec);
delete from trivia_desafios where id in (select id from des_rec);
delete from trivia_preguntas where texto like ${lit(MARCA + "%")};
set session_replication_role = origin;`);
  const { data } = await srv.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) if (/^torneo-.*@recorrido\.test$/.test(u.email ?? "")) await srv.auth.admin.deleteUser(u.id);
  if (existsSync(ARCHIVO)) rmSync(ARCHIVO);
}

async function preparar() {
  aplicarArchivo("supabase/migrations/028_torneos.sql");
  await terminar();
  sqlOk("update juegos_config set activo = true where clave = 'yump_play'");
  const hoy = sqlOk("select trivia_hoy_ar()::text");
  const mas = (n) => sqlOk(`select (${lit(hoy)}::date + ${n})::text`);

  const alex = await cuenta("organizadora", "Alex M.", "dontito", true);
  const martina = await cuenta("participante", "Martina R.", "fini", true);
  const juli = await cuenta("nueva", "Juli", "cat", true);
  const extras = [];
  for (const [et, n, a] of [["lucho", "Lucho", "rico"], ["cami", "Cami Cinéfila", "claqueta"], ["fede", "Fede", "astronauta"], ["sol", "Sol", "lola"], ["nico", "Nico", "bot"]]) extras.push(await cuenta(et, n, a, false));
  const [lucho, cami, fede, sol, nico] = extras;

  // Programado, creado por la función real (fechas y token de la base).
  const cli = createClient(URL_API, ANON, opc);
  const s = await cli.auth.signInWithPassword({ email: alex.email, password: alex.password }); if (s.error) throw s.error;
  const { data: copa, error } = await cli.rpc("torneo_crear", { p_nombre: "Copa del sillón", p_duracion: "semana", p_inicio: mas(3) });
  if (error) throw error;
  for (const u of [lucho, cami, sol]) sqlOk(`insert into torneo_participantes (torneo_id, user_id) values (${lit(copa.id)}, ${lit(u.uid)})`);
  const token = sqlOk(`select token from torneos where id = ${lit(copa.id)}`);

  // En juego y finalizando, sobre los desafíos locales de los últimos días (de existir).
  const cine = torneo("Semana de cine", "semana", mas(-3), alex.uid, [alex.uid, martina.uid, lucho.uid, cami.uid, fede.uid]);
  const quincena = torneo("Quincena de estrenos", "quincena", mas(-15), martina.uid, [martina.uid, alex.uid, sol.uid, nico.uid, lucho.uid]);
  const locales = sqlOk(`select coalesce(string_agg(id::text || ':' || fecha::text, ','), '') from trivia_desafios where estado = 'programada' and fecha between ${lit(mas(-15))}::date and ${lit(mas(-1))}::date and id not in (select desafio_id from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id where q.texto like ${lit(MARCA + "%")})`)
    .split(",").filter(Boolean).map((x) => { const [id, f] = x.split(":"); return { id: Number(id), fecha: f }; });
  const tiempos = new Map([[martina.uid, 3.1], [lucho.uid, 3.4], [cami.uid, 4.2], [fede.uid, 5.0], [sol.uid, 2.8], [nico.uid, 6.0]]);
  for (const d of locales) {
    sqlOk(`delete from trivia_desafios_totalizados where desafio_id = ${d.id}`);
    for (const [uid, seg] of tiempos) partida(uid, d.id, d.fecha, 0, seg);
  }

  // Junio de 2025 (cerrado): Alex gana el mes y dos torneos (uno con empate exacto con Martina).
  const j = [desafio("2025-06-02"), desafio("2025-06-03"), desafio("2025-06-09"), desafio("2025-06-10")];
  const fechas = ["2025-06-02", "2025-06-03", "2025-06-09", "2025-06-10"];
  j.forEach((d, i) => {
    partida(alex.uid, d, fechas[i], 5, 3);
    partida(martina.uid, d, fechas[i], i < 2 ? 5 : 3, 3);
    partida(lucho.uid, d, fechas[i], 3, 5);
    partida(cami.uid, d, fechas[i], 2, 4);
  });
  torneo("Semana de terror", "semana", "2025-06-02", alex.uid, [alex.uid, martina.uid, lucho.uid]);   // empate Alex–Martina
  torneo("Maratón de clásicos", "semana", "2025-06-09", martina.uid, [martina.uid, alex.uid, cami.uid]);   // gana Alex
  torneo("Prueba sin rivales", "semana", "2025-06-09", lucho.uid, [lucho.uid, juli.uid]);   // Juli no juega: sin medalla

  writeFileSync(ARCHIVO, JSON.stringify({ cuentas: [alex, martina, juli].map(({ email, password, nombre }) => ({ email, password, nombre })), invitacion: `/torneo/${token}` }, null, 2));
  console.log(`Listo. Cuentas y enlace de invitación en ${ARCHIVO} (ignorado por Git).`);
  console.log(`Torneos: Copa del sillón (programado), Semana de cine (en juego), Quincena de estrenos (finalizando: ${locales.length} desafíos locales con partidas) y tres de junio de 2025.`);
}

const orden = process.argv[2];
if (orden === "preparar") await preparar();
else if (orden === "terminar") { await terminar(); console.log("Recorrido de torneos borrado."); }
else { console.error("Uso: preparar | terminar"); process.exit(2); }
