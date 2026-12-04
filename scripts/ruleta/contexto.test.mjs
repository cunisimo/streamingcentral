// Clasificación de contexto previo (classify-context.mjs).
//
// 04/12: las películas de colección con posición sin resolver (es_secuela null)
// se mandaban con un prompt que afirmaba "NO son la primera por fecha de
// estreno". Con esa premisa falsa, para "Guardianes de la noche" (2004, la
// primera de su saga) el clasificador devolvió requiere_contexto=true con un
// motivo que describe a la SECUELA ("Guardianes del día continúa directamente
// la trama de Guardianes de la noche"). Se corrigió la fila y el prompt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PROMPT_CONTEXTO, armarPromptContexto, posicionEnSaga } from "./contexto.mjs";

test("posición: secuela confirmada vs. sin determinar (es_secuela_estado null)", () => {
  assert.equal(posicionEnSaga({ es_secuela: true }), "secuela", "colecciones-ruleta.json no trae es_secuela_estado");
  assert.equal(posicionEnSaga({ es_secuela: true, es_secuela_estado: true }), "secuela");
  assert.equal(posicionEnSaga({ es_secuela: true, es_secuela_estado: null }), "sin determinar");
});

test("el prompt ya no afirma que ninguna es la primera y avisa de las sin determinar", () => {
  assert.doesNotMatch(PROMPT_CONTEXTO, /NO son la primera/);
  assert.match(PROMPT_CONTEXTO, /sin determinar/);
  assert.match(PROMPT_CONTEXTO, /ESTA película/);
  const p = armarPromptContexto([
    { tmdb_id: 3040, title: "Guardianes de la noche", year: 2004, collection_name: "Guardianes", es_secuela: true, es_secuela_estado: null },
    { tmdb_id: 2, title: "Secuela", year: 2006, collection_name: "Guardianes", es_secuela: true },
  ]);
  const titulos = JSON.parse(p.slice(p.indexOf("TÍTULOS:") + "TÍTULOS:".length));
  assert.deepEqual(titulos.map((t) => [t.id, t.posicion]), [[3040, "sin determinar"], [2, "secuela"]]);
});

test("Guardianes de la noche (3040): corregida a autoconclusiva; las otras dos del tramo 2 siguen", () => {
  const filas = new Map(JSON.parse(readFileSync("data/contexto-ruleta.json", "utf8")).rows.map((r) => [r.tmdb_id, r]));
  const g = filas.get(3040);
  assert.equal(g.requiere_contexto, false);
  assert.match(g.motivo, /corregido/i);
  // Hablan de su propia dependencia (serie previa / película anterior): no se tocan.
  assert.equal(filas.get(722149).requiere_contexto, true, "Luther: Cae la noche");
});

// 04/12 (decisión del dueño): "Maravilloso desastre" es la PRIMERA de su saga
// (Beautiful Wedding es la secuela) y había salido requiere_contexto=true con un
// motivo sobre "la primera película". Mismo error que Guardianes: posición sin
// determinar leída como secuela.
test("Maravilloso desastre (1016121): primera de su saga, no requiere contexto", () => {
  const filas = new Map(JSON.parse(readFileSync("data/contexto-ruleta.json", "utf8")).rows.map((r) => [r.tmdb_id, r]));
  const m = filas.get(1016121);
  assert.equal(m.requiere_contexto, false);
  assert.match(m.motivo, /Primera de su saga/);
  assert.match(m.motivo, /Beautiful Wedding/);
});

// Regresión: una posición SIN DETERMINAR (es_secuela null) no alcanza para
// requerir contexto. Si la película es la primera de su colección entre las que
// conocemos, requiere_contexto=true sólo vale con evidencia propia de ESTA
// película, enumerada acá con su motivo. Cualquier caso nuevo falla hasta que
// alguien lo revise.
const DEPENDENCIA_VERIFICADA = new Map([
  [736074, "Batman: El largo Halloween, Parte 2: el título dice que es la segunda parte"],
  [1135408, "La chica que mató a sus padres: Confesión: continúa un caso ya narrado en las entregas previas"],
  [722149, "Luther: Cae la noche: cierre de la serie Luther (depende de la serie, no de una película)"],
]);

test("posición sin determinar no se trata como secuela: primera local con true exige evidencia propia", () => {
  const estado = JSON.parse(readFileSync("data/ruleta-estado.json", "utf8"));
  const todos = [...Object.values(estado.titulos), ...Object.values(estado.reserva)];
  const ctx = JSON.parse(readFileSync("data/contexto-ruleta.json", "utf8")).rows;
  const sinRespaldo = [];
  for (const r of ctx) {
    if (!r.requiere_contexto) continue;
    const t = estado.titulos[r.tmdb_id] ?? estado.reserva[r.tmdb_id];
    if (!t || t.es_secuela != null || !t.coleccion) continue;
    const previas = todos.filter((o) => o.coleccion?.id === t.coleccion.id && o.tmdb_id !== t.tmdb_id && (o.release_date ?? "") < (t.release_date ?? ""));
    if (previas.length === 0 && !DEPENDENCIA_VERIFICADA.has(r.tmdb_id)) sinRespaldo.push(`${r.tmdb_id} ${r.title}`);
  }
  assert.deepEqual(sinRespaldo, []);
  // Y la función de posición no confunde "sin determinar" con "secuela".
  assert.equal(posicionEnSaga({ es_secuela: true, es_secuela_estado: null }), "sin determinar");
});
