// «Su música» CP2: la carga diferida, con un IntersectionObserver falso.
import { test } from "node:test";
import assert from "node:assert/strict";
import { iniciarCarga, MARGEN_ANTICIPACION, type EntornoCarga, type ObservadorCtor } from "./su-musica-carga.ts";

type Obs = { cb: (e: { isIntersecting: boolean }[]) => void; opciones: { rootMargin: string }; observados: unknown[]; desconectado: boolean };

function entornoFalso() {
  const instancias: Obs[] = [];
  const diferidos: (() => void)[] = [];
  class Falso {
    o: Obs;
    constructor(cb: Obs["cb"], opciones: Obs["opciones"]) { this.o = { cb, opciones, observados: [], desconectado: false }; instancias.push(this.o); }
    observe(el: unknown) { this.o.observados.push(el); }
    disconnect() { this.o.desconectado = true; }
  }
  const entorno: EntornoCarga = {
    Observador: Falso as unknown as ObservadorCtor,
    diferir: (fn) => { diferidos.push(fn); return () => { const i = diferidos.indexOf(fn); if (i >= 0) diferidos.splice(i, 1); }; },
  };
  const visible = (v = true) => instancias.at(-1)!.cb([{ isIntersecting: v }]);
  return { entorno, instancias, diferidos, visible };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test("no consulta hasta que el ancla se acerca, con una pantalla de anticipación", async () => {
  const f = entornoFalso();
  let llamadas = 0;
  iniciarCarga("ancla", async () => { llamadas++; return [1]; }, () => {}, f.entorno);
  assert.equal(llamadas, 0);
  assert.equal(MARGEN_ANTICIPACION, "100%");
  assert.equal(f.instancias[0].opciones.rootMargin, "100% 0px");
  assert.deepEqual(f.instancias[0].observados, ["ancla"]);
  f.visible(false);
  assert.equal(llamadas, 0, "un aviso de NO visible no consulta");
  f.visible();
  assert.equal(llamadas, 1);
});

test("UNA sola consulta por carga aunque lleguen muchos avisos", async () => {
  const f = entornoFalso();
  let llamadas = 0;
  const recibidos: number[][] = [];
  iniciarCarga("a", async () => { llamadas++; return [7]; }, (x) => recibidos.push(x), f.entorno);
  f.visible(); f.visible(); f.visible();
  await tick();
  f.visible();
  await tick();
  assert.equal(llamadas, 1);
  assert.deepEqual(recibidos, [[7]]);
  assert.equal(f.instancias[0].desconectado, true, "deja de observar en cuanto pide");
});

test("al soltar (desmontar o cambiar de título) la respuesta tardía se descarta", async () => {
  const f = entornoFalso();
  let resolver!: (v: number[]) => void;
  const recibidos: number[][] = [];
  const carga = iniciarCarga("a", () => new Promise<number[]>((r) => { resolver = r; }), (x) => recibidos.push(x), f.entorno);
  f.visible();
  carga.soltar();
  resolver([1, 2]);
  await tick();
  assert.deepEqual(recibidos, []);
});

test("soltar antes de ser visible no consulta nunca", async () => {
  const f = entornoFalso();
  let llamadas = 0;
  const carga = iniciarCarga("a", async () => { llamadas++; return []; }, () => {}, f.entorno);
  carga.soltar();
  assert.equal(f.instancias[0].desconectado, true);
  f.visible();
  await tick();
  assert.equal(llamadas, 0);
});

test("cambio de título: la carga vieja no pisa a la nueva aunque responda después", async () => {
  const f = entornoFalso();
  const pendientes: ((v: string[]) => void)[] = [];
  let visto: string[] = [];
  const consultar = () => new Promise<string[]>((r) => { pendientes.push(r); });
  const vieja = iniciarCarga("a", consultar, (x) => { visto = x; }, f.entorno);
  f.visible();
  vieja.soltar(); // el efecto se limpia porque cambió la clave
  iniciarCarga("a", consultar, (x) => { visto = x; }, f.entorno);
  f.visible();
  pendientes[1](["nueva"]);
  await tick();
  pendientes[0](["vieja"]);
  await tick();
  assert.deepEqual(visto, ["nueva"]);
});

test("Strict Mode (montar, limpiar, montar) termina en UNA consulta", async () => {
  const f = entornoFalso();
  let llamadas = 0;
  const consultar = async () => { llamadas++; return []; };
  iniciarCarga("a", consultar, () => {}, f.entorno).soltar();
  iniciarCarga("a", consultar, () => {}, f.entorno);
  f.instancias[0].cb([{ isIntersecting: true }]); // aviso tardío del observador soltado
  f.visible();
  await tick();
  assert.equal(llamadas, 1);
});

test("un fallo es «no hay música»: se entrega [] y nada lanza", async () => {
  for (const consultar of [
    async () => { throw new Error("401"); },
    () => { throw new Error("sin cliente"); },
    async () => null as unknown as number[],
  ]) {
    const f = entornoFalso();
    const recibidos: unknown[] = [];
    iniciarCarga("a", consultar as () => Promise<number[]>, (x) => recibidos.push(x), f.entorno);
    f.visible();
    await tick();
    assert.deepEqual(recibidos, [[]]);
  }
});

test("sin IntersectionObserver: pide una vez, diferido y fuera del render", async () => {
  const f = entornoFalso();
  let llamadas = 0;
  iniciarCarga("a", async () => { llamadas++; return []; }, () => {}, { diferir: f.entorno.diferir });
  assert.equal(llamadas, 0, "no consulta en el mismo tick del montaje");
  assert.equal(f.diferidos.length, 1);
  f.diferidos[0]();
  f.diferidos[0]?.();
  assert.equal(llamadas, 1);
});

test("sin IntersectionObserver y desmontado antes: no pide", () => {
  const f = entornoFalso();
  let llamadas = 0;
  iniciarCarga("a", async () => { llamadas++; return []; }, () => {}, { diferir: f.entorno.diferir }).soltar();
  assert.equal(f.diferidos.length, 0);
  assert.equal(llamadas, 0);
});

test("un observador que falla al crearse cae a la alternativa segura", () => {
  const f = entornoFalso();
  class Roto { constructor() { throw new Error("no soportado"); } observe() {} disconnect() {} }
  let llamadas = 0;
  iniciarCarga("a", async () => { llamadas++; return []; }, () => {}, { Observador: Roto as unknown as ObservadorCtor, diferir: f.entorno.diferir });
  assert.equal(f.diferidos.length, 1);
  f.diferidos[0]();
  assert.equal(llamadas, 1);
});
