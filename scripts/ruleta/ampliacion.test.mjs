// Ampliación desde la RESERVA (diciembre de 2026): propuesta determinística de
// N títulos con tope porcentual DURO por década, sin consultar nada externo.
// El selector de octubre (construirCola + llenarObjetivo) trabaja sobre el
// inventario de discover con cupos absolutos que se redistribuyen, y su último
// recurso de cortas ignora los cupos: no puede garantizar "como máximo 40% de
// 2020s". Estos tests fijan el contrato del selector nuevo.
import { test } from "node:test";
import assert from "node:assert/strict";

import { estadoTexto, elegiblesAmpliacion, proponerAmpliacion, resumenPropuesta, NIVELES_TEXTO } from "./ampliacion.mjs";

const AHORA = Date.parse("2026-12-03T23:00:00Z");
const DISP = "2026-12-02T20:00:00Z";
let sec = 0;
const peli = (o = {}) => ({
  tmdb_id: o.tmdb_id ?? ++sec + 1000,
  title: "T", overview: "x", genres: ["Drama"], original_language: "en",
  year: 2005, runtime: 110, vote_count: 500, vote_average: 7,
  providers: ["Netflix"], providers_flatrate: ["Netflix"], disp_at: DISP,
  coleccion: null, es_secuela: false, con_texto: false,
  ...o,
});
const cand = (o = {}) => ({ texto: "nuevo", necesitaContexto: false, ...peli(o) });
const ids = (r) => r.elegidos.map((t) => t.tmdb_id);

test("estadoTexto: listo sólo con razón, pero y atención; sin fila = nuevo", () => {
  assert.equal(estadoTexto(undefined), "nuevo");
  assert.equal(estadoTexto({ conoce: false }), "reintento-no-conoce");
  assert.equal(estadoTexto({ conoce: true, razon: "r", advertencia: "", atencion: "alta" }), "reintento-incompleto");
  assert.equal(estadoTexto({ conoce: true, razon: "r", advertencia: "p", atencion: null }), "reintento-incompleto");
  assert.equal(estadoTexto({ conoce: true, razon: "r", advertencia: "p", atencion: "media" }), "listo");
  assert.deepEqual(NIVELES_TEXTO, ["listo", "nuevo", "reintento-incompleto", "reintento-no-conoce"]);
});

test("elegibles: fuera Producción, disponibilidad vencida, sin flatrate Yump, anime, contexto requerido; no muta el estado", () => {
  const estado = {
    titulos: { 1: peli({ tmdb_id: 1 }) },
    reserva: {
      1: peli({ tmdb_id: 1 }),                                                         // ya en Producción
      2: peli({ tmdb_id: 2, disp_at: "2026-10-01T00:00:00Z" }),                       // disponibilidad vencida
      3: peli({ tmdb_id: 3, providers: ["Pluto TV"], providers_flatrate: ["Pluto TV"] }), // sin Yump
      4: peli({ tmdb_id: 4, genres: ["Animación"], original_language: "ja" }),        // anime
      5: peli({ tmdb_id: 5, coleccion: { id: 9, name: "Saga" } }),                    // pide contexto
      6: peli({ tmdb_id: 6, coleccion: { id: 9, name: "Saga" } }),                    // saga sin clasificar
      7: peli({ tmdb_id: 7, es_secuela: true }),                                      // secuela que funciona sola
      8: peli({ tmdb_id: 8 }),
    },
  };
  const copia = structuredClone(estado);
  const r = elegiblesAmpliacion(estado, {
    produccion: new Set([1]),
    copy: new Map([[8, { conoce: true, razon: "r", advertencia: "p", atencion: "alta" }]]),
    contexto: new Map([[5, { requiere_contexto: true }], [7, { requiere_contexto: false }]]),
    ahoraMs: AHORA,
  });
  assert.deepEqual(estado, copia);
  assert.deepEqual(r.candidatos.map((t) => t.tmdb_id), [6, 7, 8]);
  assert.deepEqual(r.candidatos.map((t) => t.necesitaContexto), [true, false, false]);
  assert.equal(r.candidatos.find((t) => t.tmdb_id === 8).texto, "listo");
  assert.deepEqual(r.omitidos, { enProduccion: 1, dispVencida: 1, requiereContexto: 1, noServible: { "sin-flatrate-yump": 1, anime: 1 } });
});

test("tope DURO de 40%: nunca más de floor(0.4·N) de 2020s aunque sean de mejor nivel", () => {
  const c = [
    ...Array.from({ length: 200 }, () => cand({ year: 2022, texto: "listo" })),
    ...Array.from({ length: 200 }, () => cand({ year: 2001, texto: "reintento-no-conoce" })),
  ];
  const r = proponerAmpliacion(c, { total: 300, topes: { "2020s": 0.4 } });
  assert.equal(r.elegidos.length, 300);
  assert.equal(r.elegidos.filter((t) => t.year >= 2020).length, 120);
  assert.equal(r.completa, true);
  const r7 = proponerAmpliacion(c, { total: 7, topes: { "2020s": 0.4 } });
  assert.equal(r7.elegidos.filter((t) => t.year >= 2020).length, 2); // floor(2.8)
});

test("prioridad: nivel de texto primero; dentro del nivel, las cortas", () => {
  const listoLarga = cand({ tmdb_id: 1, texto: "listo", runtime: 120 });
  const nuevoCorta = cand({ tmdb_id: 2, texto: "nuevo", runtime: 85 });
  const nuevoLarga = cand({ tmdb_id: 3, texto: "nuevo", runtime: 130 });
  const reintento = cand({ tmdb_id: 4, texto: "reintento-incompleto", runtime: 80 });
  const noConoce = cand({ tmdb_id: 5, texto: "reintento-no-conoce", runtime: 80 });
  const r = proponerAmpliacion([noConoce, reintento, nuevoLarga, nuevoCorta, listoLarga], { total: 5, topes: {} });
  assert.deepEqual(ids(r), [1, 2, 3, 4, 5]);
  assert.deepEqual(ids(proponerAmpliacion([noConoce, reintento, nuevoLarga, nuevoCorta, listoLarga], { total: 2, topes: {} })), [1, 2]);
});

test("protege lo antiguo: dentro de un mismo grupo las décadas se alternan de la más vieja a la más nueva", () => {
  const c = [
    ...[1, 2, 3].map((i) => cand({ tmdb_id: 100 + i, year: 2015 })),
    ...[1, 2, 3].map((i) => cand({ tmdb_id: 200 + i, year: 2023 })),
    cand({ tmdb_id: 300, year: 1975 }),
    cand({ tmdb_id: 400, year: 1994 }),
  ];
  const r = proponerAmpliacion(c, { total: 4, topes: {} });
  assert.deepEqual(r.elegidos.map((t) => t.year >= 2020 ? "2020s" : t.year >= 2010 ? "2010s" : t.year < 1980 ? "<1980" : "1990s").sort(), ["1990s", "2010s", "2020s", "<1980"]);
  assert.equal(r.elegidos[0].tmdb_id, 300);
});

test("mezcla estratos de votos: elegir 3 de 9 toma uno de cada tercil", () => {
  const c = [50, 60, 70, 400, 500, 600, 4000, 5000, 6000].map((vc, i) => cand({ tmdb_id: i + 1, year: 2022, vote_count: vc }));
  const r = proponerAmpliacion(c, { total: 3, topes: {} });
  const tercil = (vc) => (vc < 100 ? 0 : vc < 1000 ? 1 : 2);
  assert.deepEqual(r.elegidos.map((t) => tercil(t.vote_count)).sort(), [0, 1, 2]);
});

test("determinística: el orden de entrada y la nota no cambian nada", () => {
  const c = Array.from({ length: 60 }, (_, i) => cand({ tmdb_id: i + 1, year: 1975 + (i % 50), runtime: 80 + (i % 5) * 15, vote_count: 50 + i * 97, texto: NIVELES_TEXTO[i % 4] }));
  const a = proponerAmpliacion(c, { total: 25, topes: { "2020s": 0.4 } });
  const b = proponerAmpliacion([...c].reverse().map((t) => ({ ...t, vote_average: 10 - t.vote_average })), { total: 25, topes: { "2020s": 0.4 } });
  assert.deepEqual(ids(a), ids(b));
  assert.deepEqual(a.reserva.map((t) => t.tmdb_id), b.reserva.map((t) => t.tmdb_id));
});

test("incompleta: avisa cuántas faltan y qué cortas dejó afuera el tope", () => {
  const c = [
    cand({ tmdb_id: 1, year: 2021, runtime: 85, vote_count: 100 }),
    cand({ tmdb_id: 2, year: 2022, runtime: 85, vote_count: 900 }),
    cand({ tmdb_id: 3, year: 2023, runtime: 120 }),
    cand({ tmdb_id: 4, year: 2001, runtime: 120 }),
  ];
  const r = proponerAmpliacion(c, { total: 5, topes: { "2020s": 0.4 } });
  assert.equal(r.completa, false);
  assert.equal(r.faltan, 2);
  assert.deepEqual(ids(r), [1, 2, 4]);
  assert.deepEqual(r.cortasFueraPorTope.map((t) => t.tmdb_id), []);
  assert.deepEqual(r.reserva.map((t) => t.tmdb_id), [3]);
  const r2 = proponerAmpliacion(c, { total: 3, topes: { "2020s": 0.4 } }); // tope 1
  assert.deepEqual(ids(r2).sort(), [1, 4]);
  assert.deepEqual(r2.cortasFueraPorTope.map((t) => t.tmdb_id), [2]);
  assert.deepEqual(r2.reserva.map((t) => t.tmdb_id).sort(), [2, 3]);
});

test("resumen: décadas, cortas, estratos de votos, plataformas y estado del texto", () => {
  const l = [
    cand({ year: 1970, runtime: 85, vote_count: 80, texto: "listo" }),
    cand({ year: 2022, runtime: 120, vote_count: 4000, coleccion: { id: 1 }, necesitaContexto: true }),
    cand({ year: 2023, runtime: 95, vote_count: 300 }),
    cand({ year: 2005, runtime: 90, vote_count: 299, texto: "reintento-no-conoce" }),
  ];
  const r = resumenPropuesta(l, { plataformaDe: (t) => (t.year > 2020 ? ["n", "d"] : ["n"]) });
  assert.equal(r.total, 4);
  assert.deepEqual(r.decadas, { "<1980": { n: 1, pct: 25 }, "2000s": { n: 1, pct: 25 }, "2020s": { n: 2, pct: 50 } });
  assert.deepEqual(r.cortas, { n: 2, pct: 50 });
  assert.deepEqual(Object.keys(r.votos), ["<100", "100-299", "300-999", "3000+"]);
  assert.deepEqual(r.plataformas, { n: 4, d: 2 });
  assert.deepEqual(r.texto, { listo: 1, nuevo: 2, "reintento-no-conoce": 1 });
  assert.equal(r.sagaSinClasificar, 1);
});
