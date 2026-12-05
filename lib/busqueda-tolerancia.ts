// Tolerancia a errores de tipeo del buscador: «Quizás buscabas…».
//
// Módulo PURO (sin red, sin `server-only`) para poder probarlo con `node --test`.
// `lib/enrich.ts` decide CUÁNDO buscar alternativas y hace las llamadas; acá
// viven las reglas: qué variantes pedir y qué candidato es una sugerencia sólida.
//
// QUÉ HACE TMDB Y QUÉ NO (medido contra la API real, 05/12/2026):
//  - SÍ busca por prefijo de la última palabra: «volver al fut», «harry pot»,
//    «breaking ba» encuentran el título. Para eso no hace falta nada nuestro.
//  - SÍ ignora mayúsculas, tildes y espacios de más: «el pádrino», «  MATRIX  ».
//  - NO tolera errores: «intersellar», «volver al futro», «la casa de papl»
//    devuelven 0 resultados. Esa es la parte que cubre este módulo.
//
// LA IDEA. Un error de tipeo suele estar en el medio o al final de una palabra.
// Si se recorta esa palabra a su primera mitad, TMDB la completa por prefijo
// («intersellar» → «inters» → Interestelar). Lo que vuelve se compara EN LOCAL
// contra la consulta con distancia de Damerau-Levenshtein ≤ 1 (una letra de
// menos, de más, cambiada o dos letras invertidas). Cuesta 2 a 4 llamadas, y
// sólo cuando la búsqueda original trajo casi nada.
//
// LO QUE NO RECUPERA, y hay que decirlo: un error en las primeras letras de la
// palabra («matirx», «brakeing bad», «volvr al futuro»). El recorte conserva el
// error y TMDB no encuentra nada que comparar. Recuperarlo exigiría probar
// muchas variantes por consulta o un índice propio del catálogo, y las dos
// cosas están descartadas (costo de TMDB, catálogo replicado).

/** Minúsculas, sin tildes, sin signos, espacios simples. */
export function normalizar(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Distancia de Damerau-Levenshtein (versión "optimal string alignment"). */
export function distancia(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3; // sólo importa ≤ 1
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => {
    const fila = new Array<number>(b.length + 1).fill(0);
    fila[0] = i;
    return fila;
  });
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/** Largo mínimo (sin espacios) para intentar sugerencias: con menos, una letra
 *  cambiada ya es otra palabra y las sugerencias serían arbitrarias.
 *  Medido: con 5-6 letras salían «Titanes» para «titanc» y «Titán Sim-Biónico». */
export const MIN_LARGO_SUGERENCIA = 7;
/** Si la búsqueda original trajo más títulos que esto, no se buscan alternativas. */
export const MAX_TITULOS_PARA_SUGERIR = 3;
/** Cuántas sugerencias se muestran como máximo. */
export const MAX_SUGERENCIAS = 3;
/** Una sugerencia mucho menos conocida que la mejor es ruido («Ella
 *  Interestelar» al lado de Interestelar): se descarta debajo de esta fracción
 *  de la popularidad de la primera. */
export const FRACCION_SUGERENCIA = 0.1;

/** ¿Vale la pena buscar alternativas? Sólo con pocos resultados y una consulta
 *  suficientemente larga. Una consulta con números («2012», «1917») no se toca. */
export function convieneSugerir(q: string, titulosEncontrados: number): boolean {
  const n = normalizar(q);
  if (/\d/.test(n)) return false;
  if (n.replace(/ /g, "").length < MIN_LARGO_SUGERENCIA) return false;
  return titulosEncontrados <= MAX_TITULOS_PARA_SUGERIR;
}

/**
 * Las consultas alternativas: hasta DOS, una por cada una de las dos palabras
 * más largas (≥ 4 letras). Cada variante conserva las palabras anteriores
 * completas y recorta esa palabra a su primera mitad (mínimo 3 letras); lo que
 * viene después se descarta, porque TMDB sólo completa la ÚLTIMA palabra.
 */
export function variantes(q: string): string[] {
  const w = normalizar(q).split(" ").filter(Boolean);
  const largas = w
    .map((x, i) => ({ x, i }))
    .filter((e) => e.x.length >= 4)
    .sort((a, b) => b.x.length - a.x.length || a.i - b.i)
    .slice(0, 2);
  const out: string[] = [];
  for (const { x, i } of largas) {
    const v = [...w.slice(0, i), x.slice(0, Math.max(3, Math.ceil(x.length / 2)))].join(" ");
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

/**
 * Qué tan cerca está un título de la consulta: la distancia contra el título
 * entero, o contra su comienzo (el usuario puede haber escrito sólo el
 * principio: «piratas del carive» → «Piratas del Caribe: La maldición…»).
 *
 * Dos formas de comienzo:
 *  - Cortado en un LÍMITE DE PALABRA, para cualquier largo.
 *  - Cortado DENTRO de la última palabra (la consulta termina en una palabra
 *    incompleta), sólo con ≥ MIN_LARGO_PREFIJO_LIBRE letras. Caso del dueño
 *    (05/12/2026): «interestella» es «Interestelar» a medio escribir y con una
 *    l de más. TMDB SÍ traía el candidato (la variante «intere» lo devuelve en
 *    el puesto 3), pero contra el título entero está a 2 y el único comienzo
 *    que se probaba terminaba en un espacio: se descartaba acá, en el filtro.
 *
 * 🔴 Con consultas cortas el corte libre no se usa: «titanc» quedaba a 1 de
 * «titane(s)» y se sugería Titanes, que no es lo que nadie buscó.
 */
export const MIN_LARGO_PREFIJO_LIBRE = 8;

export function cercania(qNorm: string, titulo: string): number {
  const n = normalizar(titulo);
  if (!n || !qNorm) return Infinity;
  let mejor = distancia(qNorm, n);
  for (const L of [qNorm.length - 1, qNorm.length, qNorm.length + 1]) {
    if (L < 4 || L >= n.length) continue;
    const enLimite = n[L] === " ";
    if (!enLimite && L < MIN_LARGO_PREFIJO_LIBRE) continue;
    mejor = Math.min(mejor, distancia(qNorm, n.slice(0, L)));
  }
  return mejor;
}

export interface CandidatoSugerencia<T> {
  item: T;
  clave: string;
  nombres: string[];
  popularidad: number;
}

/**
 * Elige las sugerencias: distancia ≤ 1 contra el título visible o el original,
 * sin repetir lo que la búsqueda original ya muestra, ordenadas por distancia
 * y después por popularidad. Una distancia 0 también vale: es el caso en que
 * el error estaba en una tilde o un signo que TMDB no perdonó.
 */
export function elegirSugerencias<T>(
  q: string,
  candidatos: CandidatoSugerencia<T>[],
  yaMostrados: Set<string>,
): T[] {
  const qn = normalizar(q);
  const vistos = new Set<string>();
  const buenos: { item: T; d: number; p: number }[] = [];
  for (const c of candidatos) {
    if (yaMostrados.has(c.clave) || vistos.has(c.clave)) continue;
    vistos.add(c.clave);
    const d = Math.min(...c.nombres.filter(Boolean).map((n) => cercania(qn, n)));
    if (d <= 1) buenos.push({ item: c.item, d, p: c.popularidad });
  }
  buenos.sort((a, b) => a.d - b.d || b.p - a.p);
  const tope = (buenos[0]?.p ?? 0) * FRACCION_SUGERENCIA;
  return buenos
    .filter((b, i) => i === 0 || b.p >= tope)
    .slice(0, MAX_SUGERENCIAS)
    .map((b) => b.item);
}
