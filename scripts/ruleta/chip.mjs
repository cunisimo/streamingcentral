// Filas de title_availability que son SÓLO del chip "Mágica Navidad".
//
// El chip curado (lib/curated.ts → get_chip_titles) lee la disponibilidad de
// la misma tabla que la ruleta. 99 filas AR no tienen título en
// roulette_titles: son del chip, se cargaron el 08/08/2026 (41 vacías) y
// ningún flujo las refresca. La lista sale de la foto de sólo lectura de
// Producción (snapshot-produccion.mjs): no se inventa ni se mantiene a mano.
//
// Se refrescan con la fase `chip` de actualizar-ruleta.mjs: mismo cliente,
// presupuesto, ritmo, corte ante 429 y diario reanudable que el pool, con
// claves propias (`disp-chip:<id>`). El resultado va al SQL consolidado
// (upsert de title_availability, nunca roulette_titles).

/** Ids AR de title_availability que no están en roulette_titles. */
export function idsExclusivosDeFoto(foto) {
  const enRuleta = new Set((foto.rt ?? []).map((r) => `${r.mt}:${r.id}`));
  const otros = (foto.ta ?? []).filter((r) => !enRuleta.has(`${r.mt}:${r.id}`));
  const noPeliculas = otros.filter((r) => r.mt !== "movie");
  if (noPeliculas.length) throw new Error(`filas del chip que no son películas: ${noPeliculas.map((r) => `${r.mt}:${r.id}`).join(", ")}`);
  return [...new Set(otros.map((r) => r.id))].sort((a, b) => a - b);
}
