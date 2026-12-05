// «Yump Play» · etapa 2: ranking mensual y Don Tito de Oro. PURO y apto para el
// cliente. La autoridad es la base (migración 027): acá sólo se da forma a lo que
// devuelve y se arma el texto para compartir.
import { SITIO_PUBLICO, type MensajeCompartir } from "../compartir.ts";

/** Una fila del ranking. `nombre` null = sin nombre comunitario (D-03 pendiente). */
export interface FilaRanking {
  pos: number;
  empate: boolean;
  aciertos: number;
  decimas: number;
  partidas: number;
  yo?: boolean;
  nombre: string | null;
  /** Id del catálogo de avatares (lib/avatares.ts), nunca una semilla ni una URL. */
  avatar: string | null;
  /** La cuenta se eliminó: el puesto se conserva sin nombre ni avatar (P-09). */
  eliminada: boolean;
  /** 030: puesto al cierre del desafío de ayer (hora argentina); null = sin referencia. Sólo
   *  viene en el mes en curso (`con_movimiento`); una base sin 030 no lo manda. */
  ayer?: number | null;
}

export type EstadoMes = "en_curso" | "en_revision" | "cerrado";

export interface Ranking {
  mes: string;            // YYYY-MM
  estado: EstadoMes;
  definitivo_desde: string;
  participantes: number;
  filas: FilaRanking[];
  yo: FilaRanking | null;
  con_sesion: boolean;
  meses: string[];
  /** 030: true sólo en el mes en curso. Sin el campo (base anterior), no se muestra movimiento. */
  con_movimiento?: boolean;
}

/** Movimiento respecto del puesto al cierre de ayer. Nunca se deduce del orden actual ni de lo
 *  guardado en un dispositivo: sale sólo de `ayer`, que calcula la base. Sin referencia →
 *  «nuevo» (no afirma que mantuvo el puesto). */
export type Movimiento = { tipo: "nuevo" } | { tipo: "igual" } | { tipo: "subio" | "bajo"; puestos: number };
export function movimiento(f: Pick<FilaRanking, "pos" | "ayer">): Movimiento {
  if (f.ayer == null) return { tipo: "nuevo" };
  const d = f.ayer - f.pos;
  return d === 0 ? { tipo: "igual" } : d > 0 ? { tipo: "subio", puestos: d } : { tipo: "bajo", puestos: -d };
}

/** Texto accesible del movimiento (el visual usa flecha + número, no sólo color). */
export function textoMovimiento(m: Movimiento): string {
  switch (m.tipo) {
    case "nuevo": return "Nuevo: sin puesto ayer";
    case "igual": return "Mismo puesto que ayer";
    case "subio": return `Subió ${m.puestos} ${m.puestos === 1 ? "puesto" : "puestos"}`;
    case "bajo": return `Bajó ${m.puestos} ${m.puestos === 1 ? "puesto" : "puestos"}`;
  }
}

export interface GanadorVitrina { aciertos: number; decimas: number; partidas: number; nombre: string | null; avatar: string | null; eliminada: boolean }
export interface MesVitrina { mes: string; ganadores: GanadorVitrina[] }

export interface PremioPropio { mes: string; aciertos: number; decimas: number; partidas: number; compartido: boolean; visto: boolean }

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function partesMes(mes: string): [number, number] {
  const m = /^(\d{4})-(\d{2})$/.exec(mes);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw new Error(`mes inválido: ${mes}`);
  return [Number(m[1]), Number(m[2])];
}

/** «noviembre 2026». */
export function mesLargo(mes: string): string {
  const [a, m] = partesMes(mes);
  return `${MESES[m - 1]} ${a}`;
}

/** «Nov 2026», para la insignia. */
export function mesCorto(mes: string): string {
  const [a, m] = partesMes(mes);
  const n = MESES[m - 1];
  return `${n[0].toUpperCase()}${n.slice(1, 3)} ${a}`;
}

/** «Noviembre 2026». */
export function mesTitulo(mes: string): string {
  const l = mesLargo(mes);
  return l[0].toUpperCase() + l.slice(1);
}

/** El mes siguiente, para «se reinicia el 1/12». */
export function mesSiguiente(mes: string): string {
  const [a, m] = partesMes(mes);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}

/** Tiempo acumulado del mes: décimas → «h:mm:ss,d», «m:ss,d» o «s,d s» (con coma). */
export function tiempoMes(decimas: number): string {
  if (!Number.isSafeInteger(decimas) || decimas < 0) throw new Error("décimas inválidas");
  const d = decimas % 10, totalS = Math.floor(decimas / 10);
  const h = Math.floor(totalS / 3600), m = Math.floor((totalS % 3600) / 60), s = totalS % 60;
  if (h) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${d}`;
  if (m) return `${m}:${String(s).padStart(2, "0")},${d}`;
  return `${s},${d} s`;
}

/** Lo que se muestra como nombre: nunca un correo. */
export function nombreVisible(f: { nombre: string | null; eliminada: boolean }): string {
  if (f.eliminada) return "Cuenta eliminada";
  return f.nombre?.trim() || "Jugador de Yump";
}

/** Texto de la insignia permanente. */
export function textoInsignia(mes: string): string {
  return `Trivia Yump · Don Tito de Oro · ${mesCorto(mes)}`;
}

/** Podio en el orden visual del prototipo: 2.º, 1.º, 3.º (los que haya). */
export function podio(filas: FilaRanking[]): { fila: FilaRanking; lugar: 1 | 2 | 3 }[] {
  const top = filas.slice(0, 3).map((fila, i) => ({ fila, lugar: (i + 1) as 1 | 2 | 3 }));
  const [a, b, c] = top;
  return [b, a, c].filter(Boolean);
}

/** ¿La posición propia ya está entre las filas mostradas? */
export function yoEnFilas(r: Ranking): boolean {
  return r.filas.some((f) => f.yo);
}

/** Enlace público a la vitrina (siempre canónico). */
/** Vitrina de la TRIVIA (25/11/2026). `/jugar/vitrina` sigue funcionando como alias. */
export const URL_VITRINA = `${SITIO_PUBLICO}/jugar/trivia/vitrina`;

/** Mensaje para compartir el premio (D-04: forma final PENDIENTE; esto es texto y
 *  enlace, la opción recomendada). Texto plano, mismos caminos que el resultado. */
export function mensajePremio(p: PremioPropio): MensajeCompartir {
  const texto = [
    `🏆 Gané el Don Tito de Oro de ${mesLargo(p.mes)} en la Trivia Yump${p.compartido ? " (empate exacto en el primer puesto)" : ""}.`,
    `${p.aciertos} aciertos en ${tiempoMes(p.decimas)}, en ${p.partidas} ${p.partidas === 1 ? "partida" : "partidas"}.`,
    "",
    "¿Te animás a ganarme el mes que viene? Mirá la vitrina de campeones 👇",
    "",
  ].join("\n");
  return { titulo: "Don Tito de Oro", texto, url: URL_VITRINA };
}

/** Premios que todavía no se presentaron (se muestran una vez, el más reciente primero). */
export function premiosSinPresentar(p: PremioPropio[]): PremioPropio[] {
  return p.filter((x) => !x.visto).sort((a, b) => (a.mes < b.mes ? 1 : -1));
}
