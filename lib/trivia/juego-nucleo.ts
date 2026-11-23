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

/** Los cuadrados del texto para compartir, sin revelar respuestas. */
export function cuadros(r: Extract<Resultado, { listo: true }>): string {
  return r.preguntas.map((p) => (p.estado === "correcta" ? "🟩" : p.estado === "incorrecta" ? "🟥" : "⬜")).join("");
}

/** Texto para compartir de la etapa 1 (D-04 pendiente: hoy texto + enlace). */
/** Sin la url: `compartir()` (lib/compartir-accion.ts) la manda en su propio campo. */
export function textoCompartir(r: Extract<Resultado, { listo: true }>, tiempo: string, numero: number | null): string {
  const cual = numero ? `la trivia #${numero}` : "la trivia de hoy";
  return `Hice ${r.aciertos}/5 en ${tiempo} en ${cual} de Yump Play ${cuadros(r)} ¿Te animás?`;
}
