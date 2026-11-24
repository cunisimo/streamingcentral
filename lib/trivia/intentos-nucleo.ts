// «Yump Play» · intento diario de la trivia. PURO y apto para el cliente.
//
// Regla confirmada por el dueño el 21/11/2026 (docs/YUMP-PLAY.md §3.3 y P-10):
//   - con cuenta, un intento competitivo por desafío, controlado por el servidor;
//   - como invitado, un intento por desafío en ese navegador o instalación, que
//     se registra AL EMPEZAR y no se convierte en competitivo si después se
//     inicia sesión;
//   - si la cuenta ya tenía partida competitiva, se recupera ESA.
//
// Este módulo decide qué corresponde y guarda el registro local del invitado.
// NO es una barrera de seguridad: el bloqueo del invitado lo hace el cliente y
// se saltea con otro dispositivo, datos borrados o un cliente modificado
// (limitación aceptada). La unicidad competitiva la garantiza la base.
//
// El registro sigue el patrón de lib/sala/token-store.ts: se escribe ANTES de
// la primera solicitud, todo acceso al storage va en try/catch y, si el storage
// falla, la pestaña sigue con una copia en memoria.

import { diasEntre } from "./editorial-nucleo.ts";

/** Clave del registro. Dato del DISPOSITIVO, no de la cuenta: no se borra al
 *  cerrar sesión ni con la baja (va en CLAVES_CONSERVADAS de limpieza-local). */
export const CLAVE_INTENTOS = "yump:jugar:intentos";
/** Las entradas de desafíos más viejos que esto se podan al escribir. 40 días
 *  alcanzan para la racha local del invitado (P-08) y siguen siendo pocos bytes. */
export const DIAS_CONSERVADOS = 40;

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export type OrigenIntento = "invitado" | "cuenta";
export type EstadoIntento = "iniciando" | "en-curso" | "terminada";

export interface RegistroIntento {
  origen: OrigenIntento;
  /** Fecha del desafío (YYYY-MM-DD, día argentino): sirve para podar. */
  fecha: string;
  /** Sólo el invitado lleva estado y token; la cuenta deja una marca. */
  estado?: EstadoIntento;
  /** Último token firmado del invitado: con él se retoma sin reiniciar el reloj. */
  token?: string;
  /** `completa`: las 5 entregadas (para la racha local, P-08); sin ella, abandono. */
  resultado?: { aciertos: number; decimas: number; completa?: boolean };
}

export type Registros = Record<string, RegistroIntento>;

export type Decision =
  | "retomar-competitiva"  // la cuenta tiene partida sin terminar: se recupera la original
  | "ver-competitiva"      // la cuenta ya terminó este desafío
  | "seguir-invitado"      // el entorno empezó como invitado: se sigue SIN competir
  | "ver-invitado"         // el entorno terminó como invitado: sólo resultado
  | "usado-por-cuenta"     // sin sesión, y el entorno ya lo jugó con una cuenta
  | "libre";

export interface EntradaDecision {
  conSesion: boolean;
  /** Lo que dice el servidor de la partida competitiva de ESTA cuenta (null: no hay o sin sesión). */
  competitiva: { terminada: boolean } | null;
  /** El registro local de este desafío, si hay. */
  local: RegistroIntento | null;
}

/** Precedencia de la regla: 1) competitiva de la cuenta, 2) invitado del
 *  entorno, 3) sin sesión y el entorno ya compitió, 4) libre. */
export function decidirIntento(e: EntradaDecision): Decision {
  if (e.conSesion && e.competitiva) return e.competitiva.terminada ? "ver-competitiva" : "retomar-competitiva";
  if (e.local?.origen === "invitado") return e.local.estado === "terminada" ? "ver-invitado" : "seguir-invitado";
  if (e.local?.origen === "cuenta" && !e.conSesion) return "usado-por-cuenta";
  return "libre";
}

/** ¿Puede esta sesión EMPEZAR un intento nuevo de este desafío? */
export const puedeEmpezar = (d: Decision): boolean => d === "libre";
/** ¿El intento en pantalla cuenta para el ranking? Sólo el competitivo. */
export const esCompetitiva = (d: Decision): boolean => d === "retomar-competitiva" || d === "ver-competitiva";

// ---------- Registro local ----------

const ORIGENES: readonly string[] = ["invitado", "cuenta"];
const ESTADOS: readonly string[] = ["iniciando", "en-curso", "terminada"];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function sanear(x: unknown): Registros {
  const out: Registros = {};
  if (!x || typeof x !== "object" || Array.isArray(x)) return out;
  for (const [id, v] of Object.entries(x as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const r = v as Record<string, unknown>;
    if (typeof r.origen !== "string" || !ORIGENES.includes(r.origen)) continue;
    if (typeof r.fecha !== "string" || !FECHA.test(r.fecha)) continue;
    const reg: RegistroIntento = { origen: r.origen as OrigenIntento, fecha: r.fecha };
    // Sólo lo necesario para controlar el intento (decisión del dueño, 21/11/2026):
    // la marca de cuenta dice que el entorno compitió, nunca quién. Cualquier otro
    // campo (id, correo, alias…) se descarta al leer y no vuelve a escribirse.
    if (reg.origen === "cuenta") { out[id] = reg; continue; }
    if (typeof r.estado === "string" && ESTADOS.includes(r.estado)) reg.estado = r.estado as EstadoIntento;
    if (typeof r.token === "string" && r.token.length <= 4096) reg.token = r.token;
    const res = r.resultado as Record<string, unknown> | undefined;
    if (res && Number.isInteger(res.aciertos) && Number.isFinite(res.decimas)) {
      reg.resultado = { aciertos: res.aciertos as number, decimas: res.decimas as number };
      if (typeof res.completa === "boolean") reg.resultado.completa = res.completa;
    }
    // Un invitado sin estado se trata como en curso: nunca como libre.
    if (reg.origen === "invitado" && !reg.estado) reg.estado = "en-curso";
    out[id] = reg;
  }
  return out;
}

/** Copia en memoria: si el storage lanza, el bloqueo sigue en esta pestaña.
 *  Se usa SÓLO cuando el storage falló (al leer o al escribir): con el storage
 *  sano y vacío, vacío es la verdad (otro store, datos borrados). */
const memoria: { valor: Registros | null; storageFallo: boolean } = { valor: null, storageFallo: false };
const deMemoria = (): Registros => ({ ...(memoria.valor ?? {}) });

export function leerIntentos(store: Store | null): Registros {
  let crudo: string | null;
  try {
    if (!store) return deMemoria();
    crudo = store.getItem(CLAVE_INTENTOS);
  } catch { return deMemoria(); }
  if (crudo == null) return memoria.storageFallo ? deMemoria() : {};
  try { return sanear(JSON.parse(crudo)); } catch { return {}; }
}

export function podar(r: Registros, hoy: string, dias = DIAS_CONSERVADOS): Registros {
  const out: Registros = {};
  for (const [id, v] of Object.entries(r)) if (diasEntre(v.fecha, hoy) <= dias) out[id] = v;
  return out;
}

function escribir(store: Store | null, r: Registros): void {
  memoria.valor = { ...r };
  try {
    if (!store) { memoria.storageFallo = true; return; }
    store.setItem(CLAVE_INTENTOS, JSON.stringify(r));
  } catch { memoria.storageFallo = true; /* queda en memoria */ }
}

/** Registra el INICIO de un intento de invitado, antes de pedir la pregunta 1.
 *  Devuelve false si el desafío ya tiene registro en este entorno: no se empieza. */
export function registrarInicioInvitado(store: Store | null, desafioId: string, fecha: string, hoy: string): boolean {
  const r = leerIntentos(store);
  if (r[desafioId]) return false;
  escribir(store, { ...podar(r, hoy), [desafioId]: { origen: "invitado", fecha, estado: "iniciando" } });
  return true;
}

/** Guarda el último token o el resultado del invitado. Nunca cambia el origen. */
export function actualizarInvitado(store: Store | null, desafioId: string, cambio: { token?: string; estado?: EstadoIntento; resultado?: RegistroIntento["resultado"] }): boolean {
  const r = leerIntentos(store);
  const actual = r[desafioId];
  if (!actual || actual.origen !== "invitado") return false;
  // Un intento terminado no vuelve atrás.
  const estado = actual.estado === "terminada" ? "terminada" : (cambio.estado ?? actual.estado);
  escribir(store, { ...r, [desafioId]: { ...actual, ...cambio, estado } });
  return true;
}

/** Marca que este entorno empezó el desafío con una cuenta. No pisa un
 *  registro de invitado: ese intento sigue siendo el del entorno. */
export function marcarInicioCuenta(store: Store | null, desafioId: string, fecha: string, hoy: string): void {
  const r = leerIntentos(store);
  if (r[desafioId]) return;
  escribir(store, { ...podar(r, hoy), [desafioId]: { origen: "cuenta", fecha } });
}

/** Sólo para pruebas. */
export function _reiniciarMemoria(): void { memoria.valor = null; memoria.storageFallo = false; }
