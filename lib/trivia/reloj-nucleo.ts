// «Yump Play» · reloj visible y envío de la respuesta. PURO y apto para el cliente.
//
// P-07, punto 5 (condición del dueño, 22/11/2026):
//   - el reloj muestra el tiempo restante ESTIMADO respecto del vencimiento del
//     servidor; no cierra las opciones antes de tiempo ni usa un margen;
//   - al tocar una opción la elección queda bloqueada y se ve el envío hasta
//     que el servidor confirma;
//   - no se promete que tocar antes del cero asegure la llegada a tiempo;
//   - la estimación local nunca modifica el plazo ni la puntuación oficiales
//     (la base no recibe ningún tiempo del cliente).

// ---------- Estimación del vencimiento ----------

export interface EntregaServidor {
  /** ISO del servidor (`vence_en` de trivia_entregar). */
  venceEn: string;
  /** ISO del servidor en el momento de responder (`servidor_ahora`). */
  servidorAhora: string;
}

/** Instantes locales (ms del reloj del dispositivo) de la llamada que trajo la pregunta. */
export interface MuestraLlamada { enviadoLocalMs: number; recibidoLocalMs: number }

export interface Ancla { venceLocalMs: number; idaYVueltaMs: number }

/** Ubica el vencimiento del servidor en el reloj del dispositivo. `servidor_ahora`
 *  se tomó, aproximadamente, media ida y vuelta antes de que llegara la respuesta. */
export function anclar(e: EntregaServidor, m: MuestraLlamada): Ancla {
  const vence = Date.parse(e.venceEn), ahoraSrv = Date.parse(e.servidorAhora);
  if (!Number.isFinite(vence) || !Number.isFinite(ahoraSrv)) throw new RangeError("fecha del servidor inválida");
  const idaYVueltaMs = Math.max(0, m.recibidoLocalMs - m.enviadoLocalMs);
  return { venceLocalMs: m.recibidoLocalMs - idaYVueltaMs / 2 + (vence - ahoraSrv), idaYVueltaMs };
}

/** Milisegundos estimados hasta el vencimiento del servidor (negativo: ya pasó). */
export const restanteMs = (a: Ancla, ahoraLocalMs: number): number => a.venceLocalMs - ahoraLocalMs;

/** Lo que muestra el círculo: segundos enteros redondeados hacia arriba; 0 al vencer. */
export const segundosVisibles = (ms: number): number => (ms <= 0 ? 0 : Math.ceil(ms / 1000));

// ---------- Envío de la respuesta ----------

/** Esperas entre reintentos del MISMO envío (mismo id y misma opción). */
export const REINTENTOS_MS = [200, 500, 1000] as const;

export type ResultadoServidor =
  | { resultado: "aceptada" | "recuperada" | "ya_respondida"; opcion: string }
  | { resultado: "fuera_de_plazo" };

/** Lo que devuelve trivia_estado para esta pregunta. */
export type FilaServidor =
  | { estado: "respondida"; opcion: string }
  | { estado: "vencida" | "agotada" }
  | { estado: "entregada" };

export type Envio =
  | { fase: "abierta" }
  | { fase: "enviando"; opcion: string; idIntento: string; reintentos: number }
  | { fase: "consultando"; pendiente: { opcion: string; idIntento: string } | null }
  | { fase: "confirmada"; opcion: string; como: "aceptada" | "recuperada" | "ya_respondida" }
  | { fase: "fuera_de_plazo" };

export const ABIERTA: Envio = { fase: "abierta" };

/** Tocar una opción: sólo si está abierta. Después, la elección queda bloqueada. */
export function tocar(e: Envio, opcion: string, idIntento: string): Envio {
  return e.fase === "abierta" ? { fase: "enviando", opcion, idIntento, reintentos: 0 } : e;
}

/** La respuesta del servidor es la verdad. Con `ya_respondida`, vale la opción GUARDADA. */
export function alResponder(e: Envio, r: ResultadoServidor): Envio {
  if (e.fase !== "enviando" && e.fase !== "consultando") return e;
  if (r.resultado === "fuera_de_plazo") return { fase: "fuera_de_plazo" };
  return { fase: "confirmada", opcion: r.opcion, como: r.resultado };
}

/** Sin respuesta (red caída): reintenta el MISMO envío; agotados, consulta el estado. */
export function alFallarRed(e: Envio): Envio {
  if (e.fase !== "enviando") return e;
  if (e.reintentos < REINTENTOS_MS.length) return { ...e, reintentos: e.reintentos + 1 };
  return { fase: "consultando", pendiente: { opcion: e.opcion, idIntento: e.idIntento } };
}

/** La estimación llegó a cero sin toque: se bloquea y se consulta el estado oficial. */
export function alVencerEstimacion(e: Envio): Envio {
  return e.fase === "abierta" ? { fase: "consultando", pendiente: null } : e;
}

/** Lo que dijo trivia_estado. Si la pregunta sigue abierta en el servidor, la
 *  estimación fue pesimista: con un envío pendiente se reintenta igual (mismo id
 *  y misma opción); sin envío, se vuelve a habilitar. */
export function alConsultar(e: Envio, f: FilaServidor): Envio {
  if (e.fase !== "consultando") return e;
  if (f.estado === "respondida") return { fase: "confirmada", opcion: f.opcion, como: e.pendiente?.opcion === f.opcion ? "recuperada" : "ya_respondida" };
  if (f.estado === "vencida" || f.estado === "agotada") return { fase: "fuera_de_plazo" };
  return e.pendiente ? { fase: "enviando", ...e.pendiente, reintentos: 0 } : ABIERTA;
}

/** ¿Se pueden tocar las opciones? */
export const opcionesHabilitadas = (e: Envio): boolean => e.fase === "abierta";

/** Texto de estado. Nunca promete la llegada a tiempo. */
export function textoEstado(e: Envio): string {
  switch (e.fase) {
    case "abierta": return "";
    case "enviando": return "Enviando tu respuesta…";
    case "consultando": return "Confirmando con el servidor…";
    case "confirmada": return "Respuesta registrada.";
    case "fuera_de_plazo": return "Llegó fuera de tiempo: cuenta como agotada.";
  }
}
