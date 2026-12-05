// Guarda de la página de revisión local de «Su música» (app/revision-local/
// su-musica, CP2). Sólo fuera de producción Y con SU_MUSICA_REVISION_LOCAL=1, que
// se pasa a mano al levantar `next dev` contra una base local descartable
// (docs/SU-MUSICA.md, «Revisión visual»). Mismo criterio que la de reseñas.
export function revisionMusicaHabilitada(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV !== "production" && env.SU_MUSICA_REVISION_LOCAL === "1";
}
