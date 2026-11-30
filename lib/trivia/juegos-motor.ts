// «Yump Play» · los tres modos de juego detrás de una misma interfaz. Apto para el
// cliente y sin React, para poder probarlo con node --test.
//
//   - CUENTA: la partida competitiva, en la base (migración 026).
//   - INVITADO (P-10): sin escribir en la base; el estado viaja en un token firmado
//     que se guarda en el registro local (lib/trivia/intentos-nucleo.ts). El
//     bloqueo diario es local; el reloj lo fija el servidor.
//   - ARCHIVO (E-05): tandas cerradas, jugadas en el dispositivo, sin servidor ni
//     ranking. Las soluciones ya son públicas.
// La pantalla (components/juegos/trivia/Recorrido.tsx) no sabe cuál es cuál.

import type { ClienteTrivia, ConMuestra, PreguntaEntregada, RespuestaServidor, Resultado, ResultadoListo, TandaArchivo } from "./cliente.ts";
import { leerCargaInvitado } from "./cliente.ts";
import { actualizarInvitado, leerIntentos, type Store } from "./intentos-nucleo.ts";
import type { Paso } from "./juego-nucleo.ts";
import type { FilaServidor } from "./reloj-nucleo.ts";
import { totalDecimas } from "./tiempo-nucleo.ts";

export type Modo = "competitiva" | "invitado" | "archivo";

export interface Juego {
  modo: Modo;
  /** Id del desafío, para el enlace de compartir (null si no se conoce). */
  desafio: number | null;
  entregar(orden: number): Promise<ConMuestra<PreguntaEntregada>>;
  responder(orden: number, opcion: string, idIntento: string): Promise<RespuestaServidor>;
  /** Estado oficial de una pregunta; `restanteMs` es la estimación local (para los modos sin servidor que consultar). */
  fila(orden: number, restanteMs: number): Promise<{ fila: FilaServidor; venceEn?: string; servidorAhora?: string; muestra?: { enviadoLocalMs: number; recibidoLocalMs: number } }>;
  resultado(): Promise<Resultado>;
}

const ahora = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

// ---------------- Cuenta ----------------
export function juegoDeCuenta(api: ClienteTrivia, partida: string, desafio: number | null = null): Juego {
  return {
    modo: "competitiva",
    desafio,
    entregar: (orden) => api.entregar(partida, orden),
    responder: (orden, opcion, id) => api.responder(partida, orden, opcion, id),
    async fila(orden) {
      const enviadoLocalMs = ahora();
      const e = await api.estado(partida);
      const f = e.preguntas.find((x) => x.orden === orden);
      const muestra = { enviadoLocalMs, recibidoLocalMs: ahora() };
      if (f?.estado === "respondida") return { fila: { estado: "respondida", opcion: f.opcion! } };
      if (f?.estado === "vencida" || f?.estado === "agotada") return { fila: { estado: f.estado } };
      return { fila: { estado: "entregada" }, venceEn: f?.vence_en, servidorAhora: e.servidor_ahora, muestra };
    },
    resultado: () => api.resultado(partida),
  };
}

// ---------------- Invitado ----------------
/** Qué hacer al retomar un intento de invitado guardado en el dispositivo. */
export function pasoInvitado(token: string | null | undefined): Paso {
  const c = token ? leerCargaInvitado(token) : null;
  if (!c) return { tipo: "entregar", orden: 1, reanuda: false };
  if (c.r[String(c.n)]) return c.n >= 5 ? { tipo: "resultado" } : { tipo: "ofrecer-seguir", orden: c.n + 1 };
  return { tipo: "entregar", orden: c.n, reanuda: true };   // la misma, con su reloj original
}

export function juegoDeInvitado(api: ClienteTrivia, store: Store | null, desafio: string): Juego {
  let token: string | null = leerIntentos(store)[desafio]?.token ?? null;
  const guardar = (t: string) => { token = t; actualizarInvitado(store, desafio, { token: t, estado: "en-curso" }); };
  return {
    modo: "invitado",
    desafio: Number(desafio) || null,
    async entregar(orden) {
      const r = await api.invitadoEntregar(token, orden);
      guardar(r.valor.token);
      return r;
    },
    async responder(_orden, opcion) {
      if (!token) throw new Error("sin token");
      const r = await api.invitadoResponder(token, opcion);
      guardar(r.token);
      return r;
    },
    async fila(orden, restanteMs) {
      // El servidor no guarda nada del invitado: lo oficial es lo que dice el token.
      const c = token ? leerCargaInvitado(token) : null;
      const r = c?.r[String(orden)];
      if (r) return { fila: r.op ? { estado: "respondida", opcion: r.op } : { estado: "agotada" } };
      return { fila: restanteMs <= 0 ? { estado: "vencida" } : { estado: "entregada" } };
    },
    async resultado() {
      if (!token) throw new Error("sin token");
      const r = await api.invitadoResultado(token);
      if (r.listo) actualizarInvitado(store, desafio, { estado: "terminada", resultado: { aciertos: r.aciertos, decimas: r.total_decimas, completa: r.no_entregadas === 0 } });
      return r;
    },
  };
}

// ---------------- Archivo ----------------
/** Mezcla para una partida (D-07); en el archivo la hace el dispositivo. */
export function mezclar<T>(xs: readonly T[], azar: () => number = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Resultado del archivo con las mismas reglas que el competitivo: sin respuesta suma
 *  el plazo completo, la anulada no suma nada, el total se redondea una vez. */
export function resultadoDeArchivo(t: TandaArchivo, respuestas: Record<number, { op: string | null; us: number | null }>): ResultadoListo {
  const preguntas = t.preguntas.map((p) => {
    const r = respuestas[p.orden];
    const op = r?.op ?? null;
    const us = op ? (r!.us ?? t.plazo_ms * 1000) : t.plazo_ms * 1000;
    const estado = p.anulada ? "anulada" as const : !op ? "agotada" as const : op === p.correcta ? "correcta" as const : "incorrecta" as const;
    return {
      orden: p.orden, texto: p.texto, estado, entregada: !!r, opcion: op, correcta: p.correcta, opciones: p.opciones,
      explicacion: p.explicacion, fuente_nombre: p.fuente_nombre, fuente_url: p.fuente_url, titulos: p.titulos,
      motivo_anulacion: p.motivo_anulacion, us: p.anulada ? null : us,
    };
  });
  const validas = preguntas.filter((p) => p.estado !== "anulada").map((p) => p.us as number);
  return {
    listo: true, fecha: t.fecha, aciertos: preguntas.filter((p) => p.estado === "correcta").length,
    total_us: validas.reduce((a, b) => a + b, 0), total_decimas: totalDecimas(validas),
    no_entregadas: preguntas.filter((p) => !p.entregada).length, anuladas: preguntas.filter((p) => p.estado === "anulada").length, preguntas,
  };
}

export function juegoDeArchivo(t: TandaArchivo, reloj: () => number = Date.now, azar: () => number = Math.random): Juego {
  const entregas: Record<number, { e: number; x: number; opciones: { id: string; texto: string }[] }> = {};
  const respuestas: Record<number, { op: string | null; us: number | null }> = {};
  const pregunta = (orden: number): PreguntaEntregada => {
    const p = t.preguntas.find((q) => q.orden === orden)!;
    const en = entregas[orden];
    return {
      orden, texto: p.texto, opciones: en.opciones, entregada_en: new Date(en.e).toISOString(), vence_en: new Date(en.x).toISOString(),
      plazo_ms: t.plazo_ms, servidor_ahora: new Date(reloj()).toISOString(), reentrega: false, estado: "entregada",
    };
  };
  return {
    modo: "archivo",
    desafio: t.desafio ?? null,
    async entregar(orden) {
      if (!entregas[orden]) {
        const e = reloj();
        entregas[orden] = { e, x: e + t.plazo_ms, opciones: mezclar(t.preguntas.find((q) => q.orden === orden)!.opciones.map(({ id, texto }) => ({ id, texto })), azar) };
      }
      const m = ahora();
      return { valor: pregunta(orden), enviadoLocalMs: m, recibidoLocalMs: m };
    },
    async responder(orden, opcion) {
      if (respuestas[orden]) return respuestas[orden].op ? { resultado: "recuperada", orden, opcion: respuestas[orden].op!, recibida_en: "", ms: 0 } : { resultado: "fuera_de_plazo", orden, vence_en: "", t0: "" };
      const t0 = reloj(), en = entregas[orden];
      if (t0 <= en.x) { respuestas[orden] = { op: opcion, us: Math.round((t0 - en.e) * 1000) }; return { resultado: "aceptada", orden, opcion, recibida_en: new Date(t0).toISOString(), ms: t0 - en.e }; }
      respuestas[orden] = { op: null, us: null };
      return { resultado: "fuera_de_plazo", orden, vence_en: new Date(en.x).toISOString(), t0: new Date(t0).toISOString() };
    },
    async fila(orden, restanteMs) {
      const r = respuestas[orden];
      if (r) return { fila: r.op ? { estado: "respondida", opcion: r.op } : { estado: "agotada" } };
      if (restanteMs <= 0) { respuestas[orden] = { op: null, us: null }; return { fila: { estado: "vencida" } }; }
      return { fila: { estado: "entregada" } };
    },
    async resultado() { return resultadoDeArchivo(t, respuestas); },
  };
}
