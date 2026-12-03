// Supresiones en "No sé qué ver" (issue #24, diciembre de 2026).
//
// EL DEFECTO. `get_roulette_picks` elige por `title_availability.providers`,
// que guarda lo que dice TMDB: para 241 (Asesinos natos) eso es
// ["Disney Plus"] — foto de Producción del 2026-12-02 — aunque el dueño
// verificó el 2026-09-20 que en Disney+ AR no está. La supresión central
// (lib/supresiones-disponibilidad.ts) se aplica al armar la TARJETA
// (cardsByIds → resolverDisponibilidad), pero nada en lib/roulette.ts volvía a
// filtrar: a quien sólo tiene Disney+ se le servía igual, con una tarjeta sin
// ninguna plataforma.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TANDA, TOPE_RPC, MAX_VUELTAS, limiteRpc, filasDeLaTanda, armarTanda, type FilaRpc } from "./roulette-tanda.ts";
import { SUPRESIONES } from "./supresiones-disponibilidad.ts";
import type { PlatformCode } from "./types";

// El mismo mapa que lib/roulette-providers.ts (ese módulo no carga en
// node --test); seleccion.test.mjs ya ata los nombres a ese archivo.
const NOMBRES: Partial<Record<PlatformCode, string[]>> = {
  n: ["Netflix"], d: ["Disney Plus"], m: ["HBO Max"], p: ["Amazon Prime Video"],
};
const codigosDe = (nombres: string[]) =>
  (Object.entries(NOMBRES) as [PlatformCode, string[]][]).filter(([, l]) => l.some((x) => nombres.includes(x))).map(([c]) => c);
const nombresDe = (codes: PlatformCode[]) => codes.flatMap((c) => NOMBRES[c] ?? []);

const fila = (id: number, providers: string[]): FilaRpc => ({
  tmdb_id: id, media_type: "movie", razon: "r", advertencia: "p", atencion: "alta", runtime: 118, providers,
});
// La condición de la RPC (010_ruleta_exclusiones.sql): `ta.providers && p_providers`.
const laRpcLaElige = (f: FilaRpc, elegidas: PlatformCode[]) => (f.providers ?? []).some((p) => nombresDe(elegidas).includes(p));

const SUPRIMIDAS = SUPRESIONES.filter((s) => s.activa && s.plataforma === "d").map((s) => Number(s.clave.slice(6)));

test("reproducción: la RPC elige 241 por Disney+ aunque la supresión esté activa, y la tanda no debe servirlo", () => {
  const asesinos = fila(241, ["Disney Plus"]); // foto de Producción 2026-12-02
  assert.ok(SUPRIMIDAS.includes(241), "241 sigue suprimida en Disney+");
  assert.ok(laRpcLaElige(asesinos, ["d"]), "la RPC lo elige: el dato crudo dice Disney Plus");
  const tanda = filasDeLaTanda([asesinos, fila(1, ["Disney Plus"])], ["d"], codigosDe);
  assert.deepEqual(tanda.map((f) => f.tmdb_id), [1], "un suprimido sin otra plataforma elegida no se sirve");
});

test("si después de suprimir queda OTRA plataforma elegida, se sirve", () => {
  const conNetflix = fila(241, ["Disney Plus", "Netflix"]);
  assert.deepEqual(filasDeLaTanda([conNetflix], ["d", "n"], codigosDe).map((f) => f.tmdb_id), [241]);
  // …pero no si esa otra plataforma no está entre las elegidas.
  assert.deepEqual(filasDeLaTanda([conNetflix], ["d"], codigosDe), []);
  // Sin Disney+ elegida, la supresión no tiene nada que quitar.
  assert.deepEqual(filasDeLaTanda([conNetflix], ["n"], codigosDe).map((f) => f.tmdb_id), [241]);
});

test("la tanda no se achica por los suprimidos: se piden de más y se corta en TANDA", () => {
  // Orden de la RPC = md5(semilla || id). Los suprimidos caen donde caigan.
  const orden = [241, 10, 949, 11, 12, 787, ...Array.from({ length: 40 }, (_, i) => 100 + i)];
  const filas = orden.map((id) => fila(id, ["Disney Plus"]));
  const lim = limiteRpc(["d"]);
  assert.ok(lim >= TANDA + 3 && lim <= 40, `pide ${lim}: la tanda más un lugar por supresión, sin pasar el tope de 40 de la función`);
  const tanda = filasDeLaTanda(filas.slice(0, lim), ["d"], codigosDe);
  assert.equal(tanda.length, TANDA);
  // Son exactamente las primeras TANDA no suprimidas, en el orden de la RPC.
  assert.deepEqual(tanda.map((f) => f.tmdb_id), orden.filter((id) => ![241, 949, 787].includes(id)).slice(0, TANDA));
});

test("sin supresiones relevantes el pedido y la tanda son los de siempre", () => {
  assert.equal(limiteRpc(["n", "m"]), TANDA);
  const filas = Array.from({ length: TANDA }, (_, i) => fila(i + 1, ["Netflix"]));
  assert.deepEqual(filasDeLaTanda(filas, ["n", "m"], codigosDe), filas);
});

// 2026-12-03: con 28 supresiones de Disney+ el margen de una sola consulta ya no
// alcanza (20 + 28 > 40, el tope silencioso de la RPC). `armarTanda` pide una
// segunda vuelta excluyendo lo ya visto: el orden de la RPC es md5(semilla || id),
// así que la segunda vuelta continúa EXACTAMENTE la misma secuencia.
const IDS_2026_12_03 = [329, 330, 331, 135397, 8839, 328111, 412117, 419430];

test("las 8 supresiones del 2026-12-03 nunca se sirven por Disney+ y sí con otra plataforma elegida", () => {
  for (const id of IDS_2026_12_03) {
    assert.ok(SUPRIMIDAS.includes(id), `${id} no está suprimida en Disney+`);
    const soloDisney = fila(id, ["Disney Plus"]);
    assert.ok(laRpcLaElige(soloDisney, ["d"]), "el dato crudo de TMDB la hace elegible");
    assert.deepEqual(filasDeLaTanda([soloDisney], ["d"], codigosDe), [], `${id} se serviría por Disney+`);
    const conPrime = fila(id, ["Disney Plus", "Amazon Prime Video"]);
    assert.deepEqual(filasDeLaTanda([conPrime], ["d", "p"], codigosDe).map((f) => f.tmdb_id), [id], `${id} con Prime elegida debe seguir`);
    assert.deepEqual(filasDeLaTanda([conPrime], ["d"], codigosDe), [], `${id}: Prime no está elegida`);
  }
});

test("el pedido nunca pasa el tope de la RPC y las vueltas alcanzan para todas las supresiones", () => {
  for (const c of ["d", "n", "m", "p"] as PlatformCode[]) {
    const n = SUPRESIONES.filter((s) => s.activa && s.plataforma === c).length;
    assert.ok(limiteRpc([c]) <= TOPE_RPC);
    assert.ok(TANDA + n <= MAX_VUELTAS * TOPE_RPC, `con ${n} supresiones de ${c} ni ${MAX_VUELTAS} vueltas alcanzan`);
  }
});

// Doble de la RPC: orden fijo, excluye por id, capa en 40.
const rpcFalsa = (orden: FilaRpc[]) => {
  const llamadas: { excluir: number[]; limite: number }[] = [];
  const pedir = async (excluir: number[], limite: number) => {
    llamadas.push({ excluir: [...excluir], limite });
    return orden.filter((f) => !excluir.includes(f.tmdb_id)).slice(0, Math.min(limite, TOPE_RPC));
  };
  return { pedir, llamadas };
};

test("con las 28 suprimidas de Disney+ al frente del orden, la tanda se llena con una segunda vuelta", async () => {
  const suprimidas = SUPRIMIDAS.map((id) => fila(id, ["Disney Plus"]));
  const normales = Array.from({ length: 60 }, (_, i) => fila(5000 + i, ["Disney Plus"]));
  const { pedir, llamadas } = rpcFalsa([...suprimidas, ...normales]);
  const tanda = await armarTanda(pedir, ["d"], codigosDe);
  assert.equal(tanda.length, TANDA);
  assert.deepEqual(tanda.map((f) => f.tmdb_id), normales.slice(0, TANDA).map((f) => f.tmdb_id), "las primeras TANDA servibles, en orden");
  assert.equal(llamadas.length, 2);
  assert.equal(llamadas[1].excluir.length, TOPE_RPC, "la segunda vuelta excluye todo lo ya visto");
});

test("una sola consulta cuando alcanza, y sin vuelta extra si el pool se agotó", async () => {
  const { pedir, llamadas } = rpcFalsa(Array.from({ length: 50 }, (_, i) => fila(i + 1, ["Netflix"])));
  assert.equal((await armarTanda(pedir, ["n"], codigosDe)).length, TANDA);
  assert.equal(llamadas.length, 1);
  const corto = rpcFalsa([fila(241, ["Disney Plus"]), fila(7, ["Disney Plus"])]);
  assert.deepEqual((await armarTanda(corto.pedir, ["d"], codigosDe)).map((f) => f.tmdb_id), [7]);
  assert.equal(corto.llamadas.length, 1, "si la RPC devolvió menos que el límite, no hay más");
});
