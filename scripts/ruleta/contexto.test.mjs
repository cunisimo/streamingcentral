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
  assert.equal(filas.get(1016121).requiere_contexto, true, "Maravilloso desastre (pendiente del dueño)");
});
