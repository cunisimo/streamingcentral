// «Yump Play»: tiempo oficial y reloj visible (P-07 con las condiciones del 22/11/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { compararResultados, decimasHaciaArriba, formatearDecimas, totalDecimas, totalUs } from "./tiempo-nucleo.ts";
import {
  ABIERTA, REINTENTOS_MS, alConsultar, alFallarRed, alResponder, alVencerEstimacion, anclar, opcionesHabilitadas,
  restanteMs, segundosVisibles, textoEstado, tocar, type Envio,
} from "./reloj-nucleo.ts";

test("total: se suma primero y se redondea UNA vez hacia arriba", () => {
  const cinco = [1_010_000, 1_010_000, 1_010_000, 1_010_000, 1_010_000]; // 1,01 s cada una
  assert.equal(totalDecimas(cinco), 51, "5,05 s → 5,1 s");
  const porPregunta = cinco.reduce((a, us) => a + decimasHaciaArriba(us), 0);
  assert.equal(porPregunta, 55, "redondear cada una daría 5,5 s: no es la regla");
  assert.equal(totalDecimas([2_000_000, 3_000_000]), 50, "exacto no sube");
  assert.equal(totalDecimas([1]), 1, "un microsegundo ya es una décima");
  assert.equal(totalUs([20_000_000, 7_345_678]), 27_345_678);
  assert.throws(() => totalDecimas([1.5]), RangeError);
  assert.throws(() => totalDecimas([-1]), RangeError);
});

test("aritmética entera: sin errores de coma flotante en bordes", () => {
  for (const d of [1, 7, 49, 51, 999, 6000]) {
    assert.equal(decimasHaciaArriba(d * 100_000), d);
    assert.equal(decimasHaciaArriba(d * 100_000 + 1), d + 1);
  }
});

test("orden: más aciertos; a igualdad, menos décimas; empate exacto = 0", () => {
  const ord = [{ aciertos: 4, decimas: 900 }, { aciertos: 5, decimas: 1200 }, { aciertos: 4, decimas: 700 }].sort(compararResultados);
  assert.deepEqual(ord.map((r) => [r.aciertos, r.decimas]), [[5, 1200], [4, 700], [4, 900]]);
  assert.equal(compararResultados({ aciertos: 3, decimas: 513 }, { aciertos: 3, decimas: 513 }), 0);
  assert.equal(formatearDecimas(713), "1:11,3");
  assert.equal(formatearDecimas(73), "7,3 s");
});

test("reloj: estima el vencimiento del servidor sin margen ni cierre anticipado", () => {
  // El servidor dijo: vence en 20 s. La llamada tardó 400 ms ida y vuelta.
  const a = anclar({ venceEn: "2026-11-22T15:00:20.000Z", servidorAhora: "2026-11-22T15:00:00.000Z" }, { enviadoLocalMs: 1000, recibidoLocalMs: 1400 });
  assert.equal(a.idaYVueltaMs, 400);
  assert.equal(a.venceLocalMs, 1400 - 200 + 20_000, "la hora del servidor se ubica media ida y vuelta antes");
  assert.equal(segundosVisibles(restanteMs(a, 1400)), 20);
  assert.equal(segundosVisibles(restanteMs(a, 21_199)), 1, "no cierra antes: hasta el último milisegundo estimado muestra 1");
  assert.equal(segundosVisibles(restanteMs(a, 21_200)), 0);
  // Un reloj local adelantado o atrasado no importa: sólo cuentan diferencias.
  const b = anclar({ venceEn: "2026-11-22T15:00:20.000Z", servidorAhora: "2026-11-22T15:00:00.000Z" }, { enviadoLocalMs: 9e12, recibidoLocalMs: 9e12 + 400 });
  assert.equal(restanteMs(b, 9e12 + 400), 19_800);
});

test("envío: tocar bloquea la elección y se ve el estado hasta que el servidor responde", () => {
  let e: Envio = tocar(ABIERTA, "opA", "id-1");
  assert.equal(opcionesHabilitadas(e), false);
  assert.equal(textoEstado(e), "Enviando tu respuesta…");
  assert.deepEqual(tocar(e, "opB", "id-2"), e, "un segundo toque no cambia la elección");
  e = alResponder(e, { resultado: "aceptada", opcion: "opA" });
  assert.deepEqual(e, { fase: "confirmada", opcion: "opA", como: "aceptada" });
  assert.equal(alResponder(tocar(ABIERTA, "opB", "x"), { resultado: "ya_respondida", opcion: "opA" }).fase, "confirmada");
  assert.deepEqual(alResponder(tocar(ABIERTA, "opB", "x"), { resultado: "ya_respondida", opcion: "opA" }), { fase: "confirmada", opcion: "opA", como: "ya_respondida" }, "vale la guardada");
  assert.equal(textoEstado(alResponder(tocar(ABIERTA, "opA", "x"), { resultado: "fuera_de_plazo" })), "Llegó fuera de tiempo: cuenta como agotada.");
  for (const f of [ABIERTA, e, { fase: "fuera_de_plazo" } as Envio]) assert.doesNotMatch(textoEstado(f), /a tiempo|garantiz|asegur/i);
});

test("reintentos: el MISMO id y la misma opción; agotados, se consulta el estado", () => {
  let e: Envio = tocar(ABIERTA, "opA", "id-1");
  for (let i = 0; i < REINTENTOS_MS.length; i++) {
    e = alFallarRed(e);
    assert.equal(e.fase, "enviando");
    if (e.fase === "enviando") { assert.equal(e.idIntento, "id-1"); assert.equal(e.opcion, "opA"); }
  }
  e = alFallarRed(e);
  assert.deepEqual(e, { fase: "consultando", pendiente: { opcion: "opA", idIntento: "id-1" } });
  assert.deepEqual(alConsultar(e, { estado: "respondida", opcion: "opA" }), { fase: "confirmada", opcion: "opA", como: "recuperada" }, "llegó y se perdió la confirmación");
  assert.deepEqual(alConsultar(e, { estado: "vencida" }), { fase: "fuera_de_plazo" });
  assert.deepEqual(alConsultar(e, { estado: "entregada" }), { fase: "enviando", opcion: "opA", idIntento: "id-1", reintentos: 0 }, "sigue abierta: se reintenta igual");
});

test("al llegar a cero la estimación: se bloquea, se consulta, y si seguía abierta se rehabilita", () => {
  const c = alVencerEstimacion(ABIERTA);
  assert.deepEqual(c, { fase: "consultando", pendiente: null });
  assert.equal(opcionesHabilitadas(c), false);
  assert.deepEqual(alConsultar(c, { estado: "entregada" }), ABIERTA);
  assert.deepEqual(alConsultar(c, { estado: "agotada" }), { fase: "fuera_de_plazo" });
  assert.equal(alVencerEstimacion(tocar(ABIERTA, "opA", "x")).fase, "enviando", "con un envío en curso no se toca");
});
