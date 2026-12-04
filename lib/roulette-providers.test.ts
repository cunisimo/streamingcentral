// Mapa de nombres de plataforma de la ruleta: los excluidos deliberados no se
// interpretan como plataformas y el conjunto soportado no cambia sin querer.
// (Se lee el fuente: el módulo importa sin extensión y no carga en node --test.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const src = readFileSync(resolve(import.meta.dirname, "roulette-providers.ts"), "utf8");
const bloque = (desde: string, hasta: string) => {
  const i = src.indexOf(desde);
  return [...src.slice(i, src.indexOf(hasta, i)).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
};
const soportados = new Set(bloque("const NOMBRES: Record", "};"));
const excluidos = bloque("export const NOMBRES_EXCLUIDOS", "];");

test("ningún nombre excluido se interpreta como plataforma válida", () => {
  assert.ok(excluidos.length >= 26);
  for (const n of excluidos) assert.ok(!soportados.has(n), n);
});

test("los cuatro channels de Amazon del 2026-10-08 están excluidos explícitamente", () => {
  for (const n of ["Looke Amazon Channel", "Lionsgate+ Amazon Channel", "Filmelier Plus Amazon Channel", "Cindie Amazon Channel"]) {
    assert.ok(excluidos.includes(n), n);
  }
});

test("sin ambigüedad: ningún nombre está a la vez soportado y excluido, ni repetido", () => {
  assert.equal(new Set(excluidos).size, excluidos.length);
  assert.deepEqual(excluidos.filter((n) => soportados.has(n)), []);
});

test("las plataformas soportadas no cambian", () => {
  assert.deepEqual([...soportados].sort(), [
    "Amazon Prime Video", "Apple TV", "Apple TV Amazon Channel", "Claro video", "Crunchyroll",
    "Crunchyroll Amazon Channel", "DIRECTV GO", "Disney Plus", "HBO Max", "MUBI", "MUBI Amazon Channel",
    "MovistarTV", "Netflix", "OnDemandKorea", "Paramount Plus", "Paramount+ Amazon Channel",
    "Universal+ Amazon Channel", "VIX ", "ViX Premium Amazon Channel",
  ].sort());
});

// 2026-12-03: la foto posterior a la carga consolidada trajo cuatro nombres
// nuevos de servicios que Yump no ofrece (JustWatch TV Beta 40 títulos,
// Diamond Films Plus Amazon Channel 37, Tencent Video 11, Univer Video 2).
const NUEVOS_2026_12_03 = ["JustWatch TV Beta", "Diamond Films Plus Amazon Channel", "Tencent Video", "Univer Video"];

test("los cuatro nombres del 2026-12-03 están excluidos explícitamente y no son soportados", () => {
  for (const n of NUEVOS_2026_12_03) {
    assert.ok(excluidos.includes(n), n);
    assert.ok(!soportados.has(n), n);
  }
});

test("Magellan TV (2026-12-04) está excluido, no es soportado y no tapa a MovistarTV", async () => {
  assert.ok(excluidos.includes("Magellan TV"));
  assert.ok(!soportados.has("Magellan TV"));
  // Mismo mapeo inverso que codigosDeNombresRuleta (otro test exige que coincidan).
  const { NOMBRES_POR_CODIGO, flatrateYumpEfectivo } = await import("../scripts/ruleta/seleccion.mjs");
  const codigos = (nombres: string[]) => Object.entries(NOMBRES_POR_CODIGO as Record<string, string[]>)
    .filter(([, lista]) => lista.some((n) => nombres.includes(n))).map(([c]) => c);
  assert.deepEqual(codigos(["Magellan TV"]), []);
  // Un mentiroso honesto (262481): servible por MovistarTV, no por Magellan TV.
  assert.deepEqual(codigos(["MovistarTV", "Curiosity Stream", "Magellan TV"]), ["mv"]);
  const t = { tmdb_id: 262481, media_type: "movie", providers_flatrate: ["MovistarTV", "Curiosity Stream", "Magellan TV"] };
  assert.deepEqual(flatrateYumpEfectivo(t), ["MovistarTV"]);
  assert.deepEqual(flatrateYumpEfectivo({ ...t, providers_flatrate: ["Magellan TV"] }), []);
});

test("ningún nombre soportado se repite (ni dentro de un código ni entre códigos)", () => {
  // Sin comentarios: ahí se citan nombres ("Apple TV", "VIX ") para explicarlos.
  const i = src.indexOf("const NOMBRES: Record");
  const cuerpo = src.slice(i, src.indexOf("};", i)).replace(/\/\/.*$/gm, "");
  const crudos = [...cuerpo.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(crudos.length >= 19);
  assert.equal(new Set(crudos).size, crudos.length, `repetidos: ${crudos.filter((n, i) => crudos.indexOf(n) !== i)}`);
});

test("ningún excluido produce un código con el mapeo inverso (comparación exacta, como codigosDeNombresRuleta)", async () => {
  const { NOMBRES_POR_CODIGO } = await import("../scripts/ruleta/seleccion.mjs");
  const codigos = (nombres: string[]) => Object.entries(NOMBRES_POR_CODIGO as Record<string, string[]>)
    .filter(([, lista]) => lista.some((n) => nombres.includes(n))).map(([c]) => c);
  for (const n of excluidos) assert.deepEqual(codigos([n]), [], n);
  assert.deepEqual(codigos(NUEVOS_2026_12_03), []);
  // Un parecido de nombre no basta: "JustWatch TV Beta" no es "JustWatch TV", y ninguno de los dos es Yump.
  assert.deepEqual(codigos(["JustWatch TV Beta", "Netflix"]), ["n"]);
});
