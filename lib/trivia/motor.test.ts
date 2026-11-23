// «Yump Play»: los modos de juego (cuenta, invitado, archivo) detrás de una interfaz.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerCargaInvitado, type TandaArchivo } from "./cliente.ts";
import { juegoDeArchivo, mezclar, pasoInvitado, resultadoDeArchivo } from "./juegos-motor.ts";

const token = (carga: object) => `${Buffer.from(JSON.stringify(carga)).toString("base64url")}.firma`;

test("invitado: el cliente LEE el token (no lo valida) para saber dónde retomar", () => {
  assert.equal(leerCargaInvitado("basura"), null);
  const t = token({ d: 7, f: "2026-11-24", n: 2, e: "", x: "", r: { "1": { op: "a" } } });
  assert.equal(leerCargaInvitado(t)?.n, 2);
  assert.deepEqual(pasoInvitado(null), { tipo: "entregar", orden: 1, reanuda: false });
  assert.deepEqual(pasoInvitado(t), { tipo: "entregar", orden: 2, reanuda: true }, "la 2 abierta: la misma, con su reloj");
  assert.deepEqual(pasoInvitado(token({ d: 7, f: "", n: 2, e: "", x: "", r: { "1": { op: "a" }, "2": { op: null } } })), { tipo: "ofrecer-seguir", orden: 3 });
  assert.deepEqual(pasoInvitado(token({ d: 7, f: "", n: 5, e: "", x: "", r: { "5": { op: "b" } } })), { tipo: "resultado" });
});

const TANDA: TandaArchivo = {
  desafio: 1, fecha: "2026-11-20", plazo_ms: 20_000,
  preguntas: [1, 2, 3, 4, 5].map((orden) => ({
    orden, texto: `P${orden}`, opciones: ["a", "b", "c", "d"].map((l) => ({ id: `${l}${orden}`, texto: l })), correcta: `a${orden}`,
    explicacion: "", fuente_nombre: null, fuente_url: null, titulos: [{ tipo: "movie" as const, tmdbId: 278, nombre: "X", anio: 1994 }],
    anulada: orden === 4, motivo_anulacion: orden === 4 ? "mal cargada" : null,
  })),
};

test("archivo: mismas reglas — sin respuesta suma el plazo completo, la anulada no suma, total redondeado una vez", () => {
  const r = resultadoDeArchivo(TANDA, { 1: { op: "a1", us: 1_010_000 }, 2: { op: "b2", us: 1_010_000 }, 3: { op: null, us: null }, 4: { op: "a4", us: 500_000 } });
  assert.equal(r.aciertos, 1, "la 4 era correcta pero está anulada");
  assert.equal(r.anuladas, 1); assert.equal(r.no_entregadas, 1);
  assert.deepEqual(r.preguntas.map((p) => p.estado), ["correcta", "incorrecta", "agotada", "anulada", "agotada"]);
  assert.equal(r.preguntas[3].us, null);
  assert.equal(r.total_us, 1_010_000 + 1_010_000 + 20_000_000 + 20_000_000);
  assert.equal(r.total_decimas, 421, "42,02 s → 42,1 s");
  assert.equal(r.preguntas[0].titulos[0].nombre, "X");
});

test("archivo: el juego corre en el dispositivo, con plazo, mezcla estable y sin servidor", async () => {
  let ahora = 1_000_000;
  const azar = (() => { let s = 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const j = juegoDeArchivo(TANDA, () => ahora, azar);
  const e1 = await j.entregar(1);
  const otra = await j.entregar(1);
  assert.deepEqual(otra.valor.opciones, e1.valor.opciones, "re-pedir conserva el orden (D-07)");
  assert.equal(Date.parse(e1.valor.vence_en) - Date.parse(e1.valor.entregada_en), 20_000);
  ahora += 4_000;
  assert.equal((await j.responder(1, "a1", "x")).resultado, "aceptada");
  assert.equal((await j.responder(1, "b1", "y")).resultado, "recuperada", "una sola respuesta por pregunta");
  await j.entregar(2); ahora += 25_000;
  assert.equal((await j.responder(2, "a2", "z")).resultado, "fuera_de_plazo");
  await j.entregar(3); ahora += 21_000;
  assert.deepEqual((await j.fila(3, -1)).fila, { estado: "vencida" });
  const r = await j.resultado();
  assert.ok(r.listo && r.aciertos === 1 && r.preguntas[0].us === 4_000_000);
  assert.equal(mezclar([1, 2, 3, 4], () => 0.999).length, 4);
});
