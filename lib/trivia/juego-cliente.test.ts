// «Yump Play»: cliente de la trivia y flujo de la pantalla real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ErrorTrivia, clienteTrivia, type EstadoPartida, type FilaEstado, type Resultado, type Rpc } from "./cliente.ts";
import { cuadros, msHastaReintentar, pasoAlReanudar, pasoTrasCerrar, textoCompartir } from "./juego-nucleo.ts";

const fila = (orden: number, estado: FilaEstado["estado"]): FilaEstado => ({ orden, estado, opcion: estado === "respondida" ? "x" : null, entregada_en: "", vence_en: "", recibida_en: null });
const est = (...f: FilaEstado[]): EstadoPartida => ({ partida: "p", preguntas: f, servidor_ahora: "", terminada: false, fecha: "2026-11-23", cierre: "", cerrada: false });

test("reanudar: la abierta vuelve igual; la siguiente espera el toque; con 5 cerradas, el resultado", () => {
  assert.deepEqual(pasoAlReanudar(est()), { tipo: "entregar", orden: 1, reanuda: false });
  assert.deepEqual(pasoAlReanudar(est(fila(1, "respondida"), fila(2, "entregada"))), { tipo: "entregar", orden: 2, reanuda: true });
  assert.deepEqual(pasoAlReanudar(est(fila(2, "vencida"), fila(1, "respondida"))), { tipo: "ofrecer-seguir", orden: 3 }, "ordena por orden");
  assert.deepEqual(pasoAlReanudar(est(...[1, 2, 3, 4].map((o) => fila(o, "respondida")), fila(5, "agotada"))), { tipo: "resultado" });
  assert.deepEqual(pasoAlReanudar(est(...[1, 2, 3, 4].map((o) => fila(o, "respondida")), fila(5, "vencida"))), { tipo: "resultado" }, "vencida dentro del margen: el resultado dirá que espere");
});

test("desafío cerrado (00:30, P-04): directo al resultado, aunque falten preguntas o no haya ninguna", () => {
  assert.deepEqual(pasoAlReanudar({ ...est(fila(1, "respondida"), fila(2, "entregada")), cerrada: true }), { tipo: "resultado" });
  assert.deepEqual(pasoAlReanudar({ ...est(), cerrada: true }), { tipo: "resultado" });
  assert.equal(msHastaReintentar({ listo: false, jugada: false, fecha: "2026-11-22", servidor_ahora: "" }), null, "sin entregas no hay nada que esperar");
});

test("flujo normal: tras cerrar la 4 se pide la 5; tras la 5, el resultado", () => {
  assert.deepEqual(pasoTrasCerrar(4), { tipo: "entregar", orden: 5, reanuda: false });
  assert.deepEqual(pasoTrasCerrar(5), { tipo: "resultado" });
});

test("resultado pendiente: espera hasta reintentar_desde según el reloj del servidor, acotado", () => {
  const p = (desde: string | null): Resultado => ({ listo: false, preguntas_cerradas: 4, reintentar_desde: desde, servidor_ahora: "2026-11-22T12:00:00.000Z" });
  assert.equal(msHastaReintentar(p("2026-11-22T12:00:07.000Z")), 7250);
  assert.equal(msHastaReintentar(p("2026-11-22T12:00:30.000Z")), 15_000);
  assert.equal(msHastaReintentar(p("2026-11-22T11:59:00.000Z")), 500);
  assert.equal(msHastaReintentar(p(null)), 1000);
  assert.equal(msHastaReintentar({ listo: true, fecha: "2026-11-23", aciertos: 0, total_us: 0, total_decimas: 0, no_entregadas: 0, anuladas: 0, preguntas: [] }), null);
});

test("compartir: cuadros en orden, sin respuestas", () => {
  const r = { listo: true as const, fecha: "2026-11-23", no_entregadas: 0, anuladas: 0, aciertos: 2, total_us: 1, total_decimas: 1, preguntas: (["correcta", "incorrecta", "agotada", "correcta", "incorrecta"] as const).map((estado, i) => ({ orden: i + 1, texto: "", estado, opcion: null, correcta: "c", opciones: [], explicacion: "", fuente_nombre: null, fuente_url: null, entregada: true, titulos: [], motivo_anulacion: null, us: 1 })) };
  assert.equal(cuadros(r), "🟩🟥⬜🟩🟥");
  const t = textoCompartir(r, "7,3 s", null);
  assert.match(t, /^Hice 2\/5 en 7,3 s en la trivia de hoy de Yump Play 🟩🟥⬜🟩🟥/);
  assert.doesNotMatch(t, /"c"|correcta/);
});

test("cliente: llama a las funciones de la base con los argumentos y mide la entrega", async () => {
  const llamadas: [string, unknown][] = [];
  let t = 100;
  const sb: Rpc = { rpc: async (fn, args) => { llamadas.push([fn, args]); t += 40; return { data: { ok: fn }, error: null }; } };
  const c = clienteTrivia(sb, () => t);
  await c.empezar(7);
  const e = await c.entregar("p1", 2);
  await c.responder("p1", 2, "op", "id");
  assert.deepEqual(llamadas.map((l) => l[0]), ["trivia_empezar", "trivia_entregar", "trivia_responder"]);
  assert.deepEqual(llamadas[2][1], { p_partida: "p1", p_orden: 2, p_opcion: "op", p_id_intento: "id" });
  assert.equal(e.recibidoLocalMs - e.enviadoLocalMs, 40);
  assert.doesNotMatch(JSON.stringify(llamadas), /ms_cliente|tiempo/, "ningún tiempo del cliente viaja");
});

test("cliente: los errores de la base conservan su código", async () => {
  const sb: Rpc = { rpc: async () => ({ data: null, error: { message: "trivia_pregunta_futura" } }) };
  await assert.rejects(clienteTrivia(sb).entregar("p", 3), (e) => e instanceof ErrorTrivia && e.codigo === "trivia_pregunta_futura");
  const caida: Rpc = { rpc: async () => ({ data: null, error: { message: "TypeError: Failed to fetch" } }) };
  await assert.rejects(clienteTrivia(caida).hoy(), (e) => e instanceof ErrorTrivia && e.codigo === "error_red");
});
