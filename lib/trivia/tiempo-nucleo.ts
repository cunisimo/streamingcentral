// «Yump Play» · tiempo oficial de la trivia. PURO y apto para el cliente.
//
// P-07 (aprobada con condiciones, 22/11/2026): los tiempos de cada pregunta los
// fija el servidor en microsegundos (`trivia_resultado` en la migración 026).
// Para el resultado y el desempate se SUMAN primero los tiempos exactos de las
// preguntas válidas y RECIÉN DESPUÉS se redondea el total hacia arriba a
// décimas. Ese único valor se usa en el resultado, en la clasificación y en la
// pantalla. Fórmula acordada: más aciertos y, a igualdad, menor tiempo total
// (incluye incorrectas y agotadas).
//
// Este módulo no mide nada: sólo suma, redondea y compara lo que dio la base.

export const US_POR_DECIMA = 100_000;

function entero(x: number, que: string): number {
  if (!Number.isSafeInteger(x) || x < 0) throw new RangeError(`${que} inválido: ${x}`);
  return x;
}

/** Suma exacta de microsegundos enteros. */
export function totalUs(usPorPregunta: readonly number[]): number {
  let t = 0;
  for (const us of usPorPregunta) t += entero(us, "tiempo");
  return entero(t, "total");
}

/** Décimas redondeadas HACIA ARRIBA, en aritmética entera. */
export function decimasHaciaArriba(us: number): number {
  entero(us, "tiempo");
  return Math.floor((us + US_POR_DECIMA - 1) / US_POR_DECIMA);
}

/** Total oficial en décimas: suma primero, redondea una vez. */
export function totalDecimas(usPorPregunta: readonly number[]): number {
  return decimasHaciaArriba(totalUs(usPorPregunta));
}

export interface ResultadoComparable { aciertos: number; decimas: number }

/** < 0 si `a` va antes que `b`. Empate exacto: mismos aciertos y mismas décimas. */
export function compararResultados(a: ResultadoComparable, b: ResultadoComparable): number {
  if (a.aciertos !== b.aciertos) return b.aciertos - a.aciertos;
  return a.decimas - b.decimas;
}

/** «7,3 s» o «1:11,3», igual que el prototipo. */
export function formatearDecimas(decimas: number): string {
  const t = entero(decimas, "décimas");
  const m = Math.floor(t / 600), s = Math.floor((t % 600) / 10), d = t % 10;
  return m ? `${m}:${String(s).padStart(2, "0")},${d}` : `${s},${d} s`;
}
