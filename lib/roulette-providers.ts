import type { PlatformCode } from "./types";
import { ALL_CODES } from "./providers-ar";

// Puente entre los códigos de plataforma de la app y los nombres que el
// pipeline offline guarda en `title_availability.providers` (tal como los
// devuelve TMDB/JustWatch).
//
// Es explícito y no derivado a propósito: los nombres no siguen ninguna regla.
// "Max" allá es "HBO Max", "Disney+" es "Disney Plus", y una misma plataforma
// puede aparecer con dos nombres (la propia y su channel dentro de Amazon o
// Apple), que cuentan como la misma.
//
// Revisado el 2026-08-11 contra la lista COMPLETA de
// `select distinct unnest(providers) from title_availability where region='AR'`:
// 41 nombres: 19 mapeados acá abajo y 22 excluidos. Los que quedan
// deliberadamente afuera, porque no son plataformas
// de esta app (con su cantidad de títulos, para dimensionar lo que se pierde):
//
//   Universal+ ya está mapeado; estos NO:
//   MGM+ Apple TV Channel 111 · MGM Plus Amazon Channel 111 · Mercado Play 105
//   Plex 90 · Artiflix 87 · Sony One Amazon Channel 71 · JustWatch TV 48
//   Pluto TV 40 · Bloodstream 34 · Cultpix 28 · Adrenalina Pura Amazon
//   channel 12 · Adrenalina Pura Apple TV channel 12 · FilmBox+ 12
//   DocAlliance Films 10 · Runtime 8 · Filmzie 6 · Artify 3 · CINE 2
//   Curiosity Stream 2 · Dekkoo 1 · FOUND TV 1 · Shahid VIP 1
//
// Son servicios gratuitos con publicidad o channels de marcas que la app no
// ofrece; Pluto TV además está descartada explícitamente (ver providers-ar.ts).
// Si alguna se suma a `PLATFORMS`, hay que sumar acá su nombre EXACTO.
//
// Los dos nuevos de esta corrida los trajo la extracción de cine corto:
// `CINE` (los dos títulos están además en Cultpix y en MUBI, así que no se
// pierde nada) y `Curiosity Stream` (dos documentales que sólo viven ahí).
//
// Sobre los 2259 títulos con texto, este mapa alcanza 2028.
//
// 2026-10-08 (ampliación incremental de la ruleta): aparecieron cuatro
// channels de Amazon que tampoco son plataformas de Yump: Looke, Lionsgate+,
// Filmelier Plus y Cindie. Van a NOMBRES_EXCLUIDOS.
//
// 2026-12-03 (foto posterior a la carga consolidada): cuatro nombres nuevos,
// ninguno es plataforma de Yump: JustWatch TV Beta 40 · Diamond Films Plus
// Amazon Channel 37 · Tencent Video 11 · Univer Video 2. Ningún título se
// pierde por ellos (todos los afectados se cuentan igual por sus otras
// plataformas o no tienen ninguna de Yump). Desaparecieron JustWatch TV,
// FilmBox+ y Shahid VIP; se conservan en la lista por si vuelven.
//
// 2026-12-04 (auditoría de la ampliación de 300): Magellan TV, documentales,
// no es plataforma de Yump. Aparece en un solo título (262481, Un mentiroso
// honesto), que sigue servible por MovistarTV.

/**
 * Nombres que aparecen en `title_availability` y se dejan afuera A PROPÓSITO.
 * Es la versión verificable de la lista de arriba: un test exige que ninguno
 * se interprete como plataforma y que ninguno esté a la vez en NOMBRES.
 */
export const NOMBRES_EXCLUIDOS: readonly string[] = [
  "MGM+ Apple TV Channel", "MGM Plus Amazon Channel", "Mercado Play", "Plex",
  "Artiflix", "Sony One Amazon Channel", "JustWatch TV", "Pluto TV", "Bloodstream",
  "Cultpix", "Adrenalina Pura Amazon channel", "Adrenalina Pura Apple TV channel",
  "FilmBox+", "DocAlliance Films", "Runtime", "Filmzie", "Artify", "CINE",
  "Curiosity Stream", "Dekkoo", "FOUND TV", "Shahid VIP",
  "Looke Amazon Channel", "Lionsgate+ Amazon Channel",
  "Filmelier Plus Amazon Channel", "Cindie Amazon Channel",
  "JustWatch TV Beta", "Diamond Films Plus Amazon Channel", "Tencent Video",
  "Univer Video", "Magellan TV",
];

const NOMBRES: Record<PlatformCode, string[]> = {
  n:  ["Netflix"],
  d:  ["Disney Plus"],
  m:  ["HBO Max"],
  p:  ["Amazon Prime Video"],
  // OJO: acá "Apple TV" ES la suscripción. `title_availability` sólo guarda
  // flatrate/free/ads y excluye alquiler, así que no es el mismo caso que el
  // provider_id 2 de TMDB (la tienda), que se sacó de providers-ar.ts.
  at: ["Apple TV", "Apple TV Amazon Channel"],
  pp: ["Paramount Plus", "Paramount+ Amazon Channel"],
  mb: ["MUBI", "MUBI Amazon Channel"],
  un: ["Universal+ Amazon Channel"],
  mv: ["MovistarTV"],
  cv: ["Claro video"],
  // "VIX " con espacio al final NO es un typo: es cómo está el dato en la base.
  // Corregirlo acá haría desaparecer esos títulos en silencio.
  vx: ["VIX ", "ViX Premium Amazon Channel"],
  dg: ["DIRECTV GO"],
  cr: ["Crunchyroll", "Crunchyroll Amazon Channel"],
  ok: ["OnDemandKorea"],
  // Star+ se fusionó con Disney+ en 2024. Sigue en PlatformCode para no romper
  // el localStorage de quien la haya elegido antes; en el pool no existe.
  sp: [],
};

// Falla ruidosamente en desarrollo si alguien agrega un PlatformCode y se
// olvida de darle su nombre acá: sin esto, el título simplemente no aparece y
// no hay ningún error que lo delate.
//
// OJO con el alcance de este guard: detecta códigos SIN mapear, no mapeos
// INCORRECTOS. Un nombre mal escrito o incompleto pasa igual y hace desaparecer
// títulos en silencio. Contra eso no hay guard en tiempo de ejecución: hay que
// diffear a mano contra la base cada vez que se toca este archivo, con la
// consulta que está en el plan (Task 1, Step 3).
if (process.env.NODE_ENV !== "production") {
  const faltan = ALL_CODES.filter((c) => !NOMBRES[c]?.length);
  if (faltan.length) {
    throw new Error(
      `[ruleta] Plataformas sin nombre en title_availability: ${faltan.join(", ")}. ` +
      `Agregá su nombre EXACTO en lib/roulette-providers.ts (verificalo contra ` +
      `select distinct unnest(providers) from title_availability where region='AR').`,
    );
  }
}

export function roulettePlatformNames(codes: PlatformCode[]): string[] {
  return [...new Set(codes.flatMap((c) => NOMBRES[c] ?? []))];
}

/**
 * Al revés: de los nombres que guarda `title_availability` a códigos. Lo usa
 * la ruleta para saber POR QUÉ plataforma eligió la RPC un título y poder
 * aplicarle las supresiones. Un nombre desconocido o excluido no da código.
 */
export function codigosDeNombresRuleta(nombres: string[]): PlatformCode[] {
  const out: PlatformCode[] = [];
  for (const [c, lista] of Object.entries(NOMBRES) as [PlatformCode, string[]][]) {
    if (lista.some((n) => nombres.includes(n))) out.push(c);
  }
  return out;
}
