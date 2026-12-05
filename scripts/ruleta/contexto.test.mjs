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
import { existsSync, readFileSync } from "node:fs";
import { PROMPT_CONTEXTO, armarPromptContexto, posicionEnSaga, primerasSinRespaldo } from "./contexto.mjs";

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

// Fixture mínimo y autónomo (no lee data/): reproduce el error del 04/12 con
// "Guardianes de la noche" y cubre cada salida de la regla.
const COL_GUARDIANES = { id: 9001, name: "Guardianes" };
const COL_BATMAN = { id: 9002, name: "Batman: El largo Halloween" };
const COL_OTRA = { id: 9003, name: "Otra saga" };
const TITULOS_FIXTURE = [
  // Primera de su saga, posición sin determinar.
  { tmdb_id: 3040, es_secuela: null, coleccion: COL_GUARDIANES, release_date: "2004-07-08" },
  // Secuela confirmada: la regla no la mira.
  { tmdb_id: 3041, es_secuela: true, coleccion: COL_GUARDIANES, release_date: "2006-01-01" },
  // Sin determinar, pero hay una entrega anterior conocida de su colección.
  { tmdb_id: 5002, es_secuela: null, coleccion: COL_OTRA, release_date: "2012-05-01" },
  { tmdb_id: 5001, es_secuela: false, coleccion: COL_OTRA, release_date: "2010-05-01" },
  // Sin determinar y primera local, con evidencia propia verificada.
  { tmdb_id: 736074, es_secuela: null, coleccion: COL_BATMAN, release_date: "2021-07-27" },
  // Sin colección.
  { tmdb_id: 6000, es_secuela: null, coleccion: null, release_date: "2015-01-01" },
];
const fila = (tmdb_id, title, requiere_contexto) => ({ tmdb_id, title, requiere_contexto });

test("regla: primera de saga con posición sin determinar y true exige evidencia propia (fixture)", () => {
  const filas = [
    fila(3040, "Guardianes de la noche", true), // el error del 04/12
    fila(3041, "Guardianes del día", true), // secuela confirmada: no se marca
    fila(5002, "Segunda de otra saga", true), // tiene previa conocida: no se marca
    fila(736074, "Batman: El largo Halloween, Parte 2", true), // verificada: no se marca
    fila(6000, "Sin colección", true), // sin colección: no se marca
    fila(7777, "Fuera del estado", true), // no está entre los títulos: no se marca
  ];
  assert.deepEqual(primerasSinRespaldo(filas, TITULOS_FIXTURE, DEPENDENCIA_VERIFICADA), ["3040 Guardianes de la noche"]);
  // La fila corregida (false) ya no se marca.
  assert.deepEqual(primerasSinRespaldo([fila(3040, "Guardianes de la noche", false)], TITULOS_FIXTURE, DEPENDENCIA_VERIFICADA), []);
  // Sin la evidencia verificada, la Parte 2 sí se marcaría.
  assert.deepEqual(primerasSinRespaldo([fila(736074, "Batman: El largo Halloween, Parte 2", true)], TITULOS_FIXTURE), ["736074 Batman: El largo Halloween, Parte 2"]);
  // Ante un id repetido gana el primero (pool antes que reserva).
  const repetido = [{ tmdb_id: 3040, es_secuela: true, coleccion: COL_GUARDIANES, release_date: "2004-07-08" }, ...TITULOS_FIXTURE];
  assert.deepEqual(primerasSinRespaldo([fila(3040, "Guardianes de la noche", true)], repetido), []);
  // Y la función de posición no confunde "sin determinar" con "secuela".
  assert.equal(posicionEnSaga({ es_secuela: true, es_secuela_estado: null }), "sin determinar");
});

// AUDITORÍA DEL ESTADO OPERATIVO (no es una prueba de lógica): aplica la misma
// regla a contexto-ruleta.json contra las colecciones reales de
// data/ruleta-estado.json, que está gitignorado y sólo existe en la máquina que
// opera el pipeline. En un clon limpio se omite con un mensaje explícito.
const ESTADO_OPERATIVO = "data/ruleta-estado.json";
test(
  "auditoría del estado operativo: ninguna primera local sin determinar requiere contexto sin evidencia",
  { skip: existsSync(ESTADO_OPERATIVO) ? false : `${ESTADO_OPERATIVO} no existe (gitignorado, estado operativo local): auditoría omitida` },
  () => {
    const estado = JSON.parse(readFileSync(ESTADO_OPERATIVO, "utf8"));
    const titulos = [...Object.values(estado.titulos), ...Object.values(estado.reserva ?? {})];
    const ctx = JSON.parse(readFileSync("data/contexto-ruleta.json", "utf8")).rows;
    assert.deepEqual(primerasSinRespaldo(ctx, titulos, DEPENDENCIA_VERIFICADA), []);
  },
);
