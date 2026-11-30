// «Yump Play»: cliente de la trivia y flujo de la pantalla real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ErrorTrivia, clienteTrivia, type EstadoPartida, type FilaEstado, type Resultado, type Rpc } from "./cliente.ts";
import { cuadros, desafioPedido, mensajeResultado, msHastaReintentar, pasoAlReanudar, pasoTrasCerrar, urlDesafio } from "./juego-nucleo.ts";
import { enlaceWhatsapp } from "../compartir.ts";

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

// Mensaje para compartir (estructura del dueño, 23/11/2026).
type Est = "correcta" | "incorrecta" | "agotada" | "anulada";
const resultado = (estados: Est[], decimas: number, orden?: number[]) => {
  const preguntas = estados.map((estado, i) => ({ orden: orden ? orden[i] : i + 1, texto: "", estado, opcion: null, correcta: "c", opciones: [], explicacion: "",
    fuente_nombre: null, fuente_url: null, entregada: true, titulos: [], motivo_anulacion: estado === "anulada" ? "error" : null, us: estado === "anulada" ? null : 1 }));
  const aciertos = estados.filter((e) => e === "correcta").length;
  return { listo: true as const, fecha: "2026-11-23", no_entregadas: 0, anuladas: estados.filter((e) => e === "anulada").length, aciertos, total_us: 1, total_decimas: decimas, preguntas };
};

test("compartir: cuadros en orden; rojo para incorrecta o agotada, blanco para anulada", () => {
  assert.equal(cuadros(resultado(["correcta", "incorrecta", "agotada", "correcta", "anulada"], 1)), "🟩🟥🟥🟩⬜");
  // El orden es el de las preguntas, aunque lleguen desordenadas.
  assert.equal(cuadros(resultado(["incorrecta", "correcta", "correcta", "correcta", "correcta"], 1, [5, 1, 2, 3, 4])), "🟩🟩🟩🟩🟥");
});

test("compartir: el mensaje exacto, con aciertos y tiempo del resultado", () => {
  const m = mensajeResultado(resultado(["correcta", "correcta", "correcta", "correcta", "correcta"], 247), 12);
  assert.equal(m.texto, [
    "🎬 Trivia Yump — Desafío diario",
    "🟩🟩🟩🟩🟩 (5/5 en 24,7 s)",
    "",
    "¿Qué tanto sabés de pelis y series? Superá mi tiempo en Yump Play 👇",
    "",
  ].join("\n"));
  assert.equal(m.url, "https://app.yump.ar/jugar/trivia?desafio=12");
  // WhatsApp: el enlace en su propio renglón, sin uno vacío de más.
  assert.equal(decodeURIComponent(enlaceWhatsapp(m).split("?text=")[1]), m.texto + m.url);
  assert.ok(!m.texto.includes("*"), "sin Markdown");
});

test("compartir: distintos aciertos y tiempos, y anuladas fuera del denominador", () => {
  const linea = (estados: Est[], decimas: number) => mensajeResultado(resultado(estados, decimas), 3).texto.split("\n")[1];
  assert.equal(linea(["correcta", "incorrecta", "agotada", "correcta", "incorrecta"], 73), "🟩🟥🟥🟩🟥 (2/5 en 7,3 s)");
  assert.equal(linea(["agotada", "agotada", "agotada", "agotada", "agotada"], 1000), "🟥🟥🟥🟥🟥 (0/5 en 1:40,0)");
  assert.equal(linea(["correcta", "anulada", "correcta", "incorrecta", "correcta"], 198), "🟩⬜🟩🟥🟩 (3/4 en 19,8 s)");
  // Sin revelar respuestas.
  assert.doesNotMatch(mensajeResultado(resultado(["correcta", "incorrecta", "agotada", "correcta", "incorrecta"], 73), 3).texto, /"c"|correcta/);
});

test("compartir: el enlace apunta al desafío exacto y se lee de vuelta", () => {
  assert.equal(urlDesafio(null), "https://app.yump.ar/jugar/trivia");
  assert.equal(desafioPedido(new URL(urlDesafio(41)).search), 41);
  assert.equal(desafioPedido("?desafio=0"), null);
  assert.equal(desafioPedido("?desafio=abc"), null);
  assert.equal(desafioPedido("?desafio=-3"), null);
  assert.equal(desafioPedido(""), null);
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
