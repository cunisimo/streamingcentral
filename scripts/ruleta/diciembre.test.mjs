// Mantenimiento de diciembre de 2026: los tres defectos que encontró el
// diagnóstico del 02/12, cada uno reproducido ANTES de corregirlo.
//
//   1. SQL: dos tandas del mismo día pisaban sus archivos, y una tanda
//      --sin-sql no tenía cómo terminar en UN solo SQL consolidado.
//   2. Reserva: la fase de disponibilidad sólo refrescaba el pool; la reserva
//      se promovía (y se mandaba a Claude) con la disponibilidad de octubre.
//   3. (en lib/roulette-tanda.test.ts) supresiones en "No sé qué ver".
//
// Además: las 99 filas exclusivas del chip "Mágica Navidad" y los 2345 votos
// pendientes desde octubre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ejecutar } from "./pipeline.mjs";
import { diarioEnMemoria, crearDiario, leerDiario } from "./estado.mjs";
import { escribirSalidas, poolLegado } from "./salidas.mjs";
import { reconciliarConProduccion } from "./reconciliar.mjs";
import { llenarObjetivo, motivoNoServible } from "./seleccion.mjs";
import { AHORA, DIA, HORA, iso, tmdbFalso, cliente, estadoBase, CFG } from "./fixtures-prueba.mjs";

const POOL = {
  1: { title: "Uno", year: 2001, runtime: 120, providers: ["Netflix"] },
  2: { title: "Dos", year: 2012, runtime: 95, providers: ["Disney Plus"] },
  3: { title: "Tres", year: 1999, runtime: 110, providers: ["HBO Max"] },
  4: { title: "Cuatro", year: 1985, runtime: 85, providers: ["Netflix"] },
  5: { title: "Cinco", year: 2020, runtime: 101, providers: ["Amazon Prime Video"] },
};
const sqlDe = (dir) => readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const filasDisp = (sql) => [...sql.matchAll(/\((\d+), 'movie', 'AR'/g)].map((m) => Number(m[1]));
const nuevoDir = () => mkdtempSync(join(tmpdir(), "ruleta-dic-"));

// ── 1. Colisión de nombres de SQL ──────────────────────────────────────────

test("1a · dos tandas CON SQL el mismo día no pisan los archivos de la otra", async () => {
  const dir = nuevoDir();
  const e0 = estadoBase(POOL, { dispHace: 60 * DIA });
  const r1 = await ejecutar({ estado: e0, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg: CFG("p", { maxDisponibilidad: 2 }) });
  const e1 = escribirSalidas(dir, { ...r1, estadoAnterior: e0 }, iso(AHORA)).estado;
  const r2 = await ejecutar({ estado: e1, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg: CFG("p", { maxDisponibilidad: 2, ahoraMs: AHORA + HORA }) });
  escribirSalidas(dir, { ...r2, estadoAnterior: e1 }, iso(AHORA + HORA));
  const ids = filasDisp(sqlDe(dir)).sort();
  assert.deepEqual(ids, [1, 2, 3, 4], "las filas de la primera tanda tienen que seguir en algún .sql");
});

test("1b · el respaldo del pool de la primera tanda del día no se pisa", async () => {
  const dir = nuevoDir();
  const e0 = estadoBase(POOL, { dispHace: 60 * DIA });
  const original = poolLegado(e0, null, "ORIGINAL");
  writeFileSync(join(dir, "pool-ruleta.json"), JSON.stringify(original));
  let e = e0;
  for (const h of [0, 1]) {
    const r = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg: CFG("p", { maxDisponibilidad: 2, ahoraMs: AHORA + h * HORA }) });
    e = escribirSalidas(dir, { ...r, estadoAnterior: e }, iso(AHORA + h * HORA), { sql: false }).estado;
  }
  const respaldos = readdirSync(dir).filter((f) => f.startsWith("pool-ruleta.antes-"));
  assert.ok(respaldos.some((f) => JSON.parse(readFileSync(join(dir, f), "utf8")).generated_at === "ORIGINAL"),
    `ningún respaldo conserva el pool original: ${respaldos.join(", ")}`);
});

test("1c · si el nombre ya existe, la escritura falla en vez de sobrescribir (y no toca el estado)", async () => {
  const dir = nuevoDir();
  const e0 = estadoBase(POOL, { dispHace: 60 * DIA });
  const r1 = await ejecutar({ estado: e0, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg: CFG("p", { maxDisponibilidad: 2 }) });
  escribirSalidas(dir, { ...r1, estadoAnterior: e0 }, iso(AHORA));
  const antes = sqlDe(dir);
  const estadoAntes = readFileSync(join(dir, "ruleta-estado.json"), "utf8");
  // Mismo instante exacto: mismo sello.
  const r2 = await ejecutar({ estado: e0, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg: CFG("p", { maxDisponibilidad: 4 }) });
  assert.throws(() => escribirSalidas(dir, { ...r2, estadoAnterior: e0 }, iso(AHORA)), /ya existe/);
  assert.equal(sqlDe(dir), antes);
  assert.equal(readFileSync(join(dir, "ruleta-estado.json"), "utf8"), estadoAntes);
});

test("1d · tandas --sin-sql (una cortada y retomada) + UN SQL consolidado: todas las filas, una sola vez", async () => {
  const { escribirCargaConsolidada } = await import("./salidas.mjs");
  assert.equal(typeof escribirCargaConsolidada, "function", "falta la consolidación de tandas --sin-sql");
  const dir = nuevoDir();
  const e0 = estadoBase(POOL, { dispHace: 60 * DIA });
  e0.metadatos_pendientes_sql = [1, 3]; // votos traídos por un discover anterior
  e0.titulos[1].vote_count = 999; e0.titulos[3].vote_count = 777;
  writeFileSync(join(dir, "pool-ruleta.json"), JSON.stringify(poolLegado(e0, null, "ORIGINAL")));

  // Tanda 1: dos títulos.
  const r1 = await ejecutar({ estado: e0, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg: CFG("p", { maxDisponibilidad: 2 }) });
  const e1 = escribirSalidas(dir, { ...r1, estadoAnterior: e0 }, iso(AHORA), { sql: false }).estado;

  // Tanda 2: se corta por presupuesto. Ni el estado ni el pool cambian.
  const t2 = AHORA + HORA;
  const estadoAntes = readFileSync(join(dir, "ruleta-estado.json"), "utf8");
  const poolAntes = readFileSync(join(dir, "pool-ruleta.json"), "utf8");
  const fake2 = tmdbFalso(POOL);
  const r2 = await ejecutar({ estado: e1, diario: crearDiario(dir), cliente: cliente(fake2, { presupuesto: 1 }), cfg: CFG("p", { maxDisponibilidad: 2, ahoraMs: t2 }) });
  assert.equal(r2.completo, false);
  assert.equal(readFileSync(join(dir, "ruleta-estado.json"), "utf8"), estadoAntes);
  assert.equal(readFileSync(join(dir, "pool-ruleta.json"), "utf8"), poolAntes);
  // …y se retoma con el mismo comando: lo hecho no se repite.
  const fake2b = tmdbFalso(POOL);
  const diario = crearDiario(dir, leerDiario(dir));
  const r2b = await ejecutar({ estado: e1, diario, cliente: cliente(fake2b), cfg: CFG("p", { maxDisponibilidad: 2, ahoraMs: t2 }) });
  assert.equal(r2b.completo, true);
  assert.deepEqual(fake2b.pedidos.filter((p) => fake2.pedidos.includes(p)), [], "ni un pedido repetido");
  const e2 = escribirSalidas(dir, { ...r2b, estadoAnterior: e1 }, iso(t2), { sql: false }).estado;
  diario.borrar();

  // Tanda 3: lo que queda.
  const r3 = await ejecutar({ estado: e2, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg: CFG("p", { ahoraMs: t2 + HORA }) });
  const e3 = escribirSalidas(dir, { ...r3, estadoAnterior: e2 }, iso(t2 + HORA), { sql: false }).estado;
  assert.equal(readdirSync(dir).filter((f) => f.endsWith(".sql")).length, 0, "--sin-sql no escribe SQL");
  assert.deepEqual([...e3.carga_pendiente.disponibilidad].sort(), [1, 2, 3, 4, 5]);

  // Consolidado.
  const out = escribirCargaConsolidada(dir, e3, iso(t2 + 2 * HORA));
  const sql = sqlDe(dir);
  assert.deepEqual(filasDisp(sql).sort(), [1, 2, 3, 4, 5], "cada disponibilidad exactamente una vez");
  assert.equal(out.filas.disponibilidad, 5);
  assert.equal(out.filas.votos, 2);
  assert.match(sql, /\(1, 999, 7::numeric\)/);
  assert.match(sql, /\(3, 777, 7::numeric\)/);
  // Las fechas son las REALES de cada consulta, no la de la consolidación.
  assert.match(sql, new RegExp(`\\(1, 'movie', 'AR', [^\\n]*'${iso(AHORA)}'::timestamptz\\)`));
  assert.match(sql, new RegExp(`\\(5, 'movie', 'AR', [^\\n]*'${iso(t2 + HORA)}'::timestamptz\\)`));
  // No cambia el estado: lo pendiente se limpia recién al reconciliar con Producción.
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "ruleta-estado.json"), "utf8")).carga_pendiente.disponibilidad.length, 5);
  assert.ok(existsSync(out.manifiesto));
  // Una segunda consolidación no pisa la primera.
  const out2 = escribirCargaConsolidada(dir, e3, iso(t2 + 3 * HORA));
  assert.notDeepEqual(out2.escritos, out.escritos);
  assert.throws(() => escribirCargaConsolidada(dir, e3, iso(t2 + 3 * HORA)), /ya existe/);
});

test("1e · un dato completado por detalle en una tanda --sin-sql no se pierde del SQL final", async () => {
  const { escribirCargaConsolidada } = await import("./salidas.mjs");
  assert.equal(typeof escribirCargaConsolidada, "function");
  const dir = nuevoDir();
  const e0 = estadoBase(POOL, { dispHace: 5 * DIA });
  e0.titulos[4].runtime = null; // le falta la duración: enriquecer la completa
  const r = await ejecutar({ estado: e0, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg: CFG("e") });
  assert.deepEqual(r.diferencias.datosCompletados, [4]);
  const e1 = escribirSalidas(dir, { ...r, estadoAnterior: e0 }, iso(AHORA), { sql: false }).estado;
  escribirCargaConsolidada(dir, e1, iso(AHORA + HORA));
  assert.match(sqlDe(dir), /runtime = v\.runtime[\s\S]*\(4, 85, 1985, 500, 7::numeric\)/);
});

test("1f · reconciliar NO descarta disponibilidad pendiente que Producción todavía no tiene", async () => {
  const e0 = estadoBase(POOL, { dispHace: 60 * DIA });
  const r = await ejecutar({ estado: e0, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso({ ...POOL, 2: { ...POOL[2], providers: ["Netflix"] } })), cfg: CFG("p") });
  const dir = nuevoDir();
  const e1 = escribirSalidas(dir, { ...r, estadoAnterior: e0 }, iso(AHORA), { sql: false }).estado;
  // Foto de Producción ANTES de aplicar el SQL: las filas existen, viejas.
  const foto = {
    at: iso(AHORA + HORA),
    rt: Object.keys(POOL).map((id) => ({ id: Number(id), mt: "movie", excl: null })),
    ta: Object.entries(POOL).map(([id, m]) => ({ id: Number(id), mt: "movie", p: m.providers, at: iso(AHORA - 60 * DIA) })),
  };
  const { estado: sig } = reconciliarConProduccion(e1, foto, { ahoraIso: iso(AHORA + HORA) });
  assert.deepEqual([...(sig.carga_pendiente?.disponibilidad ?? [])].sort(), [1, 2, 3, 4, 5]);
  // Con el SQL aplicado (misma fecha y proveedores), sí se limpia.
  const aplicada = { ...foto, ta: Object.values(e1.titulos).map((t) => ({ id: t.tmdb_id, mt: "movie", p: t.providers, at: t.disp_at.replace("Z", "+00:00") })) };
  const { estado: sig2 } = reconciliarConProduccion(e1, aplicada, { ahoraIso: iso(AHORA + HORA) });
  assert.equal(sig2.carga_pendiente, undefined);
});

test("5 · los votos pendientes van SÓLO a vote_count/vote_average: nunca textos, contexto, exclusión, duración ni año", async () => {
  const { escribirCargaConsolidada } = await import("./salidas.mjs");
  const dir = nuevoDir();
  const e = estadoBase(POOL, { dispHace: 5 * DIA });
  e.metadatos_pendientes_sql = [1, 2, 3];
  escribirCargaConsolidada(dir, e, iso(AHORA));
  const sql = sqlDe(dir);
  assert.match(sql, /update roulette_titles rt set\s+vote_count = v\.vote_count, vote_average = v\.vote_average\s/);
  for (const col of ["razon", "advertencia", "atencion", "requiere_contexto", "excluido_motivo", "collection_name", "runtime", "year", "apto_chicos", "title"]) {
    assert.doesNotMatch(sql.replace(/^--.*$/gm, ""), new RegExp(`\\b${col}\\b`), col);
  }
  // Y si Producción ya tiene esos votos, reconciliar los da por cargados.
  const foto = {
    at: iso(AHORA), rt: Object.values(e.titulos).map((t) => ({ id: t.tmdb_id, mt: "movie", excl: null, vc: t.vote_count, va: t.vote_average })),
    ta: Object.values(e.titulos).map((t) => ({ id: t.tmdb_id, mt: "movie", p: t.providers, at: t.disp_at })),
  };
  assert.deepEqual(reconciliarConProduccion(e, foto, { ahoraIso: iso(AHORA) }).estado.metadatos_pendientes_sql, []);
  // Una foto vieja, sin votos, no prueba nada: siguen pendientes.
  const vieja = { ...foto, rt: foto.rt.map(({ vc, va, ...r }) => r) };
  assert.deepEqual(reconciliarConProduccion(e, vieja, { ahoraIso: iso(AHORA) }).estado.metadatos_pendientes_sql, [1, 2, 3]);
});

// 2026-12-03: roulette_titles.vote_average es numeric(3,1) (migración 002), así
// que Postgres guarda 8.207 como 8.2. Comparar exacto dejaba 1420 de los 2345
// votos aplicados como pendientes y el próximo --generar-sql los repetía.
test("5b · votos cargados en una columna numeric(3,1): se comparan con el redondeo de Postgres", () => {
  const e = estadoBase(POOL, { dispHace: 5 * DIA });
  const ids = Object.keys(e.titulos).map(Number).slice(0, 3);
  const va = [8.207, 7.95, 6.04];
  ids.forEach((id, i) => { e.titulos[id].vote_average = va[i]; });
  e.metadatos_pendientes_sql = [...ids];
  const foto = (vaProd) => ({
    at: iso(AHORA),
    rt: Object.values(e.titulos).map((t) => ({ id: t.tmdb_id, mt: "movie", excl: null, vc: t.vote_count, va: ids.includes(t.tmdb_id) ? vaProd[ids.indexOf(t.tmdb_id)] : t.vote_average })),
    ta: Object.values(e.titulos).map((t) => ({ id: t.tmdb_id, mt: "movie", p: t.providers, at: t.disp_at })),
  });
  // Lo que Postgres guarda: redondeo a un decimal, la mitad hacia arriba.
  assert.deepEqual(reconciliarConProduccion(e, foto([8.2, 8, 6]), { ahoraIso: iso(AHORA) }).estado.metadatos_pendientes_sql, []);
  // Un valor que NO es el redondeo sigue pendiente (no se afloja de más).
  assert.deepEqual(reconciliarConProduccion(e, foto([8.1, 8, 6]), { ahoraIso: iso(AHORA) }).estado.metadatos_pendientes_sql, [ids[0]]);
});

// ── 2. Disponibilidad de la reserva ────────────────────────────────────────

const RESERVA = {
  71: { title: "Sigue", year: 1995, runtime: 88, providers: ["Netflix"] },
  72: { title: "Se fue", year: 2003, runtime: 84, providers: ["HBO Max"] },
  73: { title: "Cambió", year: 2015, runtime: 130, providers: ["Disney Plus"] },
};
const AHORA_RES = { ...RESERVA, 72: { ...RESERVA[72], providers: ["Pluto TV"] }, 73: { ...RESERVA[73], providers: ["Netflix"] } };

test("2a · reproducción: la fase de disponibilidad sólo mira el pool, nunca la reserva", async () => {
  const e = estadoBase(POOL, { dispHace: 60 * DIA, reserva: RESERVA });
  const fake = tmdbFalso({ ...POOL, ...AHORA_RES });
  const r = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: cliente(fake), cfg: CFG("p") });
  assert.equal(r.completo, true);
  assert.ok(!fake.pedidos.some((p) => /\/movie\/7\d\//.test(p)), "la fase del pool no debe tocar la reserva");
  assert.equal(r.estado.reserva[72].providers_flatrate[0], "HBO Max", "la reserva queda con lo de octubre");
});

test("2b · la fase `reserva` refresca la reserva vencida, una vez por título, sin tocar el pool", async () => {
  const e = estadoBase(POOL, { dispHace: 60 * DIA, reserva: RESERVA });
  const fake = tmdbFalso({ ...POOL, ...AHORA_RES });
  const r = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: cliente(fake), cfg: CFG("r") });
  assert.equal(r.completo, true);
  assert.deepEqual(fake.pedidos.map((p) => p.split("?")[0]).sort(), ["/3/movie/71/watch/providers", "/3/movie/72/watch/providers", "/3/movie/73/watch/providers"]);
  assert.deepEqual(r.estado.reserva[72].providers_flatrate, ["Pluto TV"]);
  assert.deepEqual(r.estado.reserva[73].providers_flatrate, ["Netflix"]);
  assert.equal(r.estado.reserva[71].disp_at, iso(AHORA));
  assert.deepEqual(r.estado.titulos, e.titulos, "el pool no cambia");
  assert.equal(r.diferencias.reserva.sinFlatrateYump.length, 1);
  // Una segunda corrida el mismo día no pide nada: la reserva quedó vigente.
  const fake2 = tmdbFalso({ ...POOL, ...AHORA_RES });
  await ejecutar({ estado: r.estado, diario: diarioEnMemoria(), cliente: cliente(fake2), cfg: CFG("r") });
  assert.equal(fake2.pedidos.length, 0);
});

test("2c · una corrida de reserva cortada no altera pool ni reserva y se retoma sin repetir", async () => {
  const dir = nuevoDir();
  const e = estadoBase(POOL, { dispHace: 60 * DIA, reserva: RESERVA });
  const copia = structuredClone(e);
  const fake1 = tmdbFalso({ ...POOL, ...AHORA_RES });
  const r1 = await ejecutar({ estado: e, diario: crearDiario(dir), cliente: cliente(fake1, { presupuesto: 2 }), cfg: CFG("r") });
  assert.equal(r1.completo, false);
  assert.equal(r1.estado, undefined, "una corrida cortada no produce estado");
  assert.deepEqual(e, copia, "ni el pool ni la reserva originales cambian");
  const fake2 = tmdbFalso({ ...POOL, ...AHORA_RES });
  const r2 = await ejecutar({ estado: e, diario: crearDiario(dir, leerDiario(dir)), cliente: cliente(fake2), cfg: CFG("r") });
  assert.equal(r2.completo, true);
  assert.equal(fake1.pedidos.length + fake2.pedidos.length, 3);
});

// Hallado tras la fase chip real (2026-12-02): "Diferencias" sólo mostraba la
// disponibilidad del pool; lo refrescado de la reserva y del chip no aparecía.
test("2f · el informe de la fase `reserva` desglosa iguales, ganadas, perdidas, cambiadas, sin plataforma e inexistentes", async () => {
  const { informeMarkdown } = await import("./salidas.mjs");
  const R = (title, providers) => ({ title, year: 2001, runtime: 100, providers });
  const reserva = {
    901: R("Igual", ["Netflix"]), 902: R("Gana", ["Netflix"]), 903: R("Pierde", ["Netflix", "HBO Max"]),
    904: R("Cambia", ["Netflix"]), 905: R("Se queda sin nada", ["Disney Plus"]), 906: R("Ya no existe", ["Netflix"]),
  };
  const ahora = {
    901: { providers: ["Netflix"] }, 902: { providers: ["Netflix", "Amazon Prime Video"] }, 903: { providers: ["Netflix"] },
    904: { providers: ["HBO Max"] }, 905: { providers: [] },
    // 906 no está: TMDB responde 404.
  };
  const e = estadoBase(POOL, { dispHace: 5 * DIA, reserva });
  const r = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso({ ...POOL, ...ahora })), cfg: CFG("r") });
  assert.equal(r.completo, true);
  const p = r.diferencias.plataformasReserva;
  assert.equal(p.consultadas, 6);
  assert.equal(p.iguales, 1);
  assert.deepEqual(p.ganaron.map((f) => f.tmdb_id), [902]);
  assert.deepEqual(p.perdieron.map((f) => f.tmdb_id), [903, 905, 906]);
  assert.deepEqual(p.cambiaron.map((f) => f.tmdb_id), [904]);
  assert.deepEqual(p.sinNingunaPlataforma, [905, 906]);
  assert.deepEqual(p.inexistentes, [906]);
  assert.deepEqual(p.sumadas, { "Amazon Prime Video": 1, "HBO Max": 1 });
  assert.deepEqual(p.perdidas, { "Disney Plus": 1, "HBO Max": 1, Netflix: 2 });
  const md = informeMarkdown({ modo: "ejecucion", fecha: "2026-12-02", completo: true, metricas: { porOperacion: {} }, diferencias: r.diferencias, archivos: [] });
  for (const [rotulo, n] of [["Consultadas", 6], ["Iguales", 1], ["Ganaron plataformas", 1], ["Perdieron plataformas", 3],
    ["Cambiaron", 1], ["Quedaron sin ninguna plataforma", 2], ["Inexistentes en TMDB", 1]]) {
    assert.match(md, new RegExp(`## Disponibilidad de la reserva[\\s\\S]*\\| ${rotulo}[^|]*\\| ${n} \\|`), `${rotulo} = ${n}`);
  }
  assert.match(md, /Plataformas sumadas[^\n]*Amazon Prime Video 1/);
  assert.match(md, /Plataformas perdidas[^\n]*Netflix 2/);
});

test("2d · lo que perdió el flatrate de Yump no va a Claude ni se promueve; lo vencido tampoco", async () => {
  const { reservaParaTextos } = await import("./reserva.mjs");
  const e = estadoBase(POOL, { dispHace: 60 * DIA, reserva: RESERVA });
  // Sin refrescar: todo vencido → nada sale para Claude.
  const antes = reservaParaTextos(e, { ahoraMs: AHORA, ttlDispDias: 30 });
  assert.deepEqual(antes.ids, []);
  assert.equal(antes.omitidos.dispVencida, 3);
  // Refrescada: sólo las que siguen con flatrate de Yump.
  const r = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso({ ...POOL, ...AHORA_RES })), cfg: CFG("r") });
  const despues = reservaParaTextos(r.estado, { ahoraMs: AHORA, ttlDispDias: 30 });
  assert.deepEqual(despues.ids.sort(), [71, 73]);
  assert.equal(despues.omitidos.noServible["sin-flatrate-yump"], 1);
  assert.deepEqual(despues.titulos.map((t) => t.tmdb_id).sort(), [71, 73], "generate-copy recibe los datos frescos");
});

test("2e · la selección no promueve desde la reserva un título con disponibilidad vencida", async () => {
  const e = estadoBase(POOL, { dispHace: 5 * DIA, reserva: RESERVA });
  const cuotas = { total: 2, cortaMin: 0, decadas: { "<1980": 1, "1980s": 1, "1990s": 1, "2000s": 1, "2010s": 1, "2020s": 1 } };
  const cfg = CFG("e", { seleccion: { cola: [], cuotas } });
  const r = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg });
  assert.deepEqual(r.diferencias.incorporados, [], "con la reserva de octubre no se promueve nada");
  assert.equal(r.progreso.enriquecer.reservaVencida, 3);
  // Con la reserva refrescada, sí (y sólo lo que sigue en Yump).
  const fresca = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso({ ...POOL, ...AHORA_RES })), cfg: CFG("r") });
  const r2 = await ejecutar({ estado: fresca.estado, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso(POOL)), cfg });
  assert.deepEqual(r2.diferencias.incorporados.map((i) => i.tmdb_id).sort(), [71, 73]);
});

test("3 · pipeline: una supresión activa cuenta como 'sin plataforma' si era la única de Yump", () => {
  // 241 = Asesinos natos, suprimida en Disney+ AR desde el 2026-09-20.
  const base = { tmdb_id: 241, title: "x", overview: "x", runtime: 118, year: 1994, genres: ["Crimen"], original_language: "en" };
  assert.equal(motivoNoServible({ ...base, providers_flatrate: ["Disney Plus"] }), "sin-flatrate-yump");
  assert.equal(motivoNoServible({ ...base, providers_flatrate: ["Disney Plus", "Netflix"] }), null);
  // El mismo dato en un título NO suprimido sigue sirviendo.
  assert.equal(motivoNoServible({ ...base, tmdb_id: 242, providers_flatrate: ["Disney Plus"] }), null);
});

// ── 4. Chip "Mágica Navidad" ───────────────────────────────────────────────

test("4 · la fase `chip` refresca sólo las filas exclusivas del chip, reanudable, y van al SQL consolidado", async () => {
  const { escribirCargaConsolidada } = await import("./salidas.mjs");
  const { idsExclusivosDeFoto } = await import("./chip.mjs");
  const foto = {
    at: iso(AHORA), rt: [{ id: 1, mt: "movie" }, { id: 2, mt: "movie" }],
    ta: [{ id: 1, mt: "movie" }, { id: 2, mt: "movie" }, { id: 801, mt: "movie" }, { id: 802, mt: "movie" }, { id: 803, mt: "movie" }],
  };
  const ids = idsExclusivosDeFoto(foto);
  assert.deepEqual(ids, [801, 802, 803]);
  const CHIP = { 801: { providers: ["Netflix"] }, 802: { providers: [] }, 803: { providers: [], ads: ["Pluto TV"] } };
  const dir = nuevoDir();
  const e = estadoBase(POOL, { dispHace: 5 * DIA });
  const fake1 = tmdbFalso(CHIP);
  const r1 = await ejecutar({ estado: e, diario: crearDiario(dir), cliente: cliente(fake1, { presupuesto: 1 }), cfg: CFG("c", { chipIds: ids }) });
  assert.equal(r1.completo, false);
  const fake2 = tmdbFalso(CHIP);
  const r2 = await ejecutar({ estado: e, diario: crearDiario(dir, leerDiario(dir)), cliente: cliente(fake2), cfg: CFG("c", { chipIds: ids }) });
  assert.equal(r2.completo, true);
  assert.equal(fake1.pedidos.length + fake2.pedidos.length, 3, "una consulta por fila, sin repetir");
  assert.ok(!fake2.pedidos.some((p) => /\/movie\/[12]\//.test(p)), "no toca el pool");
  assert.deepEqual(r2.estado.chip_disponibilidad[803].providers, ["Pluto TV"]);
  const e2 = escribirSalidas(dir, { ...r2, estadoAnterior: e }, iso(AHORA), { sql: false }).estado;
  assert.deepEqual(e2.carga_pendiente.chip, [801, 802, 803]);
  escribirCargaConsolidada(dir, e2, iso(AHORA + HORA));
  const sql = sqlDe(dir);
  assert.deepEqual(filasDisp(sql).sort(), [801, 802, 803]);
  assert.doesNotMatch(sql, /insert into roulette_titles/, "el chip no agrega títulos a la ruleta");
});

// Hallado al correr la fase chip real (2026-12-02): terminada la corrida, el
// diario se borra y el plan volvía a prever las 99 consultas. Repetir el
// comando las gastaba de nuevo. Como la reserva, el chip refresca sólo lo vencido.
test("4c · el informe de la fase `chip` desglosa los cambios contra el dato anterior", async () => {
  const { informeMarkdown } = await import("./salidas.mjs");
  const e = estadoBase(POOL, { dispHace: 5 * DIA });
  // Dato anterior del chip (corrida previa, vencida) para 801; 802 no tiene.
  e.chip_disponibilidad = { 801: { providers: ["Netflix"], at: iso(AHORA - 40 * DIA), existe: true } };
  const r = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: cliente(tmdbFalso({ ...POOL, 801: { providers: [] }, 802: { providers: ["MUBI"] } })), cfg: CFG("c", { chipIds: [801, 802] }) });
  const p = r.diferencias.plataformasChip;
  assert.equal(p.consultadas, 2);
  assert.equal(p.sinDatoPrevio, 1);
  assert.deepEqual(p.perdieron.map((f) => f.tmdb_id), [801]);
  assert.deepEqual(p.sinNingunaPlataforma, [801]);
  const md = informeMarkdown({ modo: "ejecucion", fecha: "2026-12-02", completo: true, metricas: { porOperacion: {} }, diferencias: r.diferencias, archivos: [] });
  assert.match(md, /## Disponibilidad del chip[\s\S]*\| Sin dato anterior[^|]*\| 1 \|/);
});

test("4b · una fase `chip` ya completa no vuelve a consultar lo que tiene fresco", async () => {
  const { planificar } = await import("./nucleo.mjs");
  const ids = [801, 802];
  const CHIP = { 801: { providers: ["Netflix"] }, 802: { providers: [] } };
  const e = estadoBase(POOL, { dispHace: 5 * DIA });
  const fake1 = tmdbFalso(CHIP);
  const r1 = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: cliente(fake1), cfg: CFG("c", { chipIds: ids }) });
  assert.equal(r1.completo, true);
  assert.equal(fake1.pedidos.length, 2);
  // Otra corrida al rato, con diario nuevo (el anterior se borró al terminar).
  const cfgDespues = CFG("c", { chipIds: ids, ahoraMs: AHORA + HORA });
  assert.equal(planificar(r1.estado, new Map(), cfgDespues).llamadas.porOperacion["disponibilidad-chip"], 0, "el plan no prevé consultas repetidas");
  const fake2 = tmdbFalso(CHIP);
  const r2 = await ejecutar({ estado: r1.estado, diario: diarioEnMemoria(), cliente: cliente(fake2), cfg: cfgDespues });
  assert.equal(r2.completo, true);
  assert.equal(fake2.pedidos.length, 0, "cero llamadas: todo está fresco");
  // Vencido el TTL, sí se vuelve a consultar.
  const cfgVencido = CFG("c", { chipIds: ids, ahoraMs: AHORA + 31 * DIA });
  assert.equal(planificar(r1.estado, new Map(), cfgVencido).llamadas.porOperacion["disponibilidad-chip"], 2);
});

// ── 6. Revisión mensual del issue #24 ──────────────────────────────────────

test("6 · la revisión de plataformas reutiliza el refresco: sólo candidatos, cero llamadas, ninguna supresión cambia", async () => {
  const { armarRevision, planillaMarkdown } = await import("./revision-plataformas.mjs");
  const { SUPRESIONES } = await import("../../lib/supresiones-disponibilidad.ts");
  const antes = JSON.stringify(SUPRESIONES);
  const pool = {
    241: { title: "Asesinos natos", year: 1994, runtime: 118, providers: ["Disney Plus"] },      // suprimida, TMDB insiste
    2118: { title: "L.A. Confidential", year: 1997, runtime: 138, providers: ["Paramount Plus"] }, // suprimida, TMDB ya corrigió
    11: { title: "Nueva en Disney", year: 2010, runtime: 100, providers: ["Disney Plus"] },
    12: { title: "Disney y Netflix", year: 2011, runtime: 100, providers: ["Disney Plus", "Netflix"] },
    13: { title: "Sólo Netflix", year: 2012, runtime: 100, providers: ["Netflix"] },
  };
  const e = estadoBase(pool, { dispHace: 0 });
  const foto = { at: iso(AHORA - DIA), rt: [], ta: [
    { id: 241, mt: "movie", p: ["Disney Plus"] }, { id: 2118, mt: "movie", p: ["Disney Plus", "Paramount Plus"] },
    { id: 11, mt: "movie", p: [] }, { id: 12, mt: "movie", p: ["Disney Plus", "Netflix"] }, { id: 13, mt: "movie", p: ["Netflix"] },
  ] };
  const r = armarRevision(e, foto, SUPRESIONES, { ahoraMs: AHORA, muestra: 10, controles: 5 });
  const s = (id) => r.supresiones.find((x) => x.id === id);
  assert.equal(r.supresiones.length, 28);
  assert.equal(s(241).tmdbHoy, "sigue afirmándolo");
  assert.equal(s(2118).tmdbHoy, "ya no lo afirma");
  assert.equal(s(949).tmdbHoy, "sin dato fresco", "fuera del pool: no se inventa el dato ni se consulta");
  assert.deepEqual(r.sumaronDesdeLaFoto.map((f) => f.id), [11]);
  assert.deepEqual(r.muestra.map((f) => f.id), [12], "los suprimidos no entran a la muestra");
  assert.deepEqual(r.controles.n.map((f) => f.id), [13]);
  assert.equal(r.advertencia, null);
  const md = planillaMarkdown(r);
  assert.match(md, /Ninguna supresión se agrega ni se quita desde acá/);
  assert.match(md, /JustWatch: sólo medición/);
  assert.equal(JSON.stringify(SUPRESIONES), antes, "el registro no cambia");
  // Con el refresco incompleto, lo avisa en vez de callar.
  const viejo = estadoBase(pool, { dispHace: 60 * DIA });
  assert.match(armarRevision(viejo, foto, SUPRESIONES, { ahoraMs: AHORA }).advertencia, /5 títulos del pool tienen disponibilidad vencida/);
});

test("6b · el script de revisión no consulta la red ni escribe en lib/", () => {
  const src = readFileSync(new URL("./revision-plataformas.mjs", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(src, /\bfetch\(|crearClienteTmdb|createClient|from\s+["'][^"']*(supabase|cliente-tmdb)/i);
  assert.doesNotMatch(src, /writeFileSync\([^)]*lib\//);
});
