// Carga PROGRESIVA de la filmografía de una persona (issue #25, 2ª corrección).
//
// Módulo PURO y apto para el cliente: sin `server-only`, sin `node:*` y sin
// TMDB. Lo importan la ruta (qué se enriquece al abrir), `PersonView` (qué se
// pide con "Ver más", en qué orden se muestra) y los tests.
//
// 🔴 EL CONTRATO DE COSTE. La filmografía entera viaja como DATOS BÁSICOS
// (título, póster, fecha, votos, tipo, roles), que salen de `combined_credits`
// sin ninguna llamada por título. La DISPONIBILIDAD —la parte cara: un
// `providersOf` por obra y, si TMDB no la ubica en AR, el detalle de la
// evidencia oficial— se resuelve SÓLO para lo que se ve:
//
//   apertura        → las primeras `BLOQUE_INICIAL` (12) obras visibles, entre
//                     las dos secciones
//   cada "Ver más"  → las `BLOQUE` (24) siguientes de ESA sección, menos las ya
//                     resueltas
//
// El commit 706fb7a enriquecía la carrera entera al abrir (352 llamadas a TMDB
// para Samuel L. Jackson) y se RECHAZÓ: no se vuelve a hacer.
import type { PlatformCode } from "./types.ts";

/**
 * Versión del contrato de `/api/person/[id]` que PIDE este cliente (la web y
 * todo AAB nuevo; lib/filmografia-ruta.ts). Vive acá porque este módulo es apto
 * para el cliente; filmografia-ruta.ts arrastra código de servidor.
 *
 * 🔴 v3 = v2 + la sección «Música» («Su música», CP2D). v2 se SIGUE SIRVIENDO
 * idéntico: lo piden los AAB instalados desde la 1.1.0, que recorren
 * `secciones` sin conocer "musica" (no tienen su rótulo ni su estado). Por eso
 * la sección nueva no puede viajar en v2. Sin parámetro sigue siendo v1.
 */
export const VERSION_FILMOGRAFIA = "v3";
/** Las versiones que la ruta acepta en `filmografia=`. */
export const VERSIONES_FILMOGRAFIA = ["v2", "v3"] as const;
export type VersionFilmografia = (typeof VERSIONES_FILMOGRAFIA)[number];

export const BLOQUE = 24;
// 🔴 La apertura es MÁS CHICA que un "Ver más", y el número sale de una cuenta,
// no de una medición. El criterio del dueño es que la apertura no haga más
// peticiones reales a TMDB que el código anterior (2af1a37). Cada obra cuesta
// en frío hasta 2 (`watch/providers` + el detalle de la evidencia oficial
// cuando TMDB no la ubica en AR), más 2 de la persona y sus créditos. El caso
// más barato del "antes" es Villeneuve: 29, porque el bug le dejaba 16 obras.
// Con 24 se midieron 43 (docs/medidas/2026-09-27-filmografia.md). Con 12 el
// PEOR caso es 2 + 12 × 2 = 26 (27 con el respaldo de idioma), por debajo de
// 29 sin depender de cuántas obras caigan al respaldo.
export const BLOQUE_INICIAL = 12;
/** Las secciones de v2. «musica» existe sólo en v3. */
export type SeccionV2 = "direccion" | "actuacion";
export type Seccion = SeccionV2 | "musica";

/** Identidad de una obra en toda la filmografía: tipo + id (TMDB reutiliza ids entre tipos). */
export const claveDe = (o: { type: string; id: number }) => `${o.type}:${o.id}`;

/**
 * Cuántas obras de cada sección se ven al abrir. El presupuesto es UNO para la
 * página (`BLOQUE_INICIAL`), no uno por sección: cada sección que no es la
 * primera reserva hasta `bloque / (n + 1)` —con dos secciones, un tercio, como
 * siempre—, la primera toma lo que queda y lo que una no usa lo toman las
 * siguientes, en orden. El total nunca pasa de `bloque` (contrato de coste).
 *
 * 🔴 Con DOS secciones el resultado es exactamente el de la versión anterior (lo
 * fija un test contra esa fórmula), y la forma del resultado son las claves de
 * `largos`: v2 sigue devolviendo `{ direccion, actuacion }` y nada más.
 */
export function bloqueInicial<L extends Record<string, number>>(orden: (keyof L & string)[], largos: L, bloque = BLOQUE_INICIAL): Record<keyof L & string, number> {
  type S = keyof L & string;
  const out = Object.fromEntries(Object.keys(largos).map((k) => [k, 0])) as Record<S, number>;
  const [primera, ...resto] = orden;
  if (!primera) return out;
  if (!resto.length) { out[primera] = Math.min(largos[primera], bloque); return out; }
  const reserva = Math.floor(bloque / (orden.length + 1));
  const base = resto.map((k) => Math.min(largos[k], reserva));
  out[primera] = Math.min(largos[primera], bloque - base.reduce((a, b) => a + b, 0));
  let libre = bloque - out[primera] - base.reduce((a, b) => a + b, 0);
  resto.forEach((k, i) => {
    const extra = Math.min(largos[k] - base[i], libre);
    out[k] = base[i] + extra;
    libre -= extra;
  });
  return out;
}

/** Las claves visibles de una sección (sus primeras `n`), en orden. */
export function visiblesDe(claves: string[], n: number): string[] {
  return claves.slice(0, n);
}

/** Todas las claves visibles, sin repetir una obra que esté en más de una sección. */
export function clavesVisibles<S extends string>(secciones: Record<S, string[]>, visibles: Record<S, number>): string[] {
  const out = new Set<string>();
  for (const s of Object.keys(secciones) as S[]) for (const k of visiblesDe(secciones[s], visibles[s] ?? 0)) out.add(k);
  return [...out];
}

/**
 * "Ver más" de una sección: hasta dónde se abre y QUÉ hay que consultar. Sólo
 * las claves del bloque siguiente que no estén resueltas ni en vuelo — nunca se
 * vuelve a enriquecer una obra (tampoco una que ya se resolvió desde la otra
 * sección). Si queda un bloque menor, sólo lo que resta.
 */
export function siguienteBloque(
  claves: string[], visibles: number, yaResueltas: (k: string) => boolean, bloque = BLOQUE,
): { hasta: number; pedir: string[] } {
  const hasta = Math.min(claves.length, visibles + bloque);
  const pedir = [...new Set(claves.slice(visibles, hasta))].filter((k) => !yaResueltas(k));
  return { hasta, pedir };
}

/**
 * El orden que se MUESTRA en una sección: el de la sección (fecha
 * descendente), con tus plataformas primero DENTRO de cada bloque cargado.
 *
 * Por bloque y no global, a propósito: un orden global exigiría conocer la
 * disponibilidad de la carrera entera, que es justo lo que no se consulta. Y
 * dentro del bloque las cards no saltan de lugar al abrir el siguiente. Una
 * obra sin disponibilidad resuelta (consulta fallida) va con las que no están
 * en tus plataformas, pero NO se la marca como ausente.
 */
export function ordenVisible(
  claves: string[], inicial: number, visibles: number,
  plataformas: (k: string) => PlatformCode[] | undefined, providers: PlatformCode[], bloque = BLOQUE,
): string[] {
  const vis = claves.slice(0, visibles);
  const cortes = [0, Math.min(inicial, vis.length)];
  while (cortes[cortes.length - 1] < vis.length) cortes.push(Math.min(vis.length, cortes[cortes.length - 1] + bloque));
  const out: string[] = [];
  for (let i = 0; i + 1 < cortes.length; i++) {
    const tramo = vis.slice(cortes[i], cortes[i + 1]);
    const si = tramo.filter((k) => (plataformas(k) ?? []).some((p) => providers.includes(p)));
    out.push(...si, ...tramo.filter((k) => !si.includes(k)));
  }
  return out;
}
