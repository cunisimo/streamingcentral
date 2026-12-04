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
      6: peli({ tmdb_id: 6, coleccion: { id: 9, name: "Saga" }, es_secuela: null }),  // saga sin resolver
      7: peli({ tmdb_id: 7, es_secuela: true }),                                      // secuela que funciona sola
      8: peli({ tmdb_id: 8 }),
      9: peli({ tmdb_id: 9, coleccion: { id: 9, name: "Saga" }, es_secuela: false }), // primera de su saga: resuelta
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
  assert.deepEqual(r.candidatos.map((t) => t.tmdb_id), [6, 7, 8, 9]);
  assert.deepEqual(r.candidatos.map((t) => t.necesitaContexto), [true, false, false, false]);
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

// ── Enriquecimiento DIRIGIDO desde la cola ya descubierta (sin rediscover) ──

import { colaDirigida, simularAmpliacion, tasasObservadas } from "./ampliacion.mjs";
import { ejecutar } from "./pipeline.mjs";
import { diarioEnMemoria } from "./estado.mjs";
import { crearClienteTmdb } from "./cliente-tmdb.mjs";

const INV = {
  candidatos: {
    1: { fams: ["principal"], wp: "2000-2009", wc: null, vc: 500, va: 7 },
    2: { fams: ["principal", "cortas"], wp: "2010-2019", wc: "2005-2014", vc: 800, va: 7 },
    3: { fams: ["cortas"], wp: null, wc: "2005-2014", vc: 120, va: 7 },
    4: { fams: ["cortas"], wp: null, wc: "2015-2029", vc: 120, va: 7 },   // ventana mixta: mayoría 2020s
    5: { fams: ["principal"], wp: "2020-2029", wc: null, vc: 5000, va: 8 }, // 2020s
    6: { fams: ["principal"], wp: "1990-1999", wc: null, vc: 400, va: 6.5 },
    7: { fams: ["principal"], wp: "2000-2009", wc: null, vc: 900, va: 7 },  // ya en el pool
    8: { fams: ["principal"], wp: "2000-2009", wc: null, vc: 900, va: 7 },  // descartado anime (permanente)
    9: { fams: ["principal", "cortas"], wp: "2000-2009", wc: "1990-2004", vc: 300, va: 6.1 },
  },
};
const ESTADO_COLA = { titulos: { 7: {} }, reserva: {}, descartados: { 8: { motivo: "anime", at: "2026-10-07T00:00:00Z" } }, excluidos_editoriales: {} };

test("cola dirigida: sólo ventanas anteriores a 2020; probables cortas con ≥300 votos primero; una de cada k menos conocida", () => {
  const r = colaDirigida(INV, ESTADO_COLA, { ahoraMs: AHORA, cadaMenosConocidas: 3 });
  assert.deepEqual(r.cola.map((c) => c.id), [9, 2, 3, 6, 1]);
  assert.deepEqual(r.cola.map((c) => c.grupo), ["corta-probable", "corta-probable", "menos-conocida", "resto", "resto"]);
  assert.deepEqual(r.cola.map((c) => c.pos), [1, 2, 3, 4, 5]);
  assert.deepEqual(r.omitidos, { ventanaMixta: 1, de2020: 1 });
  // compatible con el pipeline: prevista y cortaProbable como la cola de octubre
  assert.deepEqual(r.cola.find((c) => c.id === 2), { pos: 2, id: 2, prevista: "2010s", cortaProbable: true, votos: 800, grupo: "corta-probable", ventana: "2010-2019" });
});

test("cola dirigida: la nota no interviene y el resultado es estable", () => {
  const otra = structuredClone(INV);
  for (const c of Object.values(otra.candidatos)) c.va = c.va === 6.1 ? 9.9 : 6.1;
  assert.deepEqual(colaDirigida(otra, ESTADO_COLA, { ahoraMs: AHORA, cadaMenosConocidas: 3 }).cola, colaDirigida(INV, ESTADO_COLA, { ahoraMs: AHORA, cadaMenosConocidas: 3 }).cola);
});

const PROB_UNO = { servible: () => 1, decadaReal: (c) => [[c.prevista, 1]], cortaReal: () => 0, saga: () => 0, exclusion: 0, deriva: 0, texto: () => ({ ok: 1 }), contexto: () => 0, reintento: { "reintento-incompleto": 0, "reintento-no-conoce": 0 } };

test("simulación: con todo seguro y oferta suficiente, completa siempre; sin servibles, nunca", () => {
  const cola = Array.from({ length: 200 }, (_, i) => ({ pos: i + 1, id: i + 1, prevista: "2010s", cortaProbable: false, votos: 500 }));
  const reserva = Array.from({ length: 130 }, (_, i) => cand({ tmdb_id: 5000 + i, year: 2022, texto: "nuevo" }));
  const ok = simularAmpliacion(cola, reserva, PROB_UNO, { corridas: 20, objetivo: 300, tope2020: 120, minPrevio: 180 });
  assert.equal(ok.probCompleta, 1);
  assert.equal(ok.finales.p50, 300);
  assert.equal(ok.previos.p50, 200);
  assert.equal(ok.detalles, 200);
  const nada = simularAmpliacion(cola, reserva, { ...PROB_UNO, servible: () => 0 }, { corridas: 20, objetivo: 300, tope2020: 120, minPrevio: 180 });
  assert.equal(nada.probCompleta, 0);
  assert.equal(nada.previos.p50, 0);
  assert.equal(nada.finales.p50, 120); // sólo las 2020s, recortadas al tope
});

test("simulación: el 40% se aplica a lo FINAL (2020s de sobra no completan) y es reproducible", () => {
  const cola = Array.from({ length: 100 }, (_, i) => ({ pos: i + 1, id: i + 1, prevista: "2000s", cortaProbable: false, votos: 500 }));
  const reserva = Array.from({ length: 400 }, (_, i) => cand({ tmdb_id: 5000 + i, year: 2023, texto: "nuevo" }));
  const r = simularAmpliacion(cola, reserva, PROB_UNO, { corridas: 10, objetivo: 300, tope2020: 120, minPrevio: 180 });
  assert.equal(r.probCompleta, 0);
  assert.equal(r.finales.p50, 220);
  const p = { ...PROB_UNO, servible: () => 0.7, texto: () => ({ ok: 0.8, sinpero: 0.1, noconoce: 0.1 }) };
  assert.deepEqual(simularAmpliacion(cola, reserva, p, { corridas: 30, semilla: 3 }), simularAmpliacion(cola, reserva, p, { corridas: 30, semilla: 3 }));
});

test("tasas observadas: servible, década real y cortas por ventana; texto por década y votos con respaldo", () => {
  const colaOct = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
  const inv = { candidatos: { 1: { fams: ["cortas"], wc: "2015-2029", vc: 100 }, 2: { fams: ["cortas"], wc: "2015-2029", vc: 100 }, 3: { fams: ["cortas"], wc: "2015-2029", vc: 100 }, 4: { fams: ["cortas"], wc: "2015-2029", vc: 100 } } };
  const estado = {
    titulos: { 1: peli({ tmdb_id: 1, year: 2016, runtime: 85, vote_count: 100 }) },
    reserva: { 2: peli({ tmdb_id: 2, year: 2022, runtime: 95, vote_count: 100 }) },
    descartados: { 3: { motivo: "sin-flatrate-yump", at: "2026-10-07T20:00:00Z" } },
    excluidos_editoriales: {},
    cargas: [{ ids: [1] }],
  };
  const copy = new Map([[1, { conoce: true, razon: "r", advertencia: "p", atencion: "a" }], [2, { conoce: false }]]);
  const t = tasasObservadas({ colaOctubre: colaOct, inventario: inv, estado, copy, contexto: new Map() });
  assert.deepEqual(t.ventanas["2015-2029|C"], { n: 3, servibles: 2, cortas: 1, sagas: 0, decadas: { "2010s": 1, "2020s": 1 } });
  assert.deepEqual(t.textos["2010s|<300"], { n: 1, ok: 1, sinpero: 0, noconoce: 0 });
  assert.deepEqual(t.textos["2020s|<300"], { n: 1, ok: 0, sinpero: 0, noconoce: 1 });
});

test("enriquecimiento dirigido (soloReserva): consulta TODA la cola, lo servible va a la RESERVA y no se arma carga", async () => {
  const fichas = { 1: { year: 2005, runtime: 85, flat: ["Netflix"] }, 2: { year: 2012, runtime: 120, flat: ["Cultpix"] }, 3: { year: 2001, runtime: 110, flat: ["Disney Plus"] } };
  const pedidos = [];
  const fetchImpl = async (url) => {
    const u = new URL(url); pedidos.push(u.pathname);
    const m = u.pathname.match(/\/movie\/(\d+)$/); const f = m && fichas[m[1]];
    const body = f ? { id: Number(m[1]), title: `T${m[1]}`, original_title: "t", release_date: `${f.year}-01-01`, overview: "s", genres: [{ name: "Drama" }], runtime: f.runtime, vote_count: 400, vote_average: 7, popularity: 1, release_dates: { results: [] }, belongs_to_collection: null, "watch/providers": { results: { AR: { flatrate: f.flat.map((n) => ({ provider_name: n })) } } } } : {};
    return { status: f ? 200 : 404, ok: !!f, headers: { get: () => null }, json: async () => body };
  };
  let t = AHORA;
  const cli = crearClienteTmdb({ token: "x", fetchImpl, ahora: () => t, esperar: async (ms) => { t += ms; }, ritmoMs: 0 });
  const reservaPrevia = peli({ tmdb_id: 99, year: 1999 });
  const estado = { region: "AR", titulos: { 50: peli({ tmdb_id: 50 }) }, sagas: {}, descartados: {}, reserva: { 99: { ...reservaPrevia, reserva_motivo: "x", reserva_pos: 1 } }, descubrimiento: null };
  const cola = [1, 2, 3].map((id, i) => ({ pos: i + 1, id, prevista: "2000s", cortaProbable: true }));
  const cfg = { fases: { descubrir: false, enriquecer: true, disponibilidad: false }, ttlDispDias: 30, ttlDescartesDias: 90, ahoraMs: AHORA, seleccion: { cola, soloReserva: true, motivo: "ampliacion-dirigida" } };
  const r = await ejecutar({ estado, diario: diarioEnMemoria(), cliente: cli, cfg });
  assert.equal(r.completo, true);
  assert.equal(pedidos.length, 3);
  assert.deepEqual(Object.keys(r.estado.titulos), ["50"], "nada pasa al pool");
  assert.deepEqual(Object.keys(r.estado.reserva).sort(), ["1", "3", "99"]);
  assert.equal(r.estado.reserva[1].reserva_motivo, "ampliacion-dirigida");
  assert.equal(r.estado.reserva[99].reserva_motivo, "x", "la reserva previa no se toca ni se promueve");
  assert.equal(r.estado.descartados[2].motivo, "sin-flatrate-yump");
  assert.equal(r.estado.carga_pendiente, undefined);
});

import { probDesdeTasas } from "./ampliacion.mjs";

test("probabilidades: estrato chico cae al nivel grueso; ventana sin datos usa la década prevista", () => {
  const tasas = {
    ventanas: { "2000-2009|P": { n: 20, servibles: 15, cortas: 3, sagas: 6, decadas: { "2000s": 15 } }, "1990-1999|P": { n: 4, servibles: 4, cortas: 0, sagas: 0, decadas: { "1990s": 4 } } },
    textos: { "2000s|300-999": { n: 20, ok: 16, sinpero: 2, noconoce: 2 }, "1990s|300-999": { n: 5, ok: 5, sinpero: 0, noconoce: 0 } },
    contexto: { "2000s": { n: 20, requiere: 5 }, "1990s": { n: 5, requiere: 5 } },
  };
  const inv = { candidatos: { 1: { fams: ["principal"], wp: "2000-2009" }, 2: { fams: ["principal"], wp: "1990-1999" } } };
  const p = probDesdeTasas(tasas, inv, { minN: 15 });
  assert.equal(p.servible({ id: 1 }), 0.75);
  assert.equal(p.servible({ id: 2 }), 19 / 24, "n=4 < 15: tasa global");
  assert.deepEqual(p.decadaReal({ id: 2, prevista: "1990s" }), [["1990s", 1]]);
  assert.equal(p.saga({ id: 1 }), 0.4);
  assert.equal(p.texto({ decada: "2000s", votos: 500 }).ok, 0.8);
  assert.equal(p.texto({ decada: "1990s", votos: 500 }).ok, 21 / 25, "n=5: sólo por votos");
  assert.equal(p.contexto("2000s"), 0.25);
  assert.equal(p.contexto("1990s"), 10 / 25, "n=5: global");
});

import { probPesimista } from "./ampliacion.mjs";

test("escenario pesimista: servible y texto bajan una fracción; contexto sube 5 veces esa fracción, con tope 1", () => {
  const base = { ...PROB_UNO, servible: () => 0.8, texto: () => ({ ok: 0.8, sinpero: 0.1, noconoce: 0.1 }), contexto: () => 0.3 };
  const p = probPesimista(base, 0.05);
  assert.equal(p.servible({}), 0.8 * 0.95);
  assert.equal(p.texto({}).ok, 0.8 * 0.95);
  assert.equal(p.contexto("2000s"), 0.3 * 1.25);
  assert.equal(probPesimista({ ...base, contexto: () => 0.9 }, 0.1).contexto("x"), 1);
  assert.equal(p.cortaReal, base.cortaReal, "lo demás no cambia");
});

import { colaVigente } from "./reconciliar.mjs";

test("colaVigente con reloj: saca los descartes vigentes y los permanentes; un descarte vencido vuelve", () => {
  const estado = { titulos: {}, reserva: {}, excluidos_editoriales: {}, descartados: {
    1: { motivo: "sin-flatrate-yump", at: "2026-12-03T20:00:00Z" },  // vigente
    2: { motivo: "sin-flatrate-yump", at: "2026-08-01T00:00:00Z" },  // vencido (> 90 días)
    3: { motivo: "anime", at: "2026-01-01T00:00:00Z" },               // permanente
  } };
  const cola = [1, 2, 3, 4].map((id) => ({ id }));
  assert.deepEqual(colaVigente(cola, estado, { ahoraMs: AHORA, ttlDescartesDias: 90 }).cola.map((c) => c.id), [2, 4]);
  assert.deepEqual(colaVigente(cola, estado).cola.map((c) => c.id), [1, 2, 3, 4], "sin reloj, el comportamiento anterior");
});

test("enriquecimiento dirigido repetido con la MISMA cola: no vuelve a consultar ni servibles ni descartados", async () => {
  const fichas = { 1: { year: 2005, flat: ["Netflix"] }, 2: { year: 2012, flat: ["Cultpix"] } };
  const pedidos = [];
  const fetchImpl = async (url) => {
    const u = new URL(url); pedidos.push(u.pathname);
    const m = u.pathname.match(/\/movie\/(\d+)$/); const f = m && fichas[m[1]];
    const body = f ? { id: Number(m[1]), title: `T${m[1]}`, original_title: "t", release_date: `${f.year}-01-01`, overview: "s", genres: [{ name: "Drama" }], runtime: 100, vote_count: 400, vote_average: 7, popularity: 1, release_dates: { results: [] }, belongs_to_collection: null, "watch/providers": { results: { AR: { flatrate: f.flat.map((n) => ({ provider_name: n })) } } } } : {};
    return { status: f ? 200 : 404, ok: !!f, headers: { get: () => null }, json: async () => body };
  };
  let t = AHORA;
  const cli = () => crearClienteTmdb({ token: "x", fetchImpl, ahora: () => t, esperar: async (ms) => { t += ms; }, ritmoMs: 0 });
  const cola = [1, 2].map((id, i) => ({ pos: i + 1, id, prevista: "2000s", cortaProbable: true }));
  const cfg = { fases: { descubrir: false, enriquecer: true, disponibilidad: false }, ttlDispDias: 30, ttlDescartesDias: 90, ahoraMs: AHORA, seleccion: { cola, soloReserva: true } };
  const r1 = await ejecutar({ estado: { region: "AR", titulos: {}, sagas: {}, descartados: {}, reserva: {}, descubrimiento: null }, diario: diarioEnMemoria(), cliente: cli(), cfg });
  assert.equal(pedidos.length, 2);
  const r2 = await ejecutar({ estado: r1.estado, diario: diarioEnMemoria(), cliente: cli(), cfg });
  assert.equal(r2.completo, true);
  assert.equal(pedidos.length, 2, "ni el servible (reserva) ni el descartado se piden otra vez");
});

test("colaTextos: nuevos antes que reintentos sin pero, previos antes que 2020s, cortas primero; sin 'no conoce' ni listos; tope y determinismo", async () => {
  const { colaTextos } = await import("./ampliacion.mjs");
  const lista = [];
  let id = 1;
  for (const [texto, year, runtime, n] of [
    ["nuevo", 1995, 85, 4], ["nuevo", 1985, 120, 6], ["nuevo", 2022, 85, 3],
    ["reintento-incompleto", 1990, 85, 3], ["reintento-no-conoce", 1990, 85, 3], ["listo", 1990, 85, 2],
  ]) for (let i = 0; i < n; i++) lista.push(cand({ tmdb_id: id++, texto, year, runtime, vote_count: 400 + i * 500 }));
  const { cola, fuera } = colaTextos(lista, { max: 100 });
  assert.equal(cola.length, 16);
  assert.deepEqual(fuera, { listo: 2, "reintento-no-conoce": 3, sobranteDelTope: 0 });
  const tramos = cola.map((t) => `${t.texto}|${t.year}|${t.runtime}`);
  assert.deepEqual([...new Set(tramos)], ["nuevo|1995|85", "nuevo|1985|120", "nuevo|2022|85", "reintento-incompleto|1990|85"]);
  assert.deepEqual(cola.map((t) => t.pos), cola.map((_, i) => i + 1));
  assert.deepEqual(colaTextos([...lista].reverse(), { max: 100 }).cola.map((t) => t.tmdb_id), cola.map((t) => t.tmdb_id));
  const corta = colaTextos(lista, { max: 5 });
  assert.equal(corta.cola.length, 5);
  assert.equal(corta.fuera.sobranteDelTope, 11);
});

test("colaTextos: uno de cada cinco puestos es menos conocido mientras haya, y las décadas viejas no quedan al final", async () => {
  const { colaTextos } = await import("./ampliacion.mjs");
  const lista = [];
  for (let i = 0; i < 20; i++) lista.push(cand({ tmdb_id: 100 + i, texto: "nuevo", year: 2000 + (i % 10), runtime: 120, vote_count: 500 + i * 100 }));
  for (let i = 0; i < 6; i++) lista.push(cand({ tmdb_id: 200 + i, texto: "nuevo", year: 1975, runtime: 120, vote_count: 150 }));
  for (let i = 0; i < 4; i++) lista.push(cand({ tmdb_id: 300 + i, texto: "nuevo", year: 1965, runtime: 120, vote_count: 800 }));
  const { cola } = colaTextos(lista, { max: 30 });
  const menos = cola.map((t, i) => [i + 1, t.vote_count < 300]).filter(([, m]) => m).map(([p]) => p);
  assert.deepEqual(menos, [5, 10, 15, 20, 25, 30]);
  assert.ok(cola.slice(0, 4).some((t) => t.year === 1965), "la década más vieja aparece al principio");
});
