// Guarda del PROTOTIPO de torneos (app/revision-local/torneos). Sólo fuera de un build
// de producción: con `next dev` se abre sin configurar nada, y en Vercel
// (NODE_ENV=production) responde 404. Tampoco viaja en el artefacto Android:
// `revision-local` está en APP_FUERA de scripts/build-capacitor.mjs.
export function prototipoTorneosHabilitado(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV !== "production";
}
