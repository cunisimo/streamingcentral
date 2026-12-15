// «Yump Play» · etapa 3: torneos privados de Trivia Yump. PURO y apto para el cliente.
//
// Diseño vigente (dueño, 26/11 noche): el usuario crea directamente un TORNEO e
// invita a ESE torneo. No hay grupos permanentes, ni como paso implícito: cada
// torneo tiene sus participantes, su invitación, su administración, su
// clasificación y su campeón. Entrar a un torneo no inscribe en ningún otro.
//
// REGLAS APROBADAS por el dueño el 27/11/2026 (docs/YUMP-PLAY-ETAPA3.md §1 y §3). La
// AUTORIDAD es la base (migración 028: fechas, inscripción, límites, cierre y campeón);
// este módulo calcula lo mismo para MOSTRARLO (fechas exactas antes de confirmar, días que
// faltan, «Resultados finales el…») y arma el enlace, el mensaje y la vuelta tras iniciar
// sesión. `clasificar`, `campeones` y `medallasPendientes` modelan la regla para los tests;
// la clasificación real la calcula y la congela la base.
//
// Fechas: siempre `YYYY-MM-DD` del DÍA ARGENTINO (CLAUDE.md, convenciones). La
// aritmética usa UTC sólo como calendario, nunca para decidir qué día es hoy.
import { SITIO_PUBLICO, enlaceWhatsapp, type MensajeCompartir } from "../compartir.ts";
import { destinoMundialito } from "../mundialito/nucleo.ts";

export type Duracion = "semana" | "quincena" | "mes";
export type EstadoTorneo = "pendiente" | "activo" | "en_revision" | "terminado";

/** Juego al que pertenece un torneo. Hoy sólo la trivia; el campo existe para que cada
 *  torneo y cada clasificación identifiquen su juego (pedido del dueño, 26/11). */
export type JuegoTorneo = "trivia";
export const NOMBRE_JUEGO: Record<JuegoTorneo, string> = { trivia: "Trivia Yump" };

export interface Periodo { inicio: string; fin: string; dias: number }

/** APROBADO (27/11): límites POR TORNEO y POR PERSONA (la base los aplica también con pedidos simultáneos). */
export const LIMITES = Object.freeze({
  /** Participantes de un torneo, organizador incluido. */
  participantes: 50,
  /** Torneos sin terminar (programados, en juego o en revisión) que una persona organiza a la vez. */
  organizados: 3,
  /** Torneos sin terminar en los que una persona participa a la vez, organizados incluidos. */
  participaciones: 10,
  nombre: 32,
});

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
function aUtc(iso: string): number {
  const m = ISO.exec(iso);
  if (!m) throw new Error(`fecha inválida: ${iso}`);
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (new Date(t).toISOString().slice(0, 10) !== iso) throw new Error(`fecha inválida: ${iso}`);
  return t;
}
const deUtc = (t: number) => new Date(t).toISOString().slice(0, 10);

export function sumarDias(iso: string, n: number): string {
  return deUtc(aUtc(iso) + n * 86_400_000);
}
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aUtc(hasta) - aUtc(desde)) / 86_400_000);
}
function ultimoDiaDelMes(anio: number, mes1a12: number): number {
  return new Date(Date.UTC(anio, mes1a12, 0)).getUTCDate();
}

/** APROBADO: el torneo empieza, como pronto, el día argentino SIGUIENTE a su creación. */
export function inicioMinimo(hoy: string): string {
  return sumarDias(hoy, 1);
}

/** APROBADO: se puede programar hasta 14 días adelante (semana y medio mes). */
export function iniciosPosibles(hoy: string, cantidad = 14): string[] {
  return Array.from({ length: cantidad }, (_, i) => sumarDias(hoy, i + 1));
}

/** APROBADO: «un mes completo» = el PRÓXIMO mes calendario, del 1 al último día. */
export function mesSiguienteCompleto(hoy: string): Periodo {
  const m = ISO.exec(hoy);
  if (!m) throw new Error(`fecha inválida: ${hoy}`);
  let anio = Number(m[1]);
  let mes = Number(m[2]) + 1;
  if (mes === 13) { mes = 1; anio += 1; }
  const dias = ultimoDiaDelMes(anio, mes);
  const mm = String(mes).padStart(2, "0");
  return { inicio: `${anio}-${mm}-01`, fin: `${anio}-${mm}-${String(dias).padStart(2, "0")}`, dias };
}

/** APROBADO: el período de un torneo creado `hoy`.
 *  Semana y medio mes: días argentinos consecutivos desde `inicio` (por defecto, mañana),
 *  ambos extremos incluidos. Mes: el próximo mes calendario (ignora `inicio`). */
export function periodoTorneo(duracion: Duracion, hoy: string, inicio?: string): Periodo {
  if (duracion === "mes") return mesSiguienteCompleto(hoy);
  const desde = inicio ?? inicioMinimo(hoy);
  if (diasEntre(hoy, desde) < 1) throw new Error("un torneo empieza, como pronto, mañana");
  const dias = duracion === "semana" ? 7 : 15;
  return { inicio: desde, fin: sumarDias(desde, dias - 1), dias };
}

/** APROBADO (§3.4). `ahora` es el instante en hora argentina como `YYYY-MM-DDTHH:MM`.
 *  - pendiente: antes de las 00:00 del primer día;
 *  - activo: desde las 00:00 del primer día hasta las 00:00 del día siguiente al último;
 *  - en revisión («Finalizando»): hasta las 00:00 del segundo día posterior al último;
 *  - terminado: desde ahí (la base lo cierra en la primera lectura posterior). */
export function estadoTorneo(p: Periodo, ahora: string): EstadoTorneo {
  const dia = ahora.slice(0, 10);
  aUtc(dia);
  if (dia < p.inicio) return "pendiente";
  if (dia <= p.fin) return "activo";
  if (dia === sumarDias(p.fin, 1)) return "en_revision";
  return "terminado";
}

/** Cuándo pasa a terminado: las 00:00 del segundo día posterior al último (APROBADO). */
export function definitivoDesde(p: Periodo): string {
  return sumarDias(p.fin, 2);
}

/** DEFINIDO POR EL DUEÑO (05/12, reemplaza la regla del 27/11): se puede entrar hasta el
 *  final del ÚLTIMO día (hora argentina), también con el torneo empezado. Quien organiza
 *  puede cerrarla y reabrirla dentro de ese plazo. Finalizando y terminado: nadie entra. */
export function inscripcionAbierta(p: Periodo, ahora: string, abiertaPorOrganizador: boolean): boolean {
  if (!abiertaPorOrganizador) return false;
  const e = estadoTorneo(p, ahora);
  return e === "pendiente" || e === "activo";
}

/** Primer día que cuenta para un participante: el inicio, o el día argentino en que se sumó
 *  si fue después (`torneo_desde` en la migración 031). */
export function primerDiaQueCuenta(p: Periodo, diaDeIngreso: string): string {
  aUtc(diaDeIngreso);
  return diaDeIngreso > p.inicio ? diaDeIngreso : p.inicio;
}

/** Cuenta un desafío si y sólo si su FECHA (día argentino del desafío, no de la partida)
 *  cae entre el primer día que cuenta para esa persona y el último del torneo. Nunca el
 *  acumulado del mes. Quien entra tarde (05/12) suma desde su día de ingreso, y la trivia de
 *  ese día cuenta aunque la haya jugado antes de sumarse. */
export function desafioCuenta(p: Periodo, fechaDesafio: string, diaDeIngreso?: string): boolean {
  aUtc(fechaDesafio);
  const desde = diaDeIngreso ? primerDiaQueCuenta(p, diaDeIngreso) : p.inicio;
  return fechaDesafio >= desde && fechaDesafio <= p.fin;
}

/** Día del torneo (1…dias) para una fecha dentro del período; null fuera. */
export function diaDelTorneo(p: Periodo, hoy: string): number | null {
  const d = diasEntre(p.inicio, hoy) + 1;
  return d >= 1 && d <= p.dias ? d : null;
}

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «vie 27/11» */
export function fechaCorta(iso: string): string {
  const t = aUtc(iso);
  const d = new Date(t);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}
/** «27 de noviembre» */
export function fechaLarga(iso: string): string {
  const d = new Date(aUtc(iso));
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}
/** «Del vie 27/11 al jue 3/12 · 7 días» */
export function textoPeriodo(p: Periodo): string {
  return `Del ${fechaCorta(p.inicio)} al ${fechaCorta(p.fin)} · ${p.dias} días`;
}
/** «Diciembre 2026» para un período mensual. */
export function nombreMes(p: Periodo): string {
  const d = new Date(aUtc(p.inicio));
  const n = MESES[d.getUTCMonth()];
  return `${n[0].toUpperCase()}${n.slice(1)} ${d.getUTCFullYear()}`;
}

/** APROBADO (§3.6): ¿puede esta persona crear otro torneo? Sólo cuentan los que organiza
 *  y todavía no terminaron. */
export function puedeCrear(organizadosSinTerminar: number, participacionesSinTerminar: number): boolean {
  return organizadosSinTerminar < LIMITES.organizados && participacionesSinTerminar < LIMITES.participaciones;
}

// ------------------------------------------------------------------ Invitación

/** Token de invitación: 12 caracteres url-safe (lo genera la base; acá sólo se valida). */
export const TOKEN_INVITACION = /^[A-Za-z0-9_-]{8,32}$/;

/** El enlace público de invitación de UN torneo (renovable): `/torneo/<token>`. */
export function urlInvitacion(token: string): string {
  return `${SITIO_PUBLICO}/torneo/${token}`;
}

/** La ruta interna de la invitación (fija, apta para el export de Capacitor). */
export function rutaInvitacion(token: string): string {
  return `/jugar/torneos/invitacion/?c=${encodeURIComponent(token)}`;
}

/** Android y enlaces (§7): a dónde vuelve `/cuenta?volver=…` después de iniciar
 *  sesión o de confirmar el correo. SÓLO una invitación a torneo con un token bien
 *  formado; cualquier otra cosa (otra ruta, otro host, `//`, esquemas) → null y se usa
 *  el destino de siempre. Es una lista blanca, no una lista negra. */
export function destinoTrasLogin(volver: string | null | undefined): string | null {
  if (!volver) return null;
  // Mundialito Yump (13/12/2026): volver al cruce o al mundial donde se pidió votar.
  if (volver.startsWith("/jugar/mundialito")) return destinoMundialito(volver);
  const m = /^\/jugar\/torneos\/invitacion\/?\?c=([^&#]+)$/.exec(volver);
  if (!m) return null;
  let token: string;
  try { token = decodeURIComponent(m[1]); } catch { return null; }
  return TOKEN_INVITACION.test(token) ? rutaInvitacion(token) : null;
}

/** Mensaje de invitación al torneo, con la ESTRUCTURA DEFINIDA POR EL DUEÑO (23/11 y 26/11).
 *  Texto plano. El cuerpo va sin la url; `mensajeComoTexto` y WhatsApp la agregan al final. */
export function mensajeInvitacionTorneo(nombreTorneo: string, dias: number, url: string): MensajeCompartir {
  const nombre = nombreTorneo.trim();
  return {
    titulo: `Torneo "${nombre}" en Yump Play`,
    texto: `¡Hola! Sumate al torneo "${nombre}" que armé en Yump Play. 🏆\n\nSon preguntas rápidas de cine y series, una vez al día por ${dias} días, y cada segundo cuenta. Respondé rápido y mirá si me pasás en la tabla 👇`,
    url,
  };
}

/** El mensaje completo tal como llega (texto + salto + enlace). */
export function mensajeComoTexto(m: MensajeCompartir): string {
  return `${m.texto}\n${m.url}`;
}

export type ResultadoWhatsapp = "abierto" | "bloqueado";

export interface DepsWhatsapp {
  /** Contenedor Android: el WebView entrega la navegación a Android (Intent VIEW). */
  esNativo?: boolean;
  /** `window.open` (web). Devuelve null si el navegador bloqueó la ventana. */
  abrirVentana?: (url: string) => { opener: unknown } | null;
  /** `location.assign` (nativo). */
  navegar?: (url: string) => void;
}

/** «Enviar por WhatsApp»: abre WhatsApp con el mensaje COMPLETO y el enlace preparados
 *  (`wa.me/?text=`, sin destinatario: la persona elige a quién y confirma en WhatsApp).
 *
 *  Devuelve sólo si se PUDO ABRIR, nunca si se envió: Yump no se entera de a quién ni
 *  de si se mandó, y no marca nada como enviado.
 *  - Web: `window.open` SIN `noopener` (con `noopener` devuelve null siempre y no se
 *    podría distinguir un bloqueo); se corta el `opener` después. null o excepción →
 *    "bloqueado", y la pantalla ofrece otras formas de compartir.
 *  - Contenedor Android: se navega a `wa.me`; el WebView de Capacitor no la carga y la
 *    entrega a Android, que abre WhatsApp o el navegador. ⚠️ No verificado en teléfono;
 *    si no hay ninguna app que la abra, Capacitor descarta el error sin avisar, así que
 *    la pantalla muestra SIEMPRE las alternativas, no sólo ante un "bloqueado". */
export function abrirWhatsapp(m: MensajeCompartir, deps: DepsWhatsapp = {}): ResultadoWhatsapp {
  const url = enlaceWhatsapp(m);
  try {
    if (deps.esNativo) {
      (deps.navegar ?? ((u: string) => window.location.assign(u)))(url);
      return "abierto";
    }
    const w = (deps.abrirVentana ?? ((u: string) => window.open(u, "_blank")))(url);
    if (!w) return "bloqueado";
    try { w.opener = null; } catch { /* ventana de otro origen: ya está aislada */ }
    return "abierto";
  } catch {
    return "bloqueado";
  }
}

// ------------------------------------------------------------------ Clasificación

export interface TotalJugador {
  id: string;
  nombre: string | null;
  avatar: string | null;
  /** Suma de aciertos de los desafíos del período (sin anuladas). */
  aciertos: number;
  /** Suma de tiempos, ya en décimas (la base suma microsegundos y redondea una vez). */
  decimas: number;
  /** Partidas del período: contexto, no puntúa. 0 = sin puesto. */
  partidas: number;
  yo?: boolean;
  eliminada?: boolean;
}
export interface FilaTorneo extends TotalJugador { pos: number | null; empate: boolean }

/** Clasificación de un torneo (REGLA CONFIRMADA de la trivia): más aciertos y, a igualdad,
 *  menos tiempo total. Empate exacto = mismo puesto. Quien no jugó ningún desafío del
 *  período queda al final, sin puesto. */
export function clasificar(js: readonly TotalJugador[]): FilaTorneo[] {
  const con = js.filter((j) => j.partidas > 0).slice().sort((a, b) => b.aciertos - a.aciertos || a.decimas - b.decimas);
  const sin = js.filter((j) => j.partidas === 0).slice().sort((a, b) => (a.nombre ?? "").localeCompare(b.nombre ?? "", "es"));
  const filas: FilaTorneo[] = [];
  con.forEach((j, i) => {
    const prev = con[i - 1];
    const igualPrev = !!prev && prev.aciertos === j.aciertos && prev.decimas === j.decimas;
    const pos = igualPrev ? filas[i - 1].pos : i + 1;
    const sig = con[i + 1];
    const igualSig = !!sig && sig.aciertos === j.aciertos && sig.decimas === j.decimas;
    filas.push({ ...j, pos, empate: igualPrev || igualSig });
  });
  return [...filas, ...sin.map((j) => ({ ...j, pos: null, empate: false }))];
}

/** APROBADO (§3.4): hay medalla sólo si al menos DOS participantes distintos jugaron algún
 *  desafío del período (anotarse sin jugar no alcanza). Empate exacto en el primer puesto =
 *  campeones compartidos. Con menos de dos, el torneo termina sin campeón. */
export function campeones(filas: readonly FilaTorneo[]): FilaTorneo[] {
  if (filas.filter((f) => f.pos !== null).length < 2) return [];
  return filas.filter((f) => f.pos === 1);
}

export interface MedallaTorneo { torneo: string; usuario: string }

/** CONFIRMADO por el dueño (27/11): el campeón lo determina YUMP, nunca el organizador ni un
 *  administrador. Al cierre definitivo, las medallas que FALTAN otorgar: las de quienes
 *  quedaron primeros (todos, si hay empate exacto), menos las ya otorgadas. Idempotente: un
 *  reintento del cierre devuelve [] y no duplica reconocimientos. */
export function medallasPendientes(torneo: string, filas: readonly FilaTorneo[], otorgadas: readonly MedallaTorneo[]): MedallaTorneo[] {
  const ya = new Set(otorgadas.filter((m) => m.torneo === torneo).map((m) => m.usuario));
  return campeones(filas).filter((f) => !ya.has(f.id)).map((f) => ({ torneo, usuario: f.id }));
}
