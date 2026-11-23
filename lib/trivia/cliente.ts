// «Yump Play» · cliente de la trivia competitiva. Apto para el cliente.
//
// Llama a las funciones de la migración 026 DIRECTO por Supabase con la sesión
// de la cuenta (como las salas), no por una ruta de Vercel: así el arranque en
// frío de una función de Vercel no cae dentro del tiempo medido (P-07).
// Ningún tiempo del cliente viaja a la base. Lo único que se mide acá es la ida
// y vuelta de la entrega, para ESTIMAR el reloj visible (reloj-nucleo.ts).

export interface Rpc {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export interface Hoy {
  hay_desafio: boolean;
  fecha: string;
  desafio?: number;
  plazo_ms?: number;
  /** Partida competitiva de ESTA cuenta para hoy, si existe (null sin sesión o sin partida). */
  partida?: string | null;
  /** P-04: partida del desafío ANTERIOR ya empezada y sin terminar; se puede continuar hasta su cierre (00:30). */
  anterior?: { partida: string; desafio: number; fecha: string; cierre: string } | null;
}

export interface Opcion { id: string; texto: string }

export interface PreguntaEntregada {
  orden: number;
  texto: string;
  opciones: Opcion[];
  entregada_en: string;
  vence_en: string;
  plazo_ms: number;
  servidor_ahora: string;
  reentrega: boolean;
  estado: "entregada" | "respondida" | "agotada";
}

export type RespuestaServidor =
  | { resultado: "aceptada" | "recuperada" | "ya_respondida"; orden: number; opcion: string; recibida_en: string; ms: number }
  | { resultado: "fuera_de_plazo"; orden: number; vence_en: string; t0: string };

export interface FilaEstado {
  orden: number;
  estado: "entregada" | "vencida" | "respondida" | "agotada";
  opcion: string | null;
  entregada_en: string;
  vence_en: string;
  recibida_en: string | null;
}

export interface EstadoPartida {
  partida: string; preguntas: FilaEstado[]; servidor_ahora: string; terminada: boolean;
  /** Fecha del desafío (a ella y a su mes pertenece la partida) y su cierre, 00:30 del día siguiente (P-04). */
  fecha: string; cierre: string; cerrada: boolean;
}

export interface ResultadoPregunta {
  orden: number;
  texto: string;
  estado: "correcta" | "incorrecta" | "agotada";
  opcion: string | null;
  correcta: string;
  opciones: Opcion[];
  explicacion: string;
  fuente_nombre: string | null;
  fuente_url: string | null;
  /** false: nunca se entregó (abandono, P-01). Suma cero y el plazo completo. */
  entregada: boolean;
  us: number;
}

export type Resultado =
  | { listo: false; preguntas_cerradas: number; reintentar_desde: string | null; servidor_ahora: string }
  /** Sin entregas: el intento no se consumió (P-01). */
  | { listo: false; jugada: false; fecha: string; servidor_ahora: string }
  | { listo: true; fecha: string; aciertos: number; total_us: number; total_decimas: number; no_entregadas: number; preguntas: ResultadoPregunta[] };

/** Error de la base con su código (`trivia_pregunta_futura`, `trivia_sin_sesion`…). */
export class ErrorTrivia extends Error {
  codigo: string;
  constructor(codigo: string, mensaje: string) { super(mensaje); this.name = "ErrorTrivia"; this.codigo = codigo; }
}

const CODIGO = /\btrivia_[a-z_]+\b/;

async function llamar<T>(sb: Rpc, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    const codigo = error.message.match(CODIGO)?.[0] ?? "error_red";
    throw new ErrorTrivia(codigo, error.message);
  }
  return data as T;
}

/** Instantes locales de la llamada de entrega, para anclar el reloj visible. */
export interface ConMuestra<T> { valor: T; enviadoLocalMs: number; recibidoLocalMs: number }

export function clienteTrivia(sb: Rpc, ahora: () => number = () => performance.now()) {
  return {
    hoy: () => llamar<Hoy>(sb, "trivia_hoy"),
    empezar: (desafio: number) => llamar<{ partida: string; nueva: boolean; plazo_ms: number }>(sb, "trivia_empezar", { p_desafio: desafio }),
    async entregar(partida: string, orden: number): Promise<ConMuestra<PreguntaEntregada>> {
      const enviadoLocalMs = ahora();
      const valor = await llamar<PreguntaEntregada>(sb, "trivia_entregar", { p_partida: partida, p_orden: orden });
      return { valor, enviadoLocalMs, recibidoLocalMs: ahora() };
    },
    responder: (partida: string, orden: number, opcion: string, idIntento: string) =>
      llamar<RespuestaServidor>(sb, "trivia_responder", { p_partida: partida, p_orden: orden, p_opcion: opcion, p_id_intento: idIntento }),
    estado: (partida: string) => llamar<EstadoPartida>(sb, "trivia_estado", { p_partida: partida }),
    resultado: (partida: string) => llamar<Resultado>(sb, "trivia_resultado", { p_partida: partida }),
  };
}

export type ClienteTrivia = ReturnType<typeof clienteTrivia>;
