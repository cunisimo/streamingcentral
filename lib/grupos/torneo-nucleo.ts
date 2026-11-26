// «Yump Play» · etapa 3: grupos y torneos privados. PURO y apto para el cliente.
//
// 🔴 PROPUESTA, NO REGLA APROBADA. Las funciones de período, estado y alcance
// de este módulo modelan las RECOMENDACIONES de docs/YUMP-PLAY-ETAPA3.md §3,
// que el dueño todavía no aprobó. Hoy sólo las usa el prototipo navegable
// (`/revision-local/grupos`) para mostrar fechas coherentes. No hay backend que
// las aplique: cuando el dueño decida, la autoridad será la base (como en 026 y
// 027) y esto se ajusta a lo aprobado.
//
// Lo que SÍ está definido por el dueño y se modela tal cual:
//   - duraciones: una semana (7 días), medio mes (15 días) o un mes completo;
//   - el mensaje de invitación (estructura textual del 23/11 y del 26/11);
//   - la clasificación: más aciertos y, a igualdad, menor tiempo total.
//
// Fechas: siempre `YYYY-MM-DD` del DÍA ARGENTINO (CLAUDE.md, convenciones). La
// aritmética usa UTC sólo como calendario, nunca para decidir qué día es hoy.
import { SITIO_PUBLICO, type MensajeCompartir } from "../compartir.ts";

export type Duracion = "semana" | "quincena" | "mes";
export type EstadoTorneo = "pendiente" | "activo" | "en_revision" | "terminado";

/** Juego al que pertenece un torneo. Hoy sólo la trivia; el campo existe para que cada
 *  torneo y cada clasificación identifiquen su juego (pedido del dueño, 26/11). */
export type JuegoTorneo = "trivia";
export const NOMBRE_JUEGO: Record<JuegoTorneo, string> = { trivia: "Trivia Yump" };

export interface Periodo { inicio: string; fin: string; dias: number }

export const LIMITES = Object.freeze({ integrantes: 50, creados: 3, pertenencia: 5, nombre: 32 });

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

/** PROPUESTA §3.2: el torneo empieza, como pronto, el día argentino SIGUIENTE a su creación. */
export function inicioMinimo(hoy: string): string {
  return sumarDias(hoy, 1);
}

/** PROPUESTA §3.2: se puede programar hasta 14 días adelante (semana y medio mes). */
export function iniciosPosibles(hoy: string, cantidad = 14): string[] {
  return Array.from({ length: cantidad }, (_, i) => sumarDias(hoy, i + 1));
}

/** PROPUESTA §3.1: «un mes completo» = el PRÓXIMO mes calendario, del 1 al último día. */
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

/** PROPUESTA §3.1/§3.2: el período de un torneo creado `hoy`.
 *  Semana y medio mes: días argentinos consecutivos desde `inicio` (por defecto, mañana),
 *  ambos extremos incluidos. Mes: el próximo mes calendario (ignora `inicio`). */
export function periodoTorneo(duracion: Duracion, hoy: string, inicio?: string): Periodo {
  if (duracion === "mes") return mesSiguienteCompleto(hoy);
  const desde = inicio ?? inicioMinimo(hoy);
  if (diasEntre(hoy, desde) < 1) throw new Error("un torneo empieza, como pronto, mañana");
  const dias = duracion === "semana" ? 7 : 15;
  return { inicio: desde, fin: sumarDias(desde, dias - 1), dias };
}

/** PROPUESTA §3.5. `ahora` es el instante en hora argentina como `YYYY-MM-DDTHH:MM`.
 *  - pendiente: antes de las 00:00 del primer día;
 *  - activo: desde las 00:00 del primer día hasta las 00:00 del día siguiente al último;
 *  - en revisión: 24 h más (partidas del último día que terminan hasta las 00:30 y
 *    anulaciones), el mismo margen que el cierre del ranking mensual (027);
 *  - terminado: desde las 00:00 del segundo día posterior al último. */
export function estadoTorneo(p: Periodo, ahora: string): EstadoTorneo {
  const dia = ahora.slice(0, 10);
  aUtc(dia);
  if (dia < p.inicio) return "pendiente";
  if (dia <= p.fin) return "activo";
  if (dia === sumarDias(p.fin, 1)) return "en_revision";
  return "terminado";
}

/** Cuándo pasa a terminado: las 00:00 del segundo día posterior al último (PROPUESTA §3.5). */
export function definitivoDesde(p: Periodo): string {
  return sumarDias(p.fin, 2);
}

/** PROPUESTA §3.4: cuenta un desafío si y sólo si su FECHA (día argentino del desafío,
 *  no de la partida) cae dentro del período. Nunca el acumulado del mes. */
export function desafioCuenta(p: Periodo, fechaDesafio: string): boolean {
  aUtc(fechaDesafio);
  return fechaDesafio >= p.inicio && fechaDesafio <= p.fin;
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

/** El enlace de invitación del grupo (renovable). Ruta propuesta: `/g/<token>`. */
export function urlInvitacion(token: string): string {
  return `${SITIO_PUBLICO}/g/${token}`;
}

/** Mensaje de invitación al torneo, con la ESTRUCTURA DEFINIDA POR EL DUEÑO (23/11 y 26/11).
 *  El texto va sin la url: `compartir()` la pone en su campo y WhatsApp la agrega al final. */
export function mensajeInvitacionTorneo(nombreTorneo: string, dias: number, url: string): MensajeCompartir {
  const nombre = nombreTorneo.trim();
  return {
    titulo: `Torneo "${nombre}" en Yump Play`,
    texto: `¡Hola! Sumate al torneo "${nombre}" que armé en Yump Play. 🏆\n\nSon preguntas rápidas de cine y series, una vez al día por ${dias} días, y cada segundo cuenta. Respondé rápido y mirá si me pasás en la tabla 👇`,
    url,
  };
}

/** El mensaje completo tal como se ve pegado (texto + salto + enlace). */
export function mensajeComoTexto(m: MensajeCompartir): string {
  return `${m.texto}\n${m.url}`;
}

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

/** PROPUESTA §3.5: hay campeón si al menos DOS integrantes jugaron algún desafío del
 *  período. Empate exacto en el primer puesto = campeones compartidos. */
export function campeones(filas: readonly FilaTorneo[]): FilaTorneo[] {
  if (filas.filter((f) => f.pos !== null).length < 2) return [];
  return filas.filter((f) => f.pos === 1);
}

/** PROPUESTA §3.7: los torneos de un grupo no se superponen. ¿Choca `p` con alguno? */
export function seSuperpone(p: Periodo, otros: readonly Periodo[]): boolean {
  return otros.some((o) => p.inicio <= o.fin && o.inicio <= p.fin);
}
