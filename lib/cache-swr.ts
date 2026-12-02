// Caché con COPIA UTILIZABLE («stale-while-revalidate»), núcleo puro (02/12/2026).
//
// POR QUÉ: con poco tráfico (desde el 8/11 la app recibe cientos de pedidos por día) casi
// todo lo guardado vence antes de que alguien lo vuelva a pedir, y leer una clave NO le
// renueva el vencimiento. Una composición del Home en frío pedía ~400 disponibilidades a
// TMDB (`pv3:`, 8 h) y tardaba 5–22 s. Ver docs/YUMP-PLAY-ETAPA3.md §11.12–§11.13.
//
// CÓMO: cada valor se guarda en un SOBRE `{ __s: 1, v, f }` con `f` = «fresco hasta» y un
// vencimiento real en Redis = la vida máxima de la copia:
//   - fresco            → se devuelve;
//   - vencido, con copia → se devuelve la copia YA y se actualiza en segundo plano (después
//                          de responder), una sola vez por clave aunque la pidan muchos;
//   - sin nada          → se produce en el momento, como siempre.
// Un resultado que no vale (un fallo) no se guarda nunca, ni en primer ni en segundo plano.
//
// TRANSICIÓN: el sobre vive bajo otra clave (`s1:<clave>`) para no mezclar formatos con el
// código anterior (vistas previas y una eventual vuelta atrás comparten la misma Redis). La
// clave vieja, si todavía existe, se usa como copia vencida y se actualiza al formato nuevo.

export interface Sobre<T> { __s: 1; v: T; f: number }

export function esSobre<T>(x: unknown): x is Sobre<T> {
  return !!x && typeof x === "object" && (x as { __s?: unknown }).__s === 1 && "v" in (x as object) && typeof (x as { f?: unknown }).f === "number";
}

export interface PlazosSwr {
  /** Segundos que el valor se considera fresco. */
  fresca: number;
  /** Segundos de vida total de la copia en Redis (≥ fresca). */
  maxima: number;
}

export interface DepsSwr<T> {
  clave: string;
  /** Clave anterior al sobre (el valor plano del código viejo), si existe. */
  legado?: string;
  plazos: PlazosSwr;
  leer: (clave: string) => Promise<unknown>;
  escribir: (clave: string, valor: Sobre<T>, ttlSeg: number) => Promise<void>;
  producir: () => Promise<T>;
  /** true = el valor merece guardarse (false: hubo un fallo; se devuelve sin guardar). */
  vale: (v: T) => boolean;
  ahora: () => number;
  /**
   * Programa la actualización en segundo plano. Devuelve false si no hay segundo plano
   * disponible (entonces se sirve la copia igual y la actualiza un pedido posterior).
   * `tarea` ya trae la deduplicación adentro.
   */
  programar: (tarea: () => Promise<void>) => boolean;
  /** Aparta la actualización de la clave (una por clave, entre procesos). false = ya la hace otro. */
  apartar: (clave: string) => Promise<boolean>;
  /** Avisos para el log: qué pasó con la copia. */
  avisar?: (e: EventoSwr) => void;
}

export type EventoSwr =
  | { tipo: "fresco" | "copia" | "legado" | "produce" | "copia-sin-fondo"; clave: string }
  | { tipo: "refrescado" | "refresco-no-vale" | "refresco-fallo" | "refresco-ya-en-curso"; clave: string; ms?: number };

export const PREFIJO_SOBRE = "s1:";

export function claveDelSobre(clave: string): string { return PREFIJO_SOBRE + clave; }

export function sobre<T>(v: T, ahora: number, fresca: number): Sobre<T> {
  return { __s: 1, v, f: ahora + fresca * 1000 };
}

/** Actualiza la clave y escribe el sobre nuevo si el valor vale. Nunca lanza. */
async function refrescar<T>(d: DepsSwr<T>): Promise<void> {
  const t0 = d.ahora();
  try {
    if (!(await d.apartar(d.clave))) { d.avisar?.({ tipo: "refresco-ya-en-curso", clave: d.clave }); return; }
    const v = await d.producir();
    if (!d.vale(v)) { d.avisar?.({ tipo: "refresco-no-vale", clave: d.clave, ms: d.ahora() - t0 }); return; }
    await d.escribir(claveDelSobre(d.clave), sobre(v, d.ahora(), d.plazos.fresca), d.plazos.maxima);
    d.avisar?.({ tipo: "refrescado", clave: d.clave, ms: d.ahora() - t0 });
  } catch {
    d.avisar?.({ tipo: "refresco-fallo", clave: d.clave, ms: d.ahora() - t0 });
  }
}

export async function resolverSwr<T>(d: DepsSwr<T>): Promise<T> {
  const leido = await d.leer(claveDelSobre(d.clave));
  if (esSobre<T>(leido)) {
    if (d.ahora() < leido.f) { d.avisar?.({ tipo: "fresco", clave: d.clave }); return leido.v; }
    const ok = d.programar(() => refrescar(d));
    d.avisar?.({ tipo: ok ? "copia" : "copia-sin-fondo", clave: d.clave });
    return leido.v;
  }
  if (d.legado) {
    const viejo = await d.leer(d.legado);
    if (viejo !== null && viejo !== undefined) {
      const ok = d.programar(() => refrescar(d));
      d.avisar?.({ tipo: ok ? "legado" : "copia-sin-fondo", clave: d.clave });
      return viejo as T;
    }
  }
  d.avisar?.({ tipo: "produce", clave: d.clave });
  const v = await d.producir();
  if (d.vale(v)) await d.escribir(claveDelSobre(d.clave), sobre(v, d.ahora(), d.plazos.fresca), d.plazos.maxima);
  return v;
}

/**
 * Deduplicación DENTRO del proceso: una clave que ya se está actualizando acá no se vuelve
 * a programar (dos lecturas de la misma clave en el mismo pedido o en pedidos simultáneos).
 * La reserva entre procesos la hace Redis (`SET NX PX`).
 */
export function crearDeduplicador() {
  const enCurso = new Set<string>();
  return {
    envolver(clave: string, tarea: () => Promise<void>): (() => Promise<void>) | null {
      if (enCurso.has(clave)) return null;
      enCurso.add(clave);
      return async () => { try { await tarea(); } finally { enCurso.delete(clave); } };
    },
    /** Suelta la marca sin correr nada (no hubo segundo plano para esta clave). */
    soltar(clave: string): void { enCurso.delete(clave); },
    enCurso: () => enCurso.size,
  };
}
