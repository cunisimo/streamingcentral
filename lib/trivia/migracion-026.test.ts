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
  assert.equal((codigo.match(/security definer set search_path = public, pg_temp/g) ?? []).length, 23, "23 funciones definer (ayudas, triggers, partida, trivia_hoy y panel)");
  for (const fn of ["trivia_empezar(bigint)", "trivia_entregar(uuid, int)", "trivia_responder(uuid, int, text, uuid)", "trivia_estado(uuid)", "trivia_resultado(uuid)"]) {
    assert.ok(sql.includes(`revoke all on function ${fn} from public, anon;`), fn);
    assert.ok(sql.includes(`grant execute on function ${fn} to authenticated;`), fn);
  }
  const aAnon = [...sql.matchAll(/grant execute on function ([^ ]+) to anon/g)].map((m) => m[1]);
  assert.deepEqual(aAnon, ["trivia_hoy()"], "anon sólo puede preguntar si hay desafío");
  assert.doesNotMatch(cuerpo("trivia_hoy"), /trivia_preguntas|texto|opciones/, "y sin ver preguntas");
});

test("P-04: el desafío cierra a las 00:30 de Argentina; desde ahí no se entrega y el vencimiento no lo supera", () => {
  assert.match(sql, /\(\(p_fecha \+ 1\)::timestamp \+ interval '30 minutes'\) at time zone 'America\/Argentina\/Buenos_Aires'/);
  const e = cuerpo("trivia_entregar");
  assert.match(e, /if clock_timestamp\(\) >= cierre then raise exception 'trivia_desafio_cerrado'/);
  assert.match(e, /least\(ahora \+ make_interval\(secs => d\.plazo_ms \/ 1000\.0\), cierre\)/);
  assert.ok(e.indexOf("trivia_desafio_cerrado") > e.indexOf("'reentrega', true"), "re-pedir una ya entregada sigue devolviendo la misma");
});

test("P-01: sin respuesta válida, entregada o no, suma el plazo COMPLETO del desafío", () => {
  const r = cuerpo("trivia_resultado");
  assert.match(r, /left join trivia_respuestas r on r\.partida_id = p\.id and r\.orden = dp\.orden/);
  assert.equal((r.match(/else d\.plazo_ms::bigint \* 1000 end/g) ?? []).length, 2, "en el total y en cada pregunta");
  assert.match(r, /'jugada', false/, "sin entregas no hay resultado: el intento no se consumió");
});

test("E-03/E-04: cada función del panel exige admin con MFA; publicada = programada y su día empezó", () => {
  for (const fn of ["trivia_admin_tandas", "trivia_admin_crear_tanda", "trivia_admin_armar", "trivia_admin_marcar_revisada", "trivia_admin_programar", "trivia_admin_desprogramar", "trivia_admin_borrar_tanda"]) {
    assert.match(cuerpo(fn), /perform trivia_admin_exigir\(\);/, fn);
  }
  assert.match(sql, /select d\.estado = 'programada' and d\.fecha <= trivia_hoy_ar\(\)/);
  assert.match(cuerpo("trivia_admin_programar"), /trivia_tanda_sin_revisar/);
  for (const t of ["trivia_preguntas_guardia", "trivia_tanda_editada", "trivia_desafios_guardia"]) assert.match(sql, new RegExp(`create trigger ${t} `), t);
});

test("el total se redondea UNA vez hacia arriba, en aritmética entera", () => {
  assert.match(cuerpo("trivia_resultado"), /'total_decimas', \(total \+ 99999\) \/ 100000/);
});

test("la bajada borra todo lo que crea la subida", () => {
  for (const m of sql.matchAll(/create (?:or replace function|table if not exists) (trivia_[a-z_]+)/g)) {
    assert.match(bajada, new RegExp(`drop (?:function|table) if exists ${m[1]}\\b`), m[1]);
  }
});
