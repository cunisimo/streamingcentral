// «Yump Play»: lo que la migración 026 no puede perder (P-07 y P-02, 22/11/2026).
// Lectura estática del SQL; el comportamiento lo prueba scripts/trivia/pruebas-local.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../../supabase/migrations/026_trivia_partidas.sql", import.meta.url), "utf8");
const bajada = readFileSync(new URL("../../supabase/migrations/026_trivia_partidas_down.sql", import.meta.url), "utf8");
const cuerpo = (fn: string) => {
  const i = sql.indexOf(`create or replace function ${fn}(`);
  assert.ok(i >= 0, `falta ${fn}`);
  return sql.slice(i, sql.indexOf("end $$;", i));
};

test("el tiempo de la respuesta es la PRIMERA sentencia, y ningún tiempo del cliente entra", () => {
  const r = cuerpo("trivia_responder");
  assert.match(r, /declare\s+t0 timestamptz := clock_timestamp\(\);/, "t0 se toma al declarar, antes de cualquier otra cosa");
  assert.doesNotMatch(sql, /ms_cliente|p_ms|tiempo_cliente/i);
  assert.match(r, /recibida_en = t0/);
});

test("la primera respuesta se fija con UNA sentencia condicionada", () => {
  const r = cuerpo("trivia_responder");
  assert.match(r, /update trivia_respuestas[\s\S]*?where[\s\S]*?estado = 'entregada' and t0 <= vence_en[\s\S]*?returning \* into r;/);
  assert.match(sql, /create trigger trivia_respuestas_inmutable before update on trivia_respuestas/);
});

test("el cierre de vencidas espera un margen mayor que el statement_timeout de authenticated (8 s)", () => {
  const m = sql.match(/trivia_margen_cierre\(\) returns interval\s+language sql immutable as \$\$ select interval '(\d+) seconds' \$\$/);
  assert.ok(m && Number(m[1]) > 8);
  assert.match(cuerpo("trivia_cerrar_vencidas"), /vence_en \+ trivia_margen_cierre\(\) < clock_timestamp\(\)/);
});

test("re-entregar devuelve la fila guardada; no hay entregas futuras", () => {
  const e = cuerpo("trivia_entregar");
  assert.ok(e.indexOf("if found then return trivia_pregunta_publica(r)") < e.indexOf("insert into trivia_respuestas"), "lo entregado se devuelve antes de cualquier inserción");
  assert.match(e, /trivia_pregunta_futura/);
  assert.match(e, /trivia_pregunta_en_curso/);
  assert.doesNotMatch(cuerpo("trivia_pregunta_publica"), /correcta|explicacion/);
});

test("tablas cerradas y funciones con search_path fijo; sólo authenticated ejecuta las públicas", () => {
  assert.match(sql, /revoke all on trivia_preguntas, trivia_desafios, trivia_desafio_preguntas, trivia_partidas, trivia_respuestas from anon, authenticated;/);
  const codigo = sql.split("\n").filter((l) => !l.trimStart().startsWith("--")).join("\n");
  for (const m of codigo.matchAll(/security definer(?! set search_path)/g)) assert.fail(`security definer sin search_path en ${m.index}`);
  assert.equal((codigo.match(/security definer set search_path = public, pg_temp/g) ?? []).length, 38, "38 funciones definer (ayudas, triggers, partida, invitado, archivo, interruptor, prueba restringida y panel)");
  for (const fn of ["trivia_empezar(bigint)", "trivia_entregar(uuid, int)", "trivia_responder(uuid, int, text, uuid)", "trivia_estado(uuid)", "trivia_resultado(uuid)"]) {
    assert.ok(sql.includes(`revoke all on function ${fn} from public, anon;`), fn);
    assert.ok(sql.includes(`grant execute on function ${fn} to authenticated;`), fn);
  }
  const aAnon = [...sql.matchAll(/grant execute on function (.+?) to anon/g)].map((m) => m[1]);
  assert.deepEqual(aAnon.sort(), ["juegos_estado()", "trivia_archivo_lista()", "trivia_archivo_tanda(bigint)", "trivia_hoy()",
    "trivia_invitado_entregar(text, int)", "trivia_invitado_responder(text, text)", "trivia_invitado_resultado(text)"].sort(),
    "anon: estado del área, archivo, desafío de hoy e invitado; nada de la partida competitiva ni del panel");
  assert.doesNotMatch(cuerpo("trivia_hoy"), /trivia_preguntas|texto|opciones/, "y sin ver preguntas");
});

test("P-04: el desafío cierra a las 00:30 de Argentina; desde ahí no se entrega y el vencimiento no lo supera", () => {
  assert.match(sql, /\(\(p_fecha \+ 1\)::timestamp \+ interval '30 minutes'\) at time zone 'America\/Argentina\/Buenos_Aires'/);
  const e = cuerpo("trivia_entregar");
  assert.match(e, /if clock_timestamp\(\) >= cierre then raise exception 'trivia_desafio_cerrado'/);
  assert.match(e, /least\(ahora \+ make_interval\(secs => d\.plazo_ms \/ 1000\.0\), cierre\)/);
  assert.ok(e.indexOf("trivia_desafio_cerrado") > e.indexOf("'reentrega', true"), "re-pedir una ya entregada sigue devolviendo la misma");
});

test("P-01 y P-05: sin respuesta válida, entregada o no, suma el plazo COMPLETO; la anulada no suma nada", () => {
  const c = sql.slice(sql.indexOf("create or replace function trivia_calcular_resultado("), sql.indexOf("-- Resultado de la cuenta."));
  assert.match(c, /when op is not null then us_resp else d\.plazo_ms::bigint \* 1000 end/);
  assert.match(c, /r \? dp\.orden::text as entregada/, "las nunca entregadas salen de la tanda, no de las filas");
  assert.match(c, /sum\(us\) filter \(where not anulada\)/);
  assert.match(c, /count\(\*\) filter \(where est = 'correcta'\)/);
  assert.match(cuerpo("trivia_resultado"), /'jugada', false/, "sin entregas no hay resultado: el intento no se consumió");
  assert.match(cuerpo("trivia_resultado"), /return trivia_calcular_resultado\(d, r\)/);
  assert.match(cuerpo("trivia_invitado_resultado"), /return trivia_calcular_resultado\(d, r\)/, "el invitado usa el MISMO cálculo");
});

test("E-07: el interruptor bloquea intentos nuevos (empezar y la primera entrega, también del invitado) y el archivo", () => {
  assert.match(cuerpo("trivia_empezar"), /if not juegos_area_activa\(\) then raise exception 'trivia_area_apagada'/);
  assert.match(cuerpo("trivia_entregar"), /if ult is null and not juegos_area_activa\(\)/, "sólo la PRIMERA entrega: lo empezado sigue");
  assert.match(cuerpo("trivia_invitado_entregar"), /if not juegos_area_activa\(\)/);
  assert.match(cuerpo("trivia_archivo_lista"), /trivia_area_apagada/);
  assert.doesNotMatch(cuerpo("trivia_responder"), /juegos_area_activa/, "las respuestas a lo ya entregado se resuelven siempre");
  assert.match(sql, /insert into juegos_config \(clave\) values \('yump_play'\) on conflict \(clave\) do nothing/);
  assert.match(sql, /activo boolean not null default false/, "nace apagada");
});

test("P-10: el invitado no escribe; el token lleva la hora del servidor y se valida con HMAC", () => {
  const e = cuerpo("trivia_invitado_entregar"), r = cuerpo("trivia_invitado_responder");
  for (const c of [e, r, cuerpo("trivia_invitado_resultado")]) assert.doesNotMatch(c, /insert into|update trivia_|delete from/i, "sin escrituras");
  assert.match(r, /declare\s+t0 timestamptz := clock_timestamp\(\);/);
  assert.match(sql, /extensions\.hmac\(datos, \(select valor from juegos_secretos where nombre = 'invitado'\), 'sha256'\)/);
  assert.match(sql, /revoke all on juegos_config, juegos_secretos, juegos_acceso_prueba from anon, authenticated;/);
  // Prueba restringida: la lista no se lee ni se escribe desde afuera, y sus compuertas no
  // se exponen; el Home (`juegos_estado`) sigue al interruptor PÚBLICO.
  for (const fn of ["juegos_area_publica()", "juegos_lectura_permitida()"]) assert.ok(sql.includes(`revoke all on function ${fn} from public, anon, authenticated;`), fn);
  assert.match(sql, /function juegos_estado\(\) returns jsonb\s+language sql stable security definer set search_path = public, pg_temp as \$\$ select jsonb_build_object\('yump_play', juegos_area_publica\(\)\)/);
});

test("E-02 y D-06: reuso a los 180 días y plazo fijo en el mes, validados al programar", () => {
  const p = cuerpo("trivia_admin_programar");
  assert.match(p, /abs\(o\.fecha - p_fecha\) < 180\) then\s+raise exception 'trivia_reuso_antes_de_180'/);
  assert.match(p, /date_trunc\('month', o\.fecha\) = date_trunc\('month', p_fecha\) and o\.plazo_ms <> d\.plazo_ms/);
  assert.match(sql, /plazo_ms integer not null default 20000/, "20 s (D-06)");
});

test("E-03/E-04: cada función del panel exige admin con MFA; publicada = programada y su día empezó", () => {
  for (const fn of ["trivia_admin_tandas", "trivia_admin_crear_tanda", "trivia_admin_armar", "trivia_admin_marcar_revisada", "trivia_admin_programar", "trivia_admin_desprogramar", "trivia_admin_borrar_tanda", "trivia_admin_anular", "juegos_admin_area"]) {
    assert.match(cuerpo(fn), /perform trivia_admin_exigir\(\);/, fn);
  }
  assert.match(sql, /select d\.estado = 'programada' and d\.fecha <= trivia_hoy_ar\(\)/);
  assert.match(cuerpo("trivia_admin_programar"), /trivia_tanda_sin_revisar/);
  for (const t of ["trivia_preguntas_guardia", "trivia_tanda_editada", "trivia_desafios_guardia"]) assert.match(sql, new RegExp(`create trigger ${t} `), t);
});

test("el total se redondea UNA vez hacia arriba, en aritmética entera", () => {
  assert.match(sql, /'total_decimas', div\(coalesce\(sum\(us\) filter \(where not anulada\), 0\) \+ 99999, 100000\)::bigint/);
});

test("la bajada borra todo lo que crea la subida", () => {
  for (const m of sql.matchAll(/create (?:or replace function|table if not exists) ((?:trivia|juegos)_[a-z0-9_]+)/g)) {
    assert.match(bajada, new RegExp(`drop (?:function|table) if exists ${m[1]}\\b`), m[1]);
  }
});
