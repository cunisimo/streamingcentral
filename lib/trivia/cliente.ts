import type { MesVitrina, PremioPropio, Ranking } from "./ranking-nucleo.ts";
import type { Duracion, InvitacionTorneo, MisTorneos, TorneoDetalle } from "../torneos/tipos.ts";
import type { Victoria } from "../vitrina/vitrina-nucleo.ts";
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
  /** E-07: interruptor remoto del área. Apagada: sin acceso ni intentos nuevos. */
  activa: boolean;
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

/** Ficha vinculada a una pregunta: el resultado enlaza a /titulo/<tipo>/<id>. */
export interface TituloResultado { tipo: "movie" | "tv"; tmdbId: number; nombre?: string; anio?: number | null }

export interface ResultadoPregunta {
  orden: number;
  texto: string;
  /** «anulada» (P-05): no suma acierto ni tiempo a nadie. */
  estado: "correcta" | "incorrecta" | "agotada" | "anulada";
  opcion: string | null;
  correcta: string;
  opciones: Opcion[];
  explicacion: string;
  fuente_nombre: string | null;
  fuente_url: string | null;
  /** false: nunca se entregó (abandono, P-01). Suma cero y el plazo completo. */
  entregada: boolean;
  titulos: TituloResultado[];
  motivo_anulacion: string | null;
  /** null si está anulada. */
  us: number | null;
}

export type Resultado =
  | { listo: false; preguntas_cerradas: number; reintentar_desde: string | null; servidor_ahora: string }
  /** Sin entregas: el intento no se consumió (P-01). */
  | { listo: false; jugada: false; fecha: string; servidor_ahora: string }
  | { listo: true; fecha: string; aciertos: number; total_us: number; total_decimas: number; no_entregadas: number; anuladas: number; preguntas: ResultadoPregunta[] };

export type ResultadoListo = Extract<Resultado, { listo: true }>;

/** Archivo (E-05): tandas cuyo período competitivo terminó. Las soluciones son públicas. */
export interface TandaArchivo {
  desafio: number; fecha: string; plazo_ms: number;
  preguntas: {
    orden: number; texto: string; opciones: Opcion[]; correcta: string; explicacion: string;
    fuente_nombre: string | null; fuente_url: string | null; titulos: TituloResultado[];
    anulada: boolean; motivo_anulacion: string | null;
  }[];
}

/** Lo que el cliente puede LEER del token del invitado (no es secreto: está firmado, no cifrado). */
export interface CargaInvitado { d: number; f: string; n: number; e: string; x: string; r: Record<string, { op: string | null }> }
export function leerCargaInvitado(token: string): CargaInvitado | null {
  try {
    const parte = token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
    const texto = typeof atob === "function" ? decodeURIComponent(escape(atob(parte))) : Buffer.from(parte, "base64").toString("utf8");
    const c = JSON.parse(texto) as CargaInvitado;
    return Number.isInteger(c.d) && Number.isInteger(c.n) && c.r && typeof c.r === "object" ? c : null;
  } catch { return null; }
}

/** Error de la base con su código (`trivia_pregunta_futura`, `trivia_sin_sesion`…). */
export class ErrorTrivia extends Error {
  codigo: string;
  constructor(codigo: string, mensaje: string) { super(mensaje); this.name = "ErrorTrivia"; this.codigo = codigo; }
}

const CODIGO = /\b(?:trivia|torneo|vitrina)_[a-z_]+\b/;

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
    // Invitado (P-10): el estado viaja en el token firmado; la base no escribe nada.
    async invitadoEntregar(token: string | null, orden: number): Promise<ConMuestra<PreguntaEntregada & { token: string }>> {
      const enviadoLocalMs = ahora();
      const valor = await llamar<PreguntaEntregada & { token: string }>(sb, "trivia_invitado_entregar", { p_token: token, p_orden: orden });
      return { valor, enviadoLocalMs, recibidoLocalMs: ahora() };
    },
    invitadoResponder: (token: string, opcion: string) =>
      llamar<RespuestaServidor & { token: string }>(sb, "trivia_invitado_responder", { p_token: token, p_opcion: opcion }),
    invitadoResultado: (token: string) => llamar<Resultado>(sb, "trivia_invitado_resultado", { p_token: token }),
    // Archivo (E-05) y estado del área (E-07).
    archivoLista: () => llamar<{ desafio: number; fecha: string }[]>(sb, "trivia_archivo_lista"),
    archivoTanda: (desafio: number) => llamar<TandaArchivo>(sb, "trivia_archivo_tanda", { p_desafio: desafio }),
    estadoArea: () => llamar<{ yump_play: boolean; mundialito?: boolean }>(sb, "juegos_estado"),
    // Etapa 2 (migración 027): ranking mensual, vitrina y Don Tito de Oro. Se piden
    // al abrir la pantalla o al terminar una partida; nunca en segundo plano.
    ranking: (mes: string | null = null, limite = 10) =>
      llamar<Ranking>(sb, "trivia_ranking", { p_mes: mes ? `${mes}-01` : null, p_limite: limite }),
    vitrina: () => llamar<MesVitrina[]>(sb, "trivia_vitrina"),
    misPremios: () => llamar<PremioPropio[]>(sb, "trivia_mis_premios"),
    premioVisto: (mes: string) => llamar<null>(sb, "trivia_premio_visto", { p_mes: `${mes}-01` }),
    // Racha propia (P-08): desafíos diarios completados seguidos. Sin puntos.
    racha: () => llamar<{ dias: number }>(sb, "trivia_racha"),
    // Etapa 3 (migración 028): torneos privados. La base aplica reglas, permisos y
    // límites; se piden al abrir una pantalla o después de una acción, nunca en
    // segundo plano.
    torneosMios: () => llamar<MisTorneos>(sb, "torneo_mis"),
    torneo: (id: string) => llamar<TorneoDetalle>(sb, "torneo_ver", { p_id: id }),
    torneoInvitacion: (token: string) => llamar<InvitacionTorneo>(sb, "torneo_invitacion", { p_token: token }),
    torneoCrear: (nombre: string, duracion: Duracion, inicio: string | null) =>
      llamar<{ id: string }>(sb, "torneo_crear", { p_nombre: nombre, p_duracion: duracion, p_inicio: inicio }),
    torneoUnirse: (token: string) => llamar<{ id: string; nuevo: boolean }>(sb, "torneo_unirse", { p_token: token }),
    torneoSalir: (id: string) => llamar<{ antes_del_inicio: boolean }>(sb, "torneo_salir", { p_id: id }),
    torneoQuitar: (id: string, usuario: string) => llamar<null>(sb, "torneo_quitar", { p_id: id, p_usuario: usuario }),
    torneoDesbloquear: (id: string, usuario: string) => llamar<null>(sb, "torneo_desbloquear", { p_id: id, p_usuario: usuario }),
    torneoTransferir: (id: string, usuario: string) => llamar<null>(sb, "torneo_transferir", { p_id: id, p_usuario: usuario }),
    torneoRenombrar: (id: string, nombre: string) => llamar<null>(sb, "torneo_renombrar", { p_id: id, p_nombre: nombre }),
    torneoInscripciones: (id: string, abierta: boolean) => llamar<null>(sb, "torneo_inscripciones", { p_id: id, p_abierta: abierta }),
    torneoRenovarEnlace: (id: string) => llamar<{ token: string }>(sb, "torneo_renovar_enlace", { p_id: id }),
    torneoCancelar: (id: string) => llamar<null>(sb, "torneo_cancelar", { p_id: id }),
    // Mi vitrina: las victorias propias de todos los juegos, una por reconocimiento.
    miVitrina: () => llamar<Victoria[]>(sb, "yump_mi_vitrina"),
  };
}

export type ClienteTrivia = ReturnType<typeof clienteTrivia>;
