// «Yump Play» · «Mi vitrina»: la colección PERSONAL de premios de TODOS los juegos.
// PURO y apto para el cliente. Hoy sólo lo usa el prototipo (/revision-local/torneos);
// el backend de la vitrina todavía no existe (decisión del dueño, 27/11/2026).
//
// Organización aprobada por el dueño (27/11):
//   Mi vitrina → una tarjeta por juego CON premios (los demás no aparecen)
//              → la colección del juego, agrupada por TIPO de premio (×N)
//              → cada grupo se despliega y lista sus victorias, una por una.
// Agrupar es sólo PRESENTACIÓN: cada victoria sigue siendo un registro propio y nada
// se combina ni se descarta (`coleccionDeJuego` devuelve todas, también las de un tipo
// que el catálogo todavía no conoce).
//
// Preparada para otros juegos: cada juego declara SUS tipos de premio en el catálogo
// (`TIPOS_PREMIO`). Sumar un juego con premios es sumar entradas, sin rediseñar nada.
// No hay tipos de premio inventados para juegos futuros.
import type { IdJuego } from "@/lib/juegos/catalogo";

/** Familia visual del premio. El oro es SÓLO del Don Tito de Oro; la medalla plateada,
 *  de los torneos. Un juego futuro elige una de estas o se agrega una nueva. */
export type Distincion = "oro" | "medalla" | "generica";

/** Cómo se identifica cada victoria de un tipo: un mes (premio mensual) o un evento con
 *  nombre y fecha (un torneo). */
export type FormaVictoria = "mes" | "evento";

export interface TipoPremio {
  juego: string;
  id: string;
  /** Nombre del grupo en la colección («Don Tito de Oro», «Torneos ganados»). */
  nombre: string;
  distincion: Distincion;
  forma: FormaVictoria;
}

/** Una victoria: UN reconocimiento individual, tal como queda en el historial. */
export interface Victoria {
  id: string;
  juego: string;
  tipo: string;
  /** Día en que se otorgó (YYYY-MM-DD, hora argentina). Ordena el historial. */
  fecha: string;
  /** Premio mensual: el mes (YYYY-MM). */
  mes?: string;
  /** Evento: su nombre (p. ej. el del torneo). */
  evento?: string;
  /** Empate exacto: el premio se compartió. Sigue siendo una victoria propia. */
  compartido?: boolean;
}

export interface JuegoVitrina { id: string; nombre: string; imagen?: string; icono?: string }

/** Tipos de premio de los juegos que existen hoy. Uno por entrada; el orden del arreglo
 *  es el orden de los grupos en la colección del juego. */
export const TIPOS_PREMIO: readonly TipoPremio[] = [
  { juego: "trivia" satisfies IdJuego, id: "don-tito-oro", nombre: "Don Tito de Oro", distincion: "oro", forma: "mes" },
  { juego: "trivia" satisfies IdJuego, id: "torneo", nombre: "Torneos ganados", distincion: "medalla", forma: "evento" },
];

/** Tipo de respaldo para una victoria cuyo tipo el catálogo no conoce: se muestra igual,
 *  nunca se pierde. */
export const TIPO_DESCONOCIDO = (juego: string, id: string): TipoPremio =>
  ({ juego, id, nombre: "Otros premios", distincion: "generica", forma: "evento" });

export interface TarjetaJuego { juego: JuegoVitrina; total: number }

/** Mi vitrina: una tarjeta por juego con al menos un premio, en el orden del catálogo de
 *  juegos. Un juego sin premios no aparece; un premio de un juego que no está en el
 *  catálogo tampoco se inventa una tarjeta (no hay de dónde sacar nombre ni imagen). */
export function tarjetasVitrina(victorias: readonly Victoria[], juegos: readonly JuegoVitrina[]): TarjetaJuego[] {
  return juegos
    .map((juego) => ({ juego, total: victorias.filter((v) => v.juego === juego.id).length }))
    .filter((t) => t.total > 0);
}

export interface GrupoPremio { tipo: TipoPremio; cantidad: number; victorias: Victoria[] }

const masReciente = (a: Victoria, b: Victoria) => (a.fecha === b.fecha ? (a.id < b.id ? 1 : -1) : a.fecha < b.fecha ? 1 : -1);

/** La colección de un juego: un grupo por tipo de premio (en el orden del catálogo de
 *  tipos; los desconocidos al final), cada uno con TODAS sus victorias, la más reciente
 *  primero. `cantidad` es siempre `victorias.length`: agrupar no combina nada. */
export function coleccionDeJuego(victorias: readonly Victoria[], juego: string, tipos: readonly TipoPremio[] = TIPOS_PREMIO): GrupoPremio[] {
  const propias = victorias.filter((v) => v.juego === juego);
  const conocidos = tipos.filter((t) => t.juego === juego);
  const grupos: GrupoPremio[] = conocidos.map((tipo) => {
    const vs = propias.filter((v) => v.tipo === tipo.id).sort(masReciente);
    return { tipo, cantidad: vs.length, victorias: vs };
  });
  const ids = new Set(conocidos.map((t) => t.id));
  const resto = propias.filter((v) => !ids.has(v.tipo));
  for (const id of [...new Set(resto.map((v) => v.tipo))].sort()) {
    const vs = resto.filter((v) => v.tipo === id).sort(masReciente);
    grupos.push({ tipo: TIPO_DESCONOCIDO(juego, id), cantidad: vs.length, victorias: vs });
  }
  return grupos.filter((g) => g.cantidad > 0);
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «Octubre de 2026». */
export function mesYAnio(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const nombre = MESES[(m ?? 1) - 1] ?? "";
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} de ${a}`;
}

/** «8 de noviembre de 2026». */
export function fechaLarga(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  return `${d} de ${MESES[(m ?? 1) - 1]} de ${a}`;
}

/** Cómo se lee una victoria dentro de su grupo: el mes y el año (premio mensual) o el
 *  nombre y la fecha (torneo). */
export function textoVictoria(v: Victoria, tipo: TipoPremio): { principal: string; secundario: string | null } {
  if (tipo.forma === "mes" && v.mes) return { principal: mesYAnio(v.mes), secundario: v.compartido ? "Compartido" : null };
  return { principal: v.evento ?? tipo.nombre, secundario: `${fechaLarga(v.fecha)}${v.compartido ? " · compartido" : ""}` };
}

/** «1 premio», «8 premios». */
export const textoPremios = (n: number) => (n === 1 ? "1 premio" : `${n} premios`);
