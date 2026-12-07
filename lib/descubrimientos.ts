// Descubrimientos en los rieles de género del Home — piso de 6 de cada 20.
//
// QUÉ ES UN DESCUBRIMIENTO. Se decide contra el pool de candidatos del propio
// riel ese día (la ventana de discover ya filtrada por las exclusiones del riel),
// sólo con datos que discover ya devuelve. Sin llamadas extra:
//  1. No es estreno: salió hace `recienteDias` (365) o más. Un estreno tiene
//     pocos votos porque es nuevo, no porque sea poco visto. Sin fecha tampoco
//     cuenta: no se puede afirmar que no sea un estreno.
//  2. Está en el `cuantil` (40%) con MENOS votos (`vote_count`) de los no estrenos.
//  3. No pasa un tope ABSOLUTO de votos: 2000 en películas, 700 en series. Sin
//     él, los días de `taquilla` o `top` el 40% de abajo traía Superman (5852
//     votos): relativo a un pool de taquillazos, todo es "poco visto".
// NUNCA se mira `vote_average` (principio de CLAUDE.md: la nota no filtra).
// Por eso "descubrimiento" significa MENOS POPULAR, no mejor valorado: puede
// tener cualquier nota.
//
// QUÉ HACE EL PISO. El riel se arma como siempre (mezcla diaria, dedup, sagas).
// Si quedó con 6 o más descubrimientos, no se toca. Si quedó con menos, los
// ÚLTIMOS normales se reemplazan en su lugar por descubrimientos del resto del
// pool, ya enriquecidos, hasta llegar a 6 o hasta quedarse sin candidatos. Un
// reemplazo que no entra (otro riel ya lo tomó, tope de sagas) deja al normal
// donde estaba: nunca hay huecos. Medido antes de implementar
// (docs/medidas/2026-12-05-rieles-descubrimientos.md): hoy entran 5,7 de 20 en
// promedio, por azar de la mezcla, y 34 de 84 riel-día quedaban debajo de 6.
//
// Módulo PURO: sin `server-only`, testeable con node --test.
import type { MediaType } from "./types";

export interface CfgDescubrimientos {
  recienteDias: number;
  cuantil: number;
  topeVotos: Record<MediaType, number>;
  // Proporción del riel que tiene que ser descubrimiento como mínimo.
  proporcionPiso: number;
}

export const CFG_DESCUBRIMIENTOS: Readonly<CfgDescubrimientos> = Object.freeze({
  recienteDias: 365,
  cuantil: 0.4,
  topeVotos: Object.freeze({ movie: 2000, tv: 700 }),
  proporcionPiso: 0.3,
});

type Entorno = Record<string, string | undefined>;

// Los topes absolutos se pueden pisar por entorno sin tocar código:
// `DESCUBRIMIENTOS_TOPE_PELICULAS` y `DESCUBRIMIENTOS_TOPE_SERIES`, enteros
// positivos. Un valor inválido se ignora y rige el default (no se adivina).
// Ojo: en Vercel una variable nueva rige recién en el deployment siguiente, y
// el payload del Home ya cacheado no se rearma hasta que expire.
const entero = (v: string | undefined, def: number) =>
  v !== undefined && /^[1-9]\d*$/.test(v) ? Number(v) : def;

export function cfgDescubrimientos(env: Entorno = process.env): CfgDescubrimientos {
  return {
    ...CFG_DESCUBRIMIENTOS,
    topeVotos: {
      movie: entero(env.DESCUBRIMIENTOS_TOPE_PELICULAS, CFG_DESCUBRIMIENTOS.topeVotos.movie),
      tv: entero(env.DESCUBRIMIENTOS_TOPE_SERIES, CFG_DESCUBRIMIENTOS.topeVotos.tv),
    },
  };
}

// Interruptor: `RIELES_DESCUBRIMIENTOS=0` vuelve al riel anterior (sin piso).
// Se lee en cada llamada, como `EJES_RIELES`, para poder medir las dos
// variantes alternadas en el mismo proceso. Los contadores siguen corriendo con
// el piso apagado: son los que permiten comparar.
// NO entra en la clave del Home: en Vercel rige en el deployment siguiente y un
// Home fresco ya cacheado se sigue sirviendo hasta que vence (6 h) o cambia el
// día; después puede salir una vez más el último bueno mientras se recompone.
// Detalle en docs/medidas/2026-12-05-rieles-descubrimientos.md.
export const descubrimientosActivos = (env: Entorno = process.env) => env.RIELES_DESCUBRIMIENTOS !== "0";

export const pisoDescubrimientos = (limite: number, cfg: CfgDescubrimientos = CFG_DESCUBRIMIENTOS) =>
  Math.round(limite * cfg.proporcionPiso);

interface CandidatoMin {
  id: number;
  vote_count?: number;
  release_date?: string;
  first_air_date?: string;
}

const diasEntre = (desde: string, hasta: string) => (Date.parse(hasta) - Date.parse(desde)) / 86400000;

// Los ids del pool que son descubrimiento. Determinística: ordena por votos y
// desempata por id, así que el orden de llegada (inestable) no la mueve.
export function idsDescubrimiento(
  candidatos: readonly CandidatoMin[], tipo: MediaType, hoy: string,
  cfg: CfgDescubrimientos = CFG_DESCUBRIMIENTOS,
): Set<number> {
  const viejos = candidatos.filter((c) => {
    const fecha = c.release_date || c.first_air_date;
    if (!fecha || Number.isNaN(Date.parse(fecha))) return false;
    return diasEntre(fecha, hoy) >= cfg.recienteDias;
  });
  const orden = [...viejos].sort((a, b) => (a.vote_count ?? 0) - (b.vote_count ?? 0) || a.id - b.id);
  const n = Math.floor(orden.length * cfg.cuantil);
  const tope = cfg.topeVotos[tipo];
  return new Set(orden.slice(0, n).filter((c) => (c.vote_count ?? 0) <= tope).map((c) => c.id));
}

// Lleva un riel ya armado hasta `piso` descubrimientos, reemplazando los
// últimos normales EN SU LUGAR. `extra` son descubrimientos candidatos ya
// enriquecidos (en el orden de la mezcla diaria). `used` y `admite`/`liberar`
// son el dedup global y el tope de sagas del Home: se mantienen consistentes
// en todo momento. Devuelve un array nuevo; `items` no se muta.
export function aplicarPisoDescubrimientos<T>(a: {
  items: readonly T[];
  extra: readonly T[];
  piso: number;
  esDesc: (t: T) => boolean;
  clave: (t: T) => string;
  used: Set<string>;
  admite?: (t: T) => boolean;
  liberar?: (t: T) => void;
}): { items: T[]; agregados: number } {
  const items = [...a.items];
  const faltan = a.piso - items.filter(a.esDesc).length;
  if (faltan <= 0) return { items, agregados: 0 };
  // Los normales que se pueden reemplazar, del último al primero.
  const victimas: number[] = [];
  for (let i = items.length - 1; i >= 0 && victimas.length < faltan; i--) {
    if (!a.esDesc(items[i])) victimas.push(i);
  }
  let agregados = 0;
  for (const e of a.extra) {
    if (agregados >= victimas.length) break;
    if (!a.esDesc(e) || a.used.has(a.clave(e))) continue;
    const idx = victimas[agregados];
    const v = items[idx];
    // El normal reemplazado SIGUE RESERVADO en `used`: ese día no aparece en
    // ningún riel. Si se liberara, un riel de más abajo lo tomaría y cambiaría
    // aunque ya tuviera sus 6 (medido: «La sustancia» salía de Sci-fi y
    // desplazaba a «Tarot» en Terror; un Interstellar liberado caía en Drama).
    // Lo que sí se libera, ANTES de probar, es su cuenta de saga: si el normal
    // y el descubrimiento son de la misma saga, el nuevo usa ese lugar.
    a.liberar?.(v);
    if (!a.admite || a.admite(e)) {
      a.used.add(a.clave(e));
      items[idx] = e;
      agregados++;
    } else {
      // Rechazado: el normal se queda con su cuenta. Como sólo se liberó él y
      // `admite` no cuenta lo que rechaza, el estado es exactamente el previo.
      a.admite(v);
    }
  }
  return { items, agregados };
}

export interface Supervivencia {
  normal: { pagados: number; sobreviven: number };
  desc: { pagados: number; sobreviven: number };
}
export const supervivenciaVacia = (): Supervivencia =>
  ({ normal: { pagados: 0, sobreviven: 0 }, desc: { pagados: 0, sobreviven: 0 } });

// Cuántos de una tanda pagada (enriquecida) sobrevivieron al filtro de
// plataformas, separando normales y descubrimientos.
export function contarSupervivencia<A extends { id: number }, B extends { id: number }>(
  tanda: readonly A[], enriquecidos: readonly B[], esDesc: (t: { id: number }) => boolean,
  acc: Supervivencia = supervivenciaVacia(),
): Supervivencia {
  const vivos = new Set(enriquecidos.map((e) => e.id));
  for (const t of tanda) {
    const g = esDesc(t) ? acc.desc : acc.normal;
    g.pagados++;
    if (vivos.has(t.id)) g.sobreviven++;
  }
  return acc;
}
