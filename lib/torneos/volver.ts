// «Yump Play» · etapa 3: volver a la invitación después de iniciar sesión o de crear la
// cuenta. Apto para el cliente; el almacenamiento se inyecta para poder probarlo.
//
// Se guarda en `localStorage` (no en `sessionStorage`) con vencimiento: así sobrevive a una
// recarga y también a la confirmación por correo, que suele abrir otra pestaña. Al leerlo
// se valida SIEMPRE con la lista blanca (`destinoTrasLogin`): sólo una invitación a torneo
// con un token bien formado; cualquier otra cosa se descarta.
import { destinoTrasLogin } from "./torneo-nucleo.ts";

export const CLAVE_VOLVER = "yump:volver-invitacion";
/** Dos horas alcanzan para crear la cuenta y confirmarla; después se olvida. */
export const VIGENCIA_VOLVER_MS = 2 * 60 * 60 * 1000;

export interface Almacen { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

function almacen(): Almacen | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

/** Guarda la ruta de la invitación (sólo si pasa la lista blanca). */
export function guardarVolver(ruta: string, a: Almacen | null = almacen(), ahora = Date.now()): void {
  if (!a || !destinoTrasLogin(ruta)) return;
  try { a.setItem(CLAVE_VOLVER, JSON.stringify({ ruta, hasta: ahora + VIGENCIA_VOLVER_MS })); } catch { /* sin almacenamiento */ }
}

/** Devuelve y BORRA el destino pendiente, validado; null si no hay, venció o no es válido. */
export function tomarVolver(a: Almacen | null = almacen(), ahora = Date.now()): string | null {
  if (!a) return null;
  let crudo: string | null = null;
  try { crudo = a.getItem(CLAVE_VOLVER); a.removeItem(CLAVE_VOLVER); } catch { return null; }
  if (!crudo) return null;
  try {
    const v = JSON.parse(crudo) as { ruta?: unknown; hasta?: unknown };
    if (typeof v.ruta !== "string" || typeof v.hasta !== "number" || v.hasta < ahora) return null;
    return destinoTrasLogin(v.ruta);
  } catch { return null; }
}
