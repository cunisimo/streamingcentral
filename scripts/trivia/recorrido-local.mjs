#!/usr/bin/env node
// Recorrido LOCAL de «Yump Play» para la prueba manual del dueño (etapas 1 y 2),
// con datos FICTICIOS. SÓLO LOCAL: exige la URL de `supabase start` y nunca lee
// `.env.local`.
//
//   node --env-file=.env.comunidad-local scripts/trivia/recorrido-local.mjs preparar
//   node --env-file=.env.comunidad-local scripts/trivia/recorrido-local.mjs codigo
//   node --env-file=.env.comunidad-local scripts/trivia/recorrido-local.mjs estado
//   node --env-file=.env.comunidad-local scripts/trivia/recorrido-local.mjs terminar
//
// `preparar` (rehace la trivia de la base LOCAL desde cero):
//   - enciende el área (E-07) y concede, sólo mientras dure el recorrido, el
//     SELECT de `profiles` que `supabase start` no trae y el panel necesita;
//   - crea una cuenta ADMIN con dos factores TOTP y dos JUGADORES (A y B), con
//     el onboarding completo, y guarda correos y contraseñas en
//     `.recorrido-trivia.local.json` (ignorado por Git);
//   - carga preguntas ficticias SIN FUENTE (E-01), algunas con fichas vinculadas;
//   - publica la tanda de HOY (para poder jugar ya: programar sólo admite días
//     futuros) y una tanda de hace 3 días (para el archivo, E-05);
//   - deja preguntas listas libres para que el dueño arme, revise y programe la
//     tanda de mañana desde el panel;
//   - ETAPA 2 (027): participantes ficticios con nombre comunitario y avatar, y
//     partidas en dos meses CERRADOS (en uno gana el jugador A, con la
//     presentación del premio pendiente; en el otro hay empate exacto en el
//     primer puesto y una cuenta eliminada) y en el mes EN CURSO (con una
//     pregunta anulada y el jugador B fuera del top 10). El jugador A no jugó
//     este mes: al jugar la tanda de hoy ve aparecer su puesto.
// `codigo`: el código TOTP vigente del admin, para entrar a /admin.
// `terminar`: revoca el permiso temporal, apaga el área y borra las cuentas y
//   la trivia LOCAL del recorrido (vuelve a aplicar 026 y 027 desde cero).
import { createClient } from "@supabase/supabase-js";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { aplicarArchivo, sqlOk, urlLocal } from "../comunidad/local.mjs";

const ARCHIVO = ".recorrido-trivia.local.json";
const URL_API = urlLocal(process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.API_URL);
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.ANON_KEY;
const SRV = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SERVICE_ROLE_KEY;
if (!ANON || !SRV) { console.error("Faltan las claves locales (¿--env-file=.env.comunidad-local?)"); process.exit(2); }
const opc = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const srv = createClient(URL_API, SRV, opc);
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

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

async function cuenta(et, { admin = false } = {}) {
  const email = `trivia-${et}@recorrido.test`;
  const password = `Yp-${randomBytes(9).toString("base64url")}`;
  const { data: lista } = await srv.auth.admin.listUsers({ perPage: 1000 });
  for (const u of lista?.users ?? []) if (u.email === email) await srv.auth.admin.deleteUser(u.id);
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

// Preguntas ficticias, SIN fuente (E-01). Las fichas usan ids reales de TMDB para
// que el enlace abra la ficha si la app local tiene TMDB_READ_TOKEN.
const P = (texto, ops, explicacion, titulos = []) => ({ texto, ops, explicacion, titulos });
const HOY = [
  P("¿Quién dirigió «Relatos salvajes» (2014)?", ["Damián Szifron", "Juan José Campanella", "Lucrecia Martel", "Pablo Trapero"], "La película de seis historias fue escrita y dirigida por Damián Szifron.", [{ tipo: "movie", tmdbId: 265195, nombre: "Relatos salvajes", anio: 2014 }]),
  P("¿En qué serie aparece el personaje de Walter White?", ["Breaking Bad", "Ozark", "Narcos", "Better Call Saul"], "Walter White es el protagonista de «Breaking Bad».", [{ tipo: "tv", tmdbId: 1396, nombre: "Breaking Bad", anio: 2008 }]),
  P("¿Qué película ganó el Oscar a Mejor Película en 2020?", ["Parásitos", "1917", "Joker", "Había una vez en Hollywood"], "«Parásitos» fue la primera película en un idioma no inglés en ganarlo.", [{ tipo: "movie", tmdbId: 496243, nombre: "Parásitos", anio: 2019 }]),
  P("¿Cuántas películas tiene la saga original de «El Padrino»?", ["Tres", "Dos", "Cuatro", "Cinco"], "La trilogía de Coppola: 1972, 1974 y 1990.", [{ tipo: "movie", tmdbId: 238, nombre: "El Padrino", anio: 1972 }]),
  P("¿Cómo se llama el robot de «Interestelar» que tiene humor ajustable?", ["TARS", "HAL", "CASE", "KIPP"], "TARS tiene un ajuste de humor y otro de honestidad.", [{ tipo: "movie", tmdbId: 157336, nombre: "Interestelar", anio: 2014 }]),
];
const ARCH = [
  P("¿En qué ciudad transcurre «Casablanca»?", ["Casablanca", "Tánger", "Lisboa", "Argel"], "La acción ocurre en el café de Rick, en Casablanca."),
  P("¿Qué actor interpreta a Forrest Gump?", ["Tom Hanks", "Kevin Costner", "Bill Murray", "Robin Williams"], "Tom Hanks ganó el Oscar por ese papel."),
  P("¿Cómo se llama la nave de «Alien» (1979)?", ["Nostromo", "Sulaco", "Prometheus", "Discovery"], "La Nostromo es un remolcador espacial comercial."),
  P("¿Qué serie transcurre en Hawkins, Indiana?", ["Stranger Things", "Dark", "Twin Peaks", "Riverdale"], "Hawkins es el pueblo ficticio de «Stranger Things»."),
  P("¿Quién compuso la música de «Tiburón»?", ["John Williams", "Hans Zimmer", "Ennio Morricone", "Danny Elfman"], "El tema de dos notas es de John Williams."),
];
const LIBRES = [
  P("¿En qué año se estrenó «Nueve reinas»?", ["2000", "1998", "2003", "2005"], "«Nueve reinas», de Fabián Bielinsky, se estrenó en 2000."),
  P("¿Qué película de Pixar transcurre dentro de la mente de una chica?", ["Intensa-Mente", "Coco", "Soul", "Up"], "«Intensa-Mente» (2015) transcurre en la mente de Riley."),
  P("¿Qué serie argentina sigue a un grupo de presos en «San Onofre»?", ["El marginal", "Okupas", "Los simuladores", "Tumberos"], "«El marginal» transcurre en el penal ficticio de San Onofre."),
  P("¿Qué director hizo «El origen» (Inception)?", ["Christopher Nolan", "Denis Villeneuve", "Ridley Scott", "David Fincher"], "«El origen» es de Christopher Nolan (2010)."),
  P("¿Cuál es el nombre del dragón de Daenerys que muere más allá del Muro?", ["Viserion", "Drogon", "Rhaegal", "Balerion"], "Viserion muere y el Rey de la Noche lo revive."),
  P("¿En qué película aparece la frase «Que la Fuerza te acompañe»?", ["La guerra de las galaxias", "Star Trek", "Dune", "Avatar"], "Es la frase emblemática de «La guerra de las galaxias»."),
];

function insertar(preguntas, marca) {
  return preguntas.map((p, i) => {
    const ids = p.ops.map((_, k) => `${marca}${i + 1}${"abcd"[k]}${randomBytes(3).toString("hex")}`);
    const opciones = ids.map((id, k) => ({ id, texto: p.ops[k] }));
    return sqlOk(`insert into trivia_preguntas (texto, opciones, correcta_id, explicacion, titulos, lista)
      values (${lit(p.texto)}, ${lit(JSON.stringify(opciones))}::jsonb, ${lit(ids[0])}, ${lit(p.explicacion)}, ${lit(JSON.stringify(p.titulos))}::jsonb, true) returning id`);
  });
}
function publicar(ids, fechaSql) {
  const d = sqlOk("insert into trivia_desafios default values returning id");
  sqlOk(`insert into trivia_desafio_preguntas (desafio_id, orden, pregunta_id) select ${d}, i, x::uuid from unnest(array[${ids.map(lit).join(",")}]) with ordinality t(x, i)`);
  sqlOk(`update trivia_desafios set estado = 'programada', revisada_en = now(), programada_en = now(), fecha = ${fechaSql} where id = ${d}`);
  return d;
}

function rehacerTrivia() {
  aplicarArchivo("supabase/migrations/027_trivia_ranking_down.sql");
  aplicarArchivo("supabase/migrations/026_trivia_partidas_down.sql");
  aplicarArchivo("supabase/migrations/026_trivia_partidas.sql");
  aplicarArchivo("supabase/migrations/027_trivia_ranking.sql");
}

// ---------------- Etapa 2: participantes y resultados ficticios ----------------
const FICTICIOS = [
  ["Martina R.", "lola"], ["Lucho", "pocho"], ["Cami Cinéfila", "claqueta"], ["Fede", "rocket"], ["Sol", "moon"],
  ["Nico", "astronauta"], ["Vale", "crown"], ["Tomi", "monster"], ["Juli", "cat"], ["Agus", "coco"],
  ["Pili", "fini"], ["Rocío", "popcorn"], [null, "juanpalomo"],   // sin nombre comunitario (D-03)
];
// Generador determinístico, para que el recorrido sea siempre igual.
function azar(semilla) { let x = semilla >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 2 ** 32; }; }
function nombrar(uid, nombre, avatar) {
  if (nombre) sqlOk(`insert into comunidad.participantes (user_id, nombre_comunitario) values (${lit(uid)}, ${lit(nombre)}) on conflict (user_id) do update set nombre_comunitario = excluded.nombre_comunitario`);
  sqlOk(`update public.profiles set avatar_seed = ${lit(avatar)} where id = ${lit(uid)}`);
}
/** 5 respuestas: "ok", "mal", "agotada" o "-" (nunca entregada), con microsegundos. */
function jugar(desafio, uid, fecha, spec, hora = "15:00") {
  const filas = spec.map(([op, us], i) => `(${i + 1}, ${lit(op)}, ${Math.round(us)})`).join(",");
  sqlOk(`set session_replication_role = replica;
with p as (insert into trivia_partidas (desafio_id, user_id, creada_en) values (${desafio}, ${lit(uid)}, (${lit(fecha + " " + hora)}::timestamp at time zone 'America/Argentina/Buenos_Aires')) returning id, creada_en)
insert into trivia_respuestas (partida_id, orden, pregunta_id, opciones_orden, entregada_en, vence_en, estado, opcion_id, recibida_en, id_intento)
select p.id, x.orden, dp.pregunta_id, array(select o->>'id' from jsonb_array_elements(q.opciones) o),
       p.creada_en + (x.orden - 1) * interval '30 seconds', p.creada_en + (x.orden - 1) * interval '30 seconds' + d.plazo_ms * interval '1 millisecond',
       case when x.op in ('ok', 'mal') then 'respondida' else 'agotada' end,
       case x.op when 'ok' then q.correcta_id when 'mal' then (select o->>'id' from jsonb_array_elements(q.opciones) o where o->>'id' <> q.correcta_id limit 1) end,
       case when x.op in ('ok', 'mal') then p.creada_en + (x.orden - 1) * interval '30 seconds' + x.us * interval '1 microsecond' end,
       case when x.op in ('ok', 'mal') then gen_random_uuid() end
  from p cross join (values ${filas}) as x(orden, op, us)
  join trivia_desafios d on d.id = ${desafio}
  join trivia_desafio_preguntas dp on dp.desafio_id = d.id and dp.orden = x.orden
  join trivia_preguntas q on q.id = dp.pregunta_id
 where x.op <> '-';
set session_replication_role = origin;`);
}
/** Una partida con `aciertos` correctas (las primeras) y tiempos alrededor de `seg`. */
function spec(aciertos, seg, r, { agotadas = 0 } = {}) {
  return Array.from({ length: 5 }, (_, i) => {
    const us = Math.min(19.5, Math.max(0.6, seg + (r() - 0.5) * 3)) * 1e6;
    if (i < aciertos) return ["ok", us];
    if (i >= 5 - agotadas) return ["agotada", 0];
    return ["mal", us];
  });
}
function desafioHistorico(fechaSql) {
  // Las mismas 5 preguntas ficticias del archivo, repetidas: sólo sirven para dar forma a las partidas.
  return publicar(insertar(ARCH, "r"), fechaSql);
}

async function prepararEtapa2(a, b, archivo) {
  const ficticios = [];
  for (let i = 0; i < FICTICIOS.length; i++) {
    const c = await cuenta(`fic-${String(i + 1).padStart(2, "0")}`);
    nombrar(c.uid, FICTICIOS[i][0], FICTICIOS[i][1]);
    ficticios.push({ email: c.email, uid: c.uid, nombre: FICTICIOS[i][0] });
  }
  nombrar(a.uid, "Jugador A (recorrido)", "dontito");
  nombrar(b.uid, "Jugador B (recorrido)", "tv");
  const eliminada = await cuenta("fic-baja");
  nombrar(eliminada.uid, "Se va a dar de baja", "bot");

  const hoy = sqlOk("select trivia_hoy_ar()");
  const mesActual = sqlOk("select date_trunc('month', trivia_hoy_ar())::date");
  const m1 = sqlOk("select (date_trunc('month', trivia_hoy_ar()) - interval '1 month')::date");
  const m2 = sqlOk("select (date_trunc('month', trivia_hoy_ar()) - interval '2 month')::date");
  const r = azar(2026);

  // Mes -2: gana el jugador A (presentación pendiente). Cuatro desafíos.
  for (const dia of [3, 9, 15, 22]) {
    const fecha = sqlOk(`select (${lit(m2)}::date + ${dia - 1})::text`);
    const d = desafioHistorico(lit(fecha));
    jugar(d, a.uid, fecha, spec(5, 4, r));
    ficticios.slice(0, 8).forEach((x, i) => jugar(d, x.uid, fecha, spec(Math.max(1, 4 - (i % 3)), 6 + i, r), `1${i}:00`));
    jugar(d, b.uid, fecha, spec(3, 8, r), "21:00");
  }
  // Mes -1: empate EXACTO arriba entre Martina y Lucho (mismas partidas) y una cuenta que después se elimina.
  for (const dia of [4, 11, 18, 25]) {
    const fecha = sqlOk(`select (${lit(m1)}::date + ${dia - 1})::text`);
    const d = desafioHistorico(lit(fecha));
    const empate = spec(5, 3.5, azar(dia));
    jugar(d, ficticios[0].uid, fecha, empate, "12:00");
    jugar(d, ficticios[1].uid, fecha, empate, "13:00");
    jugar(d, eliminada.uid, fecha, spec(4, 5, r), "14:00");
    ficticios.slice(2, 10).forEach((x, i) => jugar(d, x.uid, fecha, spec(3 + (i % 2), 7 + i, r), `1${5 + (i % 4)}:00`));
    jugar(d, a.uid, fecha, spec(4, 6, r), "20:00");
  }
  // Cierra los dos meses (el mismo cierre perezoso que dispara la app) y recién después da de baja la cuenta.
  sqlOk("select trivia_cerrar_pendientes()");
  await srv.auth.admin.deleteUser(eliminada.uid);

  // Mes en curso: los días anteriores a hoy (sin pisar el archivo) más el propio archivo.
  const dias = sqlOk(`select string_agg(d::text, ',') from generate_series(greatest(${lit(mesActual)}::date, trivia_hoy_ar() - 6), trivia_hoy_ar() - 1, interval '1 day') d
    where d::date <> trivia_hoy_ar() - 3`).split(",").filter(Boolean).map((x) => x.slice(0, 10));
  const desafios = dias.map((fecha) => ({ fecha, id: desafioHistorico(lit(fecha)) }));
  const fechaArchivo = sqlOk(`select fecha::text from trivia_desafios where id = ${archivo}`);
  if (fechaArchivo >= mesActual) desafios.push({ fecha: fechaArchivo, id: archivo });
  for (const { fecha, id } of desafios) {
    ficticios.forEach((x, i) => jugar(id, x.uid, fecha, spec(Math.max(0, 5 - Math.floor(i / 2.5)), 4 + i * 0.8, r), `${10 + (i % 10)}:30`));
    jugar(id, b.uid, fecha, spec(1, 15, r, { agotadas: 2 }), "22:00");
  }
  // Una pregunta anulada en el mes en curso (P-05): no suma acierto ni tiempo a nadie.
  if (desafios.length > 1) {
    sqlOk(`update trivia_desafio_preguntas set anulada_en = now(), anulada_motivo = 'Tenía dos respuestas posibles (dato ficticio del recorrido)' where desafio_id = ${desafios[1].id} and orden = 5`);
  }
  return { ficticios, cerrados: [m2.slice(0, 7), m1.slice(0, 7)], diasActual: desafios.length, hoy };
}

async function preparar() {
  rehacerTrivia();
  sqlOk("update juegos_config set activo = true where clave = 'yump_play'");
  const tenia = sqlOk("select has_table_privilege('authenticated', 'public.profiles', 'select')") === "t";
  if (!tenia) sqlOk("grant select on public.profiles to authenticated");
  const admin = await cuenta("admin", { admin: true });
  const a = await cuenta("jugador-a"), b = await cuenta("jugador-b");
  const hoy = publicar(insertar(HOY, "h"), "trivia_hoy_ar()");
  const arch = publicar(insertar(ARCH, "x"), "trivia_hoy_ar() - 3");
  insertar(LIBRES, "l");
  const etapa2 = await prepararEtapa2(a, b, arch);
  writeFileSync(ARCHIVO, JSON.stringify({ creado: new Date().toISOString(), permisoProfilesConcedido: !tenia, admin, jugadorA: a, jugadorB: b, ficticios: etapa2.ficticios, tandas: { hoy, archivo: arch } }, null, 2));
  console.log(`Listo. Área encendida · tanda de hoy #${hoy} · archivo #${arch} · ${LIBRES.length} preguntas listas libres.`);
  console.log(`Etapa 2: ${etapa2.ficticios.length} participantes ficticios · meses cerrados ${etapa2.cerrados.join(" y ")} · mes en curso con ${etapa2.diasActual} desafíos jugados.`);
  console.log(`Credenciales locales en ${ARCHIVO} (ignorado por Git). Código del admin: node --env-file=.env.comunidad-local scripts/trivia/recorrido-local.mjs codigo`);
}

async function terminar() {
  const r = leer();
  if (r?.permisoProfilesConcedido) sqlOk("revoke select on public.profiles from authenticated");
  for (const c of [r?.admin, r?.jugadorA, r?.jugadorB, ...(r?.ficticios ?? [])].filter(Boolean)) await srv.auth.admin.deleteUser(c.uid).catch(() => {});
  rehacerTrivia();   // trivia local vacía (también ranking y premios) y el área apagada
  if (r) writeFileSync(ARCHIVO, JSON.stringify({ terminado: new Date().toISOString() }, null, 2));
  console.log("Recorrido terminado: permiso revocado, cuentas borradas, trivia local vacía y área apagada.");
}

const accion = process.argv[2];
if (accion === "preparar") await preparar();
else if (accion === "codigo") { const r = leer(); console.log(r?.admin?.totp ? totp(r.admin.totp[0]) : "No hay recorrido preparado."); }
else if (accion === "estado") {
  const r = leer();
  console.log(r?.admin ? `admin ${r.admin.email} · jugador A ${r.jugadorA.email} · jugador B ${r.jugadorB.email} · área ${sqlOk("select juegos_area_activa()") === "t" ? "encendida" : "apagada"} · tandas ${sqlOk("select count(*) from trivia_desafios")}` : "No hay recorrido preparado.");
}
else if (accion === "terminar") await terminar();
else { console.error("Uso: preparar | codigo | estado | terminar"); process.exit(2); }
