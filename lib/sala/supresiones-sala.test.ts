// Yumpeá y las supresiones de disponibilidad (issue #24).
//
// La sala no tiene un filtro propio: `sala_candidatos` elige por el dato crudo
// de `title_availability` (lo que dice TMDB) y la decisión final la toma
// `elegirCards` con `card.platforms`, que viene de `cardsByIds` → `titleCard` →
// el resolvedor central, donde se aplica `suprimirPlataformas`. Este test fija
// las dos mitades para las 8 supresiones del 2026-12-03: el cableado (la sala
// enriquece con `cardsByIds`, no con plataformas crudas) y el efecto (una
// película suprimida sin otra plataforma de la unión no entra; con otra, sí).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { elegirCards } from "./preparacion-nucleo.ts";
import { SUPRESIONES, suprimirPlataformas } from "../supresiones-disponibilidad.ts";
import type { PlatformCode, UITitle } from "../types";
import type { Candidata } from "./tipos.ts";

const IDS_2026_12_03 = [329, 330, 331, 135397, 8839, 328111, 412117, 419430];

const candidata = (id: number): Candidata => ({ tmdb_id: id, runtime: 110, razon: "r", advertencia: null, year: 2000, genres: [] });
// La card tal como la deja el resolvedor: la plataforma cruda de TMDB menos las suprimidas.
const card = (id: number, crudas: PlatformCode[]): UITitle =>
  ({ id, type: "movie", title: `t${id}`, year: 2000, poster: null, genres: [], platforms: suprimirPlataformas(`movie:${id}`, "AR", crudas) }) as unknown as UITitle;

test("la sala enriquece con cardsByIds (plataformas ya resueltas), no con el dato crudo", () => {
  const src = fs.readFileSync(path.join(process.cwd(), "lib/sala/preparar.ts"), "utf8");
  assert.match(src, /import \{ cardsByIds \} from "\.\.\/enrich"/);
  assert.match(src, /cards: cardsByIds,/);
});

test("las 8 del 2026-12-03 están activas en Disney+ AR", () => {
  for (const id of IDS_2026_12_03) {
    assert.ok(SUPRESIONES.some((s) => s.activa && s.clave === `movie:${id}` && s.plataforma === "d" && s.region === "AR"), `${id}`);
  }
});

test("una sala sólo con Disney+ no recibe ninguna de las 8 aunque TMDB diga Disney+", () => {
  const cands = IDS_2026_12_03.map(candidata);
  const mapa = new Map(IDS_2026_12_03.map((id) => [id, card(id, ["d"])]));
  const sel = elegirCards(cands, mapa, ["d"], 5);
  assert.equal(sel.validas, 0);
  assert.deepEqual(sel.cards, []);
});

test("con otra plataforma de la unión siguen entrando, mostrando sólo esa", () => {
  const cands = IDS_2026_12_03.map(candidata);
  const mapa = new Map(IDS_2026_12_03.map((id) => [id, card(id, ["d", "p"])]));
  const sel = elegirCards(cands, mapa, ["d", "p"], 5);
  assert.equal(sel.validas, 8);
  for (const c of sel.cards) assert.deepEqual(c.platforms, ["p"], `${c.tmdb_id} no debe mostrar Disney+`);
});
