// Cómo se ordenan los resultados del buscador.
//
// Módulo aparte y sin `server-only` para poder probarlo: `lib/enrich.ts` no se
// puede importar desde `node --test`. Acá vive la parte con reglas y sin red.
export const sinAcentos = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Cuánto "empieza con" hay entre el nombre y lo tecleado. Solo separa lo que
// calza de lo que no; el orden dentro de cada grupo lo pone la popularidad.
//
// `exacto` (el nivel 3) se usa en TÍTULOS y no en personas, y la asimetría es a
// propósito. Un título se busca por su nombre completo —escribir "matrix" es
// pedir Matrix— y sin ese nivel una película poco conocida quedaría debajo de
// cualquier popular que comparta el prefijo. A una persona, en cambio, se la
// busca tecleando de a poco ("spielb"), y premiar el nombre completo trae justo
// el ruido que este arreglo vino a sacar: con "coco" salían cuatro desconocidos
// llamados Coco antes que cualquier actor, y con "ste" una persona llamada
// literalmente "Ste", con popularidad 0, arriba de Spielberg.
export function relevancia(nombre: string, q: string, exacto: boolean): number {
  const n = sinAcentos(nombre);
  const t = sinAcentos(q);
  if (!t) return 0;
  if (exacto && n === t) return 3;
  if (n.startsWith(t)) return 2;
  if (n.split(/[\s:.,\-–—'"()¡!¿?]+/).some((w) => w.startsWith(t))) return 2;
  return n.includes(t) ? 1 : 0;
}

export interface OpcionesOrden<T> {
  // Uno o varios nombres: en títulos va el visible (es-MX) Y el original, y
  // cuenta el que mejor calce. Buscar «the godfather» tiene que traer primero
  // a «El padrino», no dejarlo al final como alias.
  nombreDe: (t: T) => string | string[];
  popDe: (t: T) => number;
  // Nivel 3 para el nombre completo. Solo en títulos (ver arriba).
  exacto?: boolean;
  // Qué hacer con lo que TMDB devolvió pero cuyo título visible NO contiene la
  // consulta.
  //
  // ESTO ARREGLA LOS TÍTULOS LATINOAMERICANOS. TMDB busca contra TODOS los
  // títulos alternativos de una película, pero devuelve el del idioma pedido. Si
  // buscás "La jungla de cristal" en es-MX, encuentra la 562 y te la devuelve
  // como "Duro de matar": el nombre visible no contiene lo que escribiste, y
  // descartarla por eso es tirar un acierto de TMDB.
  //
  // Van al FINAL y en el orden en que vinieron, sin reordenar por popularidad:
  // no hay con qué medir su relevancia de nuestro lado, así que el único
  // criterio honesto es el ranking propio de TMDB, que fue quien las encontró.
  conservarAlias?: boolean;
}

// Un homónimo EXACTO casi desconocido no es un acierto claro. Buscar «matrix»
// devolvía, después de Matrix (1999), cinco películas y series que también se
// llaman «Matrix» (popularidad 0,1-0,2 contra 41,8) antes que Matrix recargado.
// Si un acierto exacto no llega a esta fracción de la popularidad del acierto
// EXACTO más conocido, cuenta como «empieza con» (nivel 2) y compite por
// popularidad: no se esconde, baja. El exacto más conocido siempre conserva su
// nivel 3 y le gana a cualquier prefijo, por popular que sea (la regla de
// siempre). La referencia es el mejor EXACTO y no el resultado más popular: con
// «it» el más popular tiene 880 y el It de 2017, 13.
export const FRACCION_EXACTO_CONOCIDO = 0.05;

/** El nivel de cada item (mismo orden que `items`), con el ajuste de arriba. */
export function calcularNiveles<T>(items: T[], q: string, o: OpcionesOrden<T>): number[] {
  const base = items.map((x) => nivelDe(o.nombreDe(x), q, !!o.exacto));
  if (!o.exacto) return base;
  const maxPop = Math.max(0, ...items.filter((_, i) => base[i] === 3).map((x) => o.popDe(x)));
  return base.map((r, i) => (r === 3 && o.popDe(items[i]) < maxPop * FRACCION_EXACTO_CONOCIDO ? 2 : r));
}

export function ordenarPorRelevancia<T>(items: T[], q: string, o: OpcionesOrden<T>): T[] {
  const niveles = calcularNiveles(items, q, o);
  const conNivel = items.map((x, i) => ({ x, r: niveles[i], p: o.popDe(x) }));
  const directos = conNivel
    .filter((e) => e.r > 0)
    .sort((a, b) => (b.r - a.r) || (b.p - a.p))
    .map((e) => e.x);
  if (!o.conservarAlias) return directos;
  // `filter` conserva el orden de llegada: es el de TMDB, y es a propósito.
  const alias = conNivel.filter((e) => e.r === 0).map((e) => e.x);
  return [...directos, ...alias];
}

/** El mejor nivel entre varios nombres (visible y original). */
export function nivelDe(nombres: string | string[], q: string, exacto: boolean): number {
  const lista = Array.isArray(nombres) ? nombres : [nombres];
  return Math.max(0, ...lista.filter(Boolean).map((n) => relevancia(n, q, exacto)));
}

/**
 * «Lo que está en tus plataformas va primero», pero DENTRO de cada nivel de
 * relevancia. Antes la partición era global y un título disponible que sólo
 * empezaba con la consulta le ganaba al que se llamaba exactamente así: «el
 * padrino» mostraba primero «El Padrino de Harlem» (en Disney+) y después «El
 * Padrino». La disponibilidad desempata; no le gana a un acierto claro.
 *
 * Estable: dentro de cada grupo se conserva el orden de llegada.
 */
export function partirPorNivelYDisponibilidad<T>(
  items: T[],
  nivelDeItem: (t: T) => number,
  disponible: (t: T) => boolean,
): T[] {
  const niveles = [...new Set(items.map(nivelDeItem))].sort((a, b) => b - a);
  const out: T[] = [];
  for (const n of niveles) {
    const grupo = items.filter((t) => nivelDeItem(t) === n);
    out.push(...grupo.filter(disponible), ...grupo.filter((t) => !disponible(t)));
  }
  return out;
}
