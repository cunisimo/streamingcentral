// La tanda de la ruleta entre la RPC y las tarjetas. PURO (sin Supabase ni
// TMDB) para poder probarlo con node --test.
//
// SUPRESIONES (issue #24, diciembre de 2026). `get_roulette_picks` elige por
// `title_availability.providers`, que guarda lo que dice TMDB. Para los títulos
// que el dueño verificó que NO están en una plataforma (supresiones activas),
// ese dato crudo los hacía elegibles igual: a quien sólo tiene Disney+ se le
// servía "Asesinos natos" con una tarjeta sin plataforma. La supresión central
// ya se aplicaba a la tarjeta (cardsByIds → resolverDisponibilidad); faltaba en
// la ELECCIÓN. Acá se aplica con el mismo registro y la misma función:
//
//   - de las plataformas por las que la RPC pudo elegir la fila (sus
//     proveedores ∩ las elegidas por el usuario) se quitan las suprimidas;
//   - si no queda ninguna, la fila no se sirve;
//   - para no devolver una tanda más chica, se le pide a la RPC un lugar extra
//     por cada supresión activa de las plataformas elegidas. El orden de la RPC
//     es un hash fijo por semilla (`order by md5(seed || id)`), así que pedir
//     más y cortar en TANDA da exactamente las primeras TANDA servibles.
//   - (2026-12-03) con 28 supresiones de Disney+ ese margen pasa el tope
//     silencioso de 40 de la RPC. Si la primera consulta trajo el máximo y no
//     alcanzó, `armarTanda` hace UNA vuelta más excluyendo lo ya visto: con el
//     mismo orden md5, la segunda vuelta continúa exactamente la secuencia.
//     Sólo pasa cuando caen suprimidas en la tanda; lo normal sigue siendo una.
//
// La base no se toca: `pv3:`, `title_availability` y la función siguen con el
// dato de TMDB, igual que en el resto de la app.
import type { MediaType, PlatformCode } from "./types";
import { SUPRESIONES, suprimirPlataformas, type SupresionManual } from "./supresiones-disponibilidad.ts";

// Cuántos candidatos pide cada tanda. El cliente los consume de a uno con
// "Otra": una query por tanda, no una por toque.
export const TANDA = 20;

// La función capa `p_limit` a 40 EN SILENCIO (ver la nota de la ruleta en
// CLAUDE.md): pedir más no da error, devuelve 40.
export const TOPE_RPC = 40;

const REGION = "AR";

// Lo que devuelve la RPC. `title`, `genres` y `vote_average` de acá NO se usan
// para mostrar: son snapshot de auditoría del pipeline y cambian con el idioma.
// `runtime` es la excepción: son minutos, no varían por locale, y es el único
// dato de duración que tenemos (`cardsByIds` siempre trae `runtime: null`,
// porque usa el shape liviano de card, no el de detalle). Por eso viene de acá.
// `providers` son los nombres crudos de `title_availability` (los que usó la
// RPC para elegir): es lo que permite aplicar las supresiones.
export interface FilaRpc {
  tmdb_id: number;
  media_type: MediaType;
  razon: string;
  advertencia: string | null;
  atencion: string | null;
  runtime: number | null;
  providers?: string[] | null;
}

const relevantes = (elegidas: PlatformCode[], supresiones: SupresionManual[]) =>
  supresiones.filter((s) => s.activa && s.region === REGION && elegidas.includes(s.plataforma));

/** Cuántas filas pedirle a la RPC: la tanda más un lugar por supresión que podría caer en ella. */
export function limiteRpc(elegidas: PlatformCode[], supresiones: SupresionManual[] = SUPRESIONES): number {
  return Math.min(TOPE_RPC, TANDA + relevantes(elegidas, supresiones).length);
}

function servibles<T extends FilaRpc>(
  filas: T[], elegidas: PlatformCode[], codigosDe: (nombres: string[]) => PlatformCode[],
  supresiones: SupresionManual[],
): T[] {
  const claves = new Set(relevantes(elegidas, supresiones).map((s) => s.clave));
  return filas.filter((f) => {
    const clave = `${f.media_type}:${f.tmdb_id}`;
    if (!claves.has(clave)) return true; // sin supresión que aplicar: como siempre
    const coinciden = codigosDe(f.providers ?? []).filter((c) => elegidas.includes(c));
    return suprimirPlataformas(clave, REGION, coinciden, supresiones).length > 0;
  });
}

/** Las filas que forman la tanda, en el orden de la RPC, sin las que sólo coincidían por una plataforma suprimida. */
export function filasDeLaTanda<T extends FilaRpc>(
  filas: T[], elegidas: PlatformCode[], codigosDe: (nombres: string[]) => PlatformCode[],
  supresiones: SupresionManual[] = SUPRESIONES,
): T[] {
  return servibles(filas, elegidas, codigosDe, supresiones).slice(0, TANDA);
}

/** Vueltas máximas contra la RPC. Dos dan 80 filas: alcanzan mientras haya ≤ 60 supresiones por plataforma (lo fija un test). */
export const MAX_VUELTAS = 2;

/**
 * Arma la tanda pidiéndole filas a la RPC. `pedir(excluirExtra, limite)` hace
 * la consulta agregando `excluirExtra` a lo que el usuario ya vio. Repite sólo
 * si la vuelta anterior trajo el máximo pedido (puede haber más) y todavía no
 * hay TANDA servibles.
 */
export async function armarTanda<T extends FilaRpc>(
  pedir: (excluirExtra: number[], limite: number) => Promise<T[]>,
  elegidas: PlatformCode[], codigosDe: (nombres: string[]) => PlatformCode[],
  supresiones: SupresionManual[] = SUPRESIONES,
): Promise<T[]> {
  const limite = limiteRpc(elegidas, supresiones);
  const vistos: number[] = [];
  const tanda: T[] = [];
  for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
    const filas = await pedir([...vistos], limite);
    for (const f of filas) vistos.push(f.tmdb_id);
    tanda.push(...servibles(filas, elegidas, codigosDe, supresiones));
    if (tanda.length >= TANDA || filas.length < limite) break;
  }
  return tanda.slice(0, TANDA);
}
