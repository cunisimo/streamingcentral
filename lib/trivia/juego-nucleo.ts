// «Yump Play» · qué hace la pantalla de trivia según lo que dice el servidor.
// PURO y apto para el cliente. La autoridad es siempre la base (migración 026):
// esto sólo decide qué pedir y qué mostrar.
//
// Construido sobre lo APROBADO (P-07, P-02, P-10). Lo que depende de decisiones
// abiertas está marcado:
//   - P-03 (pendiente, recomendada y ya construida en la base): al REANUDAR una
//     partida, la pregunta siguiente se entrega recién cuando la persona la pide
//     («Seguir con la pregunta N»). En el flujo normal se pide sola tras la pausa.
//   - P-01 / P-04 (aprobadas el 23/11): una partida cuyo desafío ya cerró (00:30
//     del día siguiente) va directo al resultado; lo que falte lo cierra la base.

import type { EstadoPartida, FilaEstado, Resultado } from "./cliente.ts";
import { SITIO_PUBLICO, type MensajeCompartir } from "../compartir.ts";
import { formatearDecimas } from "./tiempo-nucleo.ts";

export const PREGUNTAS = 5;

export type Paso =
  | { tipo: "entregar"; orden: number; reanuda: boolean }  // pedir esa pregunta (si ya estaba entregada, vuelve la MISMA)
  | { tipo: "ofrecer-seguir"; orden: number }               // reanudación: esperar el toque antes de pedirla (P-03)
  | { tipo: "resultado" };

const abierta = (f: FilaEstado) => f.estado === "entregada";

/** Qué toca hacer al abrir (o reabrir) una partida existente. */
export function pasoAlReanudar(e: EstadoPartida): Paso {
  if (e.cerrada) return { tipo: "resultado" };
  const filas = [...e.preguntas].sort((a, b) => a.orden - b.orden);
  if (filas.length === 0) return { tipo: "entregar", orden: 1, reanuda: false };
  const ult = filas[filas.length - 1];
  if (abierta(ult)) return { tipo: "entregar", orden: ult.orden, reanuda: true };   // misma pregunta, mismo reloj
  if (filas.length < PREGUNTAS) return { tipo: "ofrecer-seguir", orden: filas.length + 1 };
  return { tipo: "resultado" };
}

/** Después de que el servidor cerró la pregunta `orden` (respondida o fuera de plazo). */
export function pasoTrasCerrar(orden: number): Paso {
  return orden >= PREGUNTAS ? { tipo: "resultado" } : { tipo: "entregar", orden: orden + 1, reanuda: false };
}

/** Si el resultado todavía no está, cuánto esperar antes de volver a pedirlo.
 *  Con la última vencida sin respuesta, el servidor espera el margen de cierre
 *  (P-07; 12.5). Nunca menos de 500 ms ni más de 15 s. */
export function msHastaReintentar(r: Resultado): number | null {
  if (r.listo || "jugada" in r) return null;
  if (!r.reintentar_desde) return 1000;
  const ms = Date.parse(r.reintentar_desde) - Date.parse(r.servidor_ahora) + 250;
  return Math.min(15_000, Math.max(500, Number.isFinite(ms) ? ms : 1000));
}

/** Los cuadrados del mensaje, en el orden de las preguntas y sin revelar respuestas
 *  (decisión del dueño, 23/11/2026): verde = correcta; rojo = incorrecta o agotada
 *  (también la nunca entregada, que cuenta como agotada, P-01); blanco = anulada (P-05). */
export function cuadros(r: Extract<Resultado, { listo: true }>): string {
  return [...r.preguntas].sort((a, b) => a.orden - b.orden)
    .map((p) => (p.estado === "correcta" ? "🟩" : p.estado === "anulada" ? "⬜" : "🟥")).join("");
}

/** Enlace al desafío EXACTO que se comparte, siempre en el dominio canónico (también
 *  dentro del contenedor Android). Abrirlo NO da otro intento: la pantalla decide con
 *  las mismas reglas de siempre y, si el desafío ya cerró, sólo ofrece la práctica. */
export function urlDesafio(desafio: number | null): string {
  return desafio ? `${SITIO_PUBLICO}/jugar/trivia?desafio=${desafio}` : `${SITIO_PUBLICO}/jugar/trivia`;
}

/** Mensaje para compartir un resultado (estructura fijada por el dueño, 23/11/2026).
 *  Texto plano, sin Markdown. Aciertos sobre las preguntas VÁLIDAS y el mismo tiempo
 *  que muestra el resultado, con coma decimal. El texto termina en salto de línea
 *  para que el enlace quede en su propio renglón: la url viaja aparte (`url`) y la
 *  pega el destino (WhatsApp o la hoja del sistema). */
export function mensajeResultado(r: Extract<Resultado, { listo: true }>, desafio: number | null): MensajeCompartir {
  const validas = r.preguntas.filter((p) => p.estado !== "anulada").length;
  // Renglones unidos con "\n" explícito: un template con saltos reales tomaría los
  // finales de línea del archivo (CRLF en un checkout de Windows).
  const texto = [
    "🎬 Trivia Yump — Desafío diario",
    `${cuadros(r)} (${r.aciertos}/${validas} en ${formatearDecimas(r.total_decimas)})`,
    "",
    "¿Qué tanto sabés de pelis y series? Superá mi tiempo en Yump Play 👇",
    "",
  ].join("\n");
  return { titulo: "Trivia Yump", texto, url: urlDesafio(desafio) };
}

/** `?desafio=<id>` de un enlace compartido; null si falta o no es un id válido. */
export function desafioPedido(search: string): number | null {
  const v = new URLSearchParams(search).get("desafio");
  return v && /^[1-9][0-9]{0,15}$/.test(v) ? Number(v) : null;
}
