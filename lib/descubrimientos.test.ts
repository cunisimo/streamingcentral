// Descubrimientos en los rieles de género del Home (opción C: piso de 6 de 20).
// Escrito ANTES de lib/descubrimientos.ts: fallaba al importar.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CFG_DESCUBRIMIENTOS, aplicarPisoDescubrimientos, cfgDescubrimientos, contarSupervivencia,
  descubrimientosActivos, idsDescubrimiento, pisoDescubrimientos,
} from "./descubrimientos.ts";

const HOY = "2026-12-01";
// Candidato mínimo con la forma de discover.
const c = (id: number, votos: number, fecha: string | null = "2015-01-01", extra: Record<string, unknown> = {}) => ({
  id, vote_count: votos, release_date: fecha ?? undefined, vote_average: 5, ...extra,
});
const serie = (id: number, votos: number, fecha = "2015-01-01") => ({ id, vote_count: votos, first_air_date: fecha, vote_average: 5 });

// --- Configuración -------------------------------------------------------------

test("los valores por defecto son los propuestos: 365 días, cuantil 0,4, topes 2000/700, piso 30%", () => {
  assert.equal(CFG_DESCUBRIMIENTOS.recienteDias, 365);
  assert.equal(CFG_DESCUBRIMIENTOS.cuantil, 0.4);
  assert.deepEqual(CFG_DESCUBRIMIENTOS.topeVotos, { movie: 2000, tv: 700 });
  assert.equal(pisoDescubrimientos(20), 6);
});

test("el piso es proporcional al límite del riel", () => {
  assert.equal(pisoDescubrimientos(10), 3);
  assert.equal(pisoDescubrimientos(0), 0);
});

test("los topes se pueden configurar por entorno, y un valor inválido cae al default", () => {
  assert.deepEqual(cfgDescubrimientos({ DESCUBRIMIENTOS_TOPE_PELICULAS: "1500", DESCUBRIMIENTOS_TOPE_SERIES: "400" }).topeVotos,
    { movie: 1500, tv: 400 });
  for (const malo of ["", "abc", "-5", "0", "12.5", "1e3"]) {
    assert.deepEqual(cfgDescubrimientos({ DESCUBRIMIENTOS_TOPE_PELICULAS: malo, DESCUBRIMIENTOS_TOPE_SERIES: malo }).topeVotos,
      { movie: 2000, tv: 700 }, `valor ${JSON.stringify(malo)}`);
  }
  assert.deepEqual(cfgDescubrimientos({}).topeVotos, { movie: 2000, tv: 700 });
});

test("interruptor: RIELES_DESCUBRIMIENTOS=0 apaga el piso; cualquier otro valor lo deja encendido", () => {
  assert.equal(descubrimientosActivos({ RIELES_DESCUBRIMIENTOS: "0" }), false);
  assert.equal(descubrimientosActivos({}), true);
  assert.equal(descubrimientosActivos({ RIELES_DESCUBRIMIENTOS: "1" }), true);
});

// --- Clasificación ---------------------------------------------------------------

test("descubrimiento = el 40% con menos votos de los NO estrenos del pool", () => {
  // 10 viejos con 100..1000 votos -> los 4 de menos votos.
  const pool = Array.from({ length: 10 }, (_, i) => c(i + 1, (i + 1) * 100));
  assert.deepEqual([...idsDescubrimiento(pool, "movie", HOY)].sort((a, b) => a - b), [1, 2, 3, 4]);
});

test("un estreno nunca es descubrimiento, aunque tenga pocos votos, y no cuenta para el cuantil", () => {
  const pool = [
    c(1, 5, "2026-06-01"),   // estreno: 183 días
    c(2, 8, "2025-12-15"),   // estreno: 351 días
    c(3, 9, null),           // sin fecha: no se puede afirmar que no sea estreno
    ...Array.from({ length: 10 }, (_, i) => c(10 + i, (i + 1) * 100)),
  ];
  const ids = idsDescubrimiento(pool, "movie", HOY);
  assert.ok(!ids.has(1) && !ids.has(2) && !ids.has(3));
  assert.deepEqual([...ids].sort((a, b) => a - b), [10, 11, 12, 13]);
});

test("a los 365 días justos ya no es estreno", () => {
  const pool = [c(1, 5, "2025-12-01"), ...Array.from({ length: 4 }, (_, i) => c(10 + i, 1000 + i))];
  assert.ok(idsDescubrimiento(pool, "movie", HOY).has(1));
});

test("el tope absoluto de votos saca del cuantil a los títulos masivos (2000 películas, 700 series)", () => {
  // Un pool de taquilla: todos con miles de votos. Relativo solo, el 40% de abajo sería "descubrimiento".
  const pool = Array.from({ length: 10 }, (_, i) => c(i + 1, 1990 + i * 1000));
  assert.deepEqual([...idsDescubrimiento(pool, "movie", HOY)], [1]); // sólo el de 1990 votos
  const series = Array.from({ length: 10 }, (_, i) => serie(i + 1, 690 + i * 100));
  assert.deepEqual([...idsDescubrimiento(series, "tv", HOY)], [1]);  // sólo el de 690
});

test("los topes configurados cambian la clasificación", () => {
  const pool = Array.from({ length: 10 }, (_, i) => c(i + 1, (i + 1) * 100));
  const cfg = { ...CFG_DESCUBRIMIENTOS, topeVotos: { movie: 250, tv: 700 } };
  assert.deepEqual([...idsDescubrimiento(pool, "movie", HOY, cfg)].sort((a, b) => a - b), [1, 2]);
});

test("nunca mira vote_average", () => {
  const a = Array.from({ length: 10 }, (_, i) => c(i + 1, (i + 1) * 100, "2015-01-01", { vote_average: 9 }));
  const b = a.map((x, i) => ({ ...x, vote_average: i % 2 ? 1 : 10 }));
  assert.deepEqual([...idsDescubrimiento(a, "movie", HOY)], [...idsDescubrimiento(b, "movie", HOY)]);
});

test("es determinística: no depende del orden de llegada y desempata por id", () => {
  const pool = [c(5, 100), c(3, 100), c(9, 100), c(1, 100), c(7, 500)];
  const x = [...idsDescubrimiento(pool, "movie", HOY)];
  const y = [...idsDescubrimiento([...pool].reverse(), "movie", HOY)];
  assert.deepEqual(x.sort(), y.sort());
  assert.deepEqual(x.sort((a, b) => a - b), [1, 3]); // floor(5*0.4)=2, empate a 100 -> ids menores
});

test("pool vacío o chico no rompe", () => {
  assert.equal(idsDescubrimiento([], "movie", HOY).size, 0);
  assert.equal(idsDescubrimiento([c(1, 10)], "movie", HOY).size, 0); // floor(1*0.4)=0
});

// --- Piso ------------------------------------------------------------------------

type T = { id: number; desc?: boolean; saga?: string };
const k = (t: T) => `movie:${t.id}`;
function arnes(sagaTope = Infinity) {
  const conteo = new Map<string, number>();
  return {
    used: new Set<string>(),
    admite: (t: T) => {
      if (!t.saga) return true;
      const n = conteo.get(t.saga) ?? 0;
      if (n >= sagaTope) return false;
      conteo.set(t.saga, n + 1);
      return true;
    },
    liberar: (t: T) => { if (t.saga) conteo.set(t.saga, (conteo.get(t.saga) ?? 1) - 1); },
    conteo,
  };
}
const riel = (descs: number[], n = 20): T[] =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, desc: descs.includes(i + 1) }));
const reservar = (h: ReturnType<typeof arnes>, items: T[]) => items.forEach((t) => { h.used.add(k(t)); h.admite(t); });
const aplicar = (h: ReturnType<typeof arnes>, items: T[], extra: T[], piso = 6) =>
  aplicarPisoDescubrimientos({ items, extra, piso, esDesc: (t) => !!t.desc, clave: k, used: h.used, admite: h.admite, liberar: h.liberar });

test("con 6 o más descubrimientos el riel no se toca, ni se consume nada de lo extra", () => {
  const h = arnes();
  const items = riel([1, 2, 3, 4, 5, 6]);
  reservar(h, items);
  const r = aplicar(h, items, [{ id: 100, desc: true }]);
  assert.deepEqual(r.items, items);
  assert.equal(r.agregados, 0);
  assert.ok(!h.used.has("movie:100"));
});

test("con menos de 6 reemplaza los ÚLTIMOS normales en su lugar, hasta llegar a 6", () => {
  const h = arnes();
  const items = riel([2, 5]); // 2 descubrimientos -> faltan 4
  reservar(h, items);
  const extra = [100, 101, 102, 103, 104].map((id) => ({ id, desc: true }));
  const r = aplicar(h, items, extra);
  assert.equal(r.items.length, 20);
  assert.equal(r.agregados, 4);
  assert.equal(r.items.filter((t) => t.desc).length, 6);
  // Los 16 primeros quedan idénticos; las posiciones 17-20 (los últimos normales) cambian, en orden.
  assert.deepEqual(r.items.slice(0, 16), items.slice(0, 16));
  assert.deepEqual(r.items.slice(16).map((t) => t.id), [103, 102, 101, 100]);
  // Los nuevos quedan reservados, y los reemplazados TAMBIÉN: si se liberaran,
  // un riel de más abajo los tomaría y cambiaría aunque ya tuviera 6 (medido:
  // «La sustancia» salía de Sci-fi y desplazaba a «Tarot» en Terror).
  for (const id of [17, 18, 19, 20]) assert.ok(h.used.has(`movie:${id}`), `el ${id} tiene que seguir reservado`);
  for (const id of [100, 101, 102, 103]) assert.ok(h.used.has(`movie:${id}`));
  assert.ok(!h.used.has("movie:104"));
});

test("el piso no cambia lo que ve un riel de abajo salvo por los descubrimientos que tomó", () => {
  const h = arnes();
  const items = riel([]);
  reservar(h, items);
  const antes = new Set(h.used);
  aplicar(h, items, [{ id: 100, desc: true }]);
  // `used` sólo GANA claves (el descubrimiento agregado); nunca pierde.
  for (const k of antes) assert.ok(h.used.has(k));
  assert.deepEqual([...h.used].filter((k) => !antes.has(k)), ["movie:100"]);
});

test("si no hay suficientes descubrimientos válidos completa con lo normal: nunca deja huecos", () => {
  const h = arnes();
  const items = riel([]);
  reservar(h, items);
  const r = aplicar(h, items, [{ id: 100, desc: true }, { id: 101, desc: false }]);
  assert.equal(r.items.length, 20);
  assert.equal(r.agregados, 1);
  assert.deepEqual(r.items.slice(0, 19), items.slice(0, 19));
  assert.equal(r.items[19].id, 100);
});

test("respeta el deduplicado global: no agrega lo que otro riel ya tomó", () => {
  const h = arnes();
  const items = riel([]);
  reservar(h, items);
  h.used.add("movie:100"); // lo tomó un riel de arriba
  const r = aplicar(h, items, [{ id: 100, desc: true }, { id: 101, desc: true }]);
  assert.equal(r.agregados, 1);
  assert.equal(r.items[19].id, 101);
});

test("respeta el tope de sagas, y si un descubrimiento choca el normal vuelve a su lugar con su cuenta intacta", () => {
  const h = arnes(2);
  const items: T[] = riel([]);
  items[19] = { id: 20, saga: "spider" };
  items[0] = { id: 1, saga: "spider" };
  reservar(h, items);
  assert.equal(h.conteo.get("spider"), 2);
  const extra: T[] = [{ id: 100, desc: true, saga: "spider" }, { id: 101, desc: true, saga: "spider" }];
  const r = aplicar(h, items, extra);
  // Reemplazar el 20 libera un lugar de la saga: entra el 100 y la saga queda en 2.
  // El 101 iría en lugar del 19 (sin saga): la saga ya está llena, se rechaza y el 19 vuelve.
  assert.equal(r.agregados, 1);
  assert.equal(r.items[19].id, 100);
  assert.equal(r.items[18].id, 19);
  assert.ok(h.used.has("movie:19"));
  assert.ok(h.used.has("movie:20"), "el reemplazado sigue reservado");
  assert.equal(h.conteo.get("spider"), 2);
  assert.equal(r.items.length, 20);
});

test("es determinístico: mismas entradas, misma salida", () => {
  const corrida = () => {
    const h = arnes();
    const items = riel([3]);
    reservar(h, items);
    return aplicar(h, items, [7, 8, 9, 10, 11, 12].map((id) => ({ id: id * 10, desc: true }))).items.map((t) => t.id);
  };
  assert.deepEqual(corrida(), corrida());
});

test("un riel incompleto no se achica", () => {
  const h = arnes();
  const items = riel([], 12);
  reservar(h, items);
  const r = aplicar(h, items, [{ id: 100, desc: true }]);
  assert.equal(r.items.length, 12);
});

// --- Contadores ------------------------------------------------------------------

test("contarSupervivencia separa normales y descubrimientos pagados y sobrevivientes", () => {
  const tanda = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
  const enriquecidos = [{ id: 1 }, { id: 4 }];
  const esDesc = (t: { id: number }) => t.id <= 2;
  assert.deepEqual(contarSupervivencia(tanda, enriquecidos, esDesc),
    { normal: { pagados: 2, sobreviven: 1 }, desc: { pagados: 2, sobreviven: 1 } });
});
