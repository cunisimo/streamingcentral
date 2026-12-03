// Informe de la fase de disponibilidad del POOL (02/12/2026, después de la
// primera tanda de 1000). El informe de esa tanda sólo decía "cambiada 442 /
// sin plataforma 49": no desglosaba, el estado no guardaba el 404 (sólo lo
// tenía el diario, que se borra al terminar) y por lo tanto no se podía
// reconstruir. Además, colecciones-ruleta.json se reescribía sin respaldo en
// cada tanda aunque sólo cambiara `actualizado_at`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ejecutar } from "./pipeline.mjs";
import { diarioEnMemoria, crearDiario, leerDiario } from "./estado.mjs";
import { escribirSalidas, informeMarkdown } from "./salidas.mjs";
import { AHORA, DIA, HORA, iso, tmdbFalso, cliente, estadoBase, CFG } from "./fixtures-prueba.mjs";

const P = (title, providers) => ({ title, year: 2001, runtime: 100, providers });
const POOL = {
  11: P("Igual", ["Netflix"]), 12: P("Gana", ["Netflix"]), 13: P("Pierde", ["Netflix", "HBO Max"]),
  14: P("Cambia", ["Netflix"]), 15: P("Se queda sin nada", ["Disney Plus"]), 16: P("Ya no existe", ["Netflix"]),
};
const AHORA_TMDB = {
  11: { providers: ["Netflix"] }, 12: { providers: ["Netflix", "Amazon Prime Video"] }, 13: { providers: ["Netflix"] },
  14: { providers: ["HBO Max"] }, 15: { providers: [] },
  // 16 no está: TMDB responde 404.
};
const nuevoDir = () => mkdtempSync(join(tmpdir(), "ruleta-pool-"));
const md = (diferencias) => informeMarkdown({ modo: "ejecucion", fecha: "2026-12-02", completo: true, metricas: { porOperacion: {} }, diferencias, archivos: [] });

async function tanda() {
  const e = estadoBase(POOL, { dispHace: 60 * DIA });
  const c = cliente(tmdbFalso(AHORA_TMDB));
  const r = await ejecutar({ estado: e, diario: diarioEnMemoria(), cliente: c, cfg: CFG("p") });
  assert.equal(r.completo, true);
  return { e, r, c };
}

test("7a · el informe del pool desglosa iguales, ganaron, perdieron, cambiaron, sin plataforma e inexistentes", async () => {
  const { r } = await tanda();
  const p = r.diferencias.plataformasPool;
  assert.ok(p, "falta el desglose del pool");
  assert.equal(p.consultadas, 6);
  assert.equal(p.iguales, 1);
  assert.deepEqual(p.ganaron.map((f) => f.tmdb_id), [12]);
  assert.deepEqual(p.perdieron.map((f) => f.tmdb_id), [13, 15, 16]);
  assert.deepEqual(p.cambiaron.map((f) => f.tmdb_id), [14]);
  assert.deepEqual(p.sinNingunaPlataforma, [15, 16]);
  assert.deepEqual(p.inexistentes, [16]);
  assert.deepEqual(p.sumadas, { "Amazon Prime Video": 1, "HBO Max": 1 });
  assert.deepEqual(p.perdidas, { "Disney Plus": 1, "HBO Max": 1, Netflix: 2 });
  const texto = md(r.diferencias);
  for (const [rotulo, n] of [["Consultadas", 6], ["Iguales", 1], ["Ganaron plataformas", 1], ["Perdieron plataformas", 3],
    ["Cambiaron", 1], ["Quedaron sin ninguna plataforma", 2], ["Inexistentes en TMDB", 1]]) {
    assert.match(texto, new RegExp(`## Disponibilidad del pool[\\s\\S]*\\| ${rotulo}[^|]*\\| ${n} \\|`), `${rotulo} = ${n}`);
  }
  assert.match(texto, /## Disponibilidad del pool[\s\S]*Plataformas perdidas[^\n]*Netflix 2/);
});

test("7b · el estado conserva explícitamente el 404 (inexistente) y el dato anterior de cada título consultado", async () => {
  const { r, e } = await tanda();
  const t16 = r.estado.titulos[16].disp_registro;
  const t11 = r.estado.titulos[11].disp_registro;
  assert.equal(t16?.existe, false, "el 404 tiene que quedar en el estado");
  assert.equal(t11?.existe, true);
  assert.deepEqual(r.estado.titulos[13].disp_registro.anterior, { providers: ["Netflix", "HBO Max"], at: e.titulos[13].disp_at });
  assert.equal(t11.tanda, iso(AHORA));
  // El registro es interno: no viaja al pool legado.
  const dir = nuevoDir();
  escribirSalidas(dir, { ...r, estadoAnterior: e }, iso(AHORA), { sql: false });
  const pool = JSON.parse(readFileSync(join(dir, "pool-ruleta.json"), "utf8"));
  assert.ok(pool.titles.every((t) => !("disp_registro" in t)));
});

test("7c · el informe de una tanda se reconstruye entero desde el estado escrito, sin diario", async () => {
  const { tandasPool, informeTandaPool } = await import("./salidas.mjs");
  const { r, e } = await tanda();
  const dir = nuevoDir();
  escribirSalidas(dir, { ...r, estadoAnterior: e }, iso(AHORA), { sql: false });
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith(".jsonl")), [], "no queda diario");
  const leido = JSON.parse(readFileSync(join(dir, "ruleta-estado.json"), "utf8"));
  assert.deepEqual(tandasPool(leido), [{ tanda: iso(AHORA), titulos: 6 }]);
  assert.deepEqual(informeTandaPool(leido, iso(AHORA)), r.diferencias.plataformasPool);
});

test("7d · el desglose cuenta exactamente tantos títulos como consultas exitosas, también al retomar", async () => {
  const { r, c } = await tanda();
  const p = r.diferencias.plataformasPool;
  const exitos = c.metricas().porOperacion.disponibilidad.exitos;
  assert.equal(p.consultadas, exitos);
  assert.equal(p.iguales + p.ganaron.length + p.perdieron.length + p.cambiaron.length + p.sinDatoPrevio, p.consultadas);

  // Corte por presupuesto y reanudación: suma exactamente lo consultado entre las dos.
  const dir = nuevoDir();
  const e0 = estadoBase(POOL, { dispHace: 60 * DIA });
  const t = AHORA + HORA;
  const c1 = cliente(tmdbFalso(AHORA_TMDB), { presupuesto: 2 });
  const r1 = await ejecutar({ estado: e0, diario: crearDiario(dir), cliente: c1, cfg: CFG("p", { ahoraMs: t }) });
  assert.equal(r1.completo, false);
  const c2 = cliente(tmdbFalso(AHORA_TMDB));
  const r2 = await ejecutar({ estado: e0, diario: crearDiario(dir, leerDiario(dir)), cliente: c2, cfg: CFG("p", { ahoraMs: t }) });
  assert.equal(r2.completo, true);
  const exitosTotales = c1.metricas().porOperacion.disponibilidad.exitos + c2.metricas().porOperacion.disponibilidad.exitos;
  assert.equal(exitosTotales, 6);
  assert.equal(r2.diferencias.plataformasPool.consultadas, exitosTotales);
  assert.deepEqual(r2.diferencias.plataformasPool.inexistentes, [16], "el 404 retomado del diario también se conserva");
});

test("7e · colecciones-ruleta.json no se reescribe si no cambió nada; si cambia, queda respaldo", async () => {
  const { r, e } = await tanda();
  const dir = nuevoDir();
  const ruta = join(dir, "colecciones-ruleta.json");
  const original = JSON.stringify({ fetched_at: "X", actualizado_at: "Y", total: 0, rows: [] });
  writeFileSync(ruta, original);
  const out = escribirSalidas(dir, { ...r, estadoAnterior: e }, iso(AHORA), { sql: false });
  assert.equal(readFileSync(ruta, "utf8"), original, "una tanda de disponibilidad no cambia colecciones");
  assert.ok(!out.escritos.includes(ruta));

  // Con un incorporado de verdad: se agrega la fila y el anterior queda respaldado.
  const dir2 = nuevoDir();
  const ruta2 = join(dir2, "colecciones-ruleta.json");
  writeFileSync(ruta2, original);
  const dif = { ...r.diferencias, incorporados: [{ tmdb_id: 11, title: "Igual" }] };
  const out2 = escribirSalidas(dir2, { ...r, diferencias: dif, estadoAnterior: e }, iso(AHORA + DIA), { sql: false });
  const nuevo = JSON.parse(readFileSync(ruta2, "utf8"));
  assert.deepEqual(nuevo.rows.map((x) => x.tmdb_id), [11]);
  const respaldos = readdirSync(dir2).filter((f) => f.startsWith("colecciones-ruleta.antes-"));
  assert.equal(respaldos.length, 1);
  assert.equal(readFileSync(join(dir2, respaldos[0]), "utf8"), original);
  assert.ok(out2.escritos.includes(join(dir2, respaldos[0])));
});
