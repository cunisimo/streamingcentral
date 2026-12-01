// «Elegidas para vos»: reutilizar el riel al volver al Home dentro de la misma pestaña.
//
// POR QUÉ (medido en Producción el 01/12/2026, con sesión): cada vez que el Home se vuelve a
// montar —volver desde una ficha, desde el Top, desde Mi cuenta— el riel repetía la cadena
// entera: 3 lecturas de Supabase desde el navegador y el POST a /api/te-va-a-gustar, con el
// esqueleto en pantalla ~1,3 s después de que ya estaban los demás rieles. El resultado no
// había cambiado: misma cuenta, mismas plataformas, mismo Home y ningún dato nuevo.
//
// QUÉ SE GUARDA: en memoria del módulo (vive mientras la pestaña no se recarga; nada en
// localStorage ni sessionStorage), el riel YA CALCULADO por el servidor, con su clave:
// cuenta + plataformas + lo que muestra el Home + la versión de los datos del usuario.
//
// CUÁNDO NO SE REUTILIZA (no cambia lo que se recomienda, sólo evita pedirlo de nuevo):
//   - cualquier escritura del usuario en esta pestaña que el recomendador usa (votar,
//     Mi lista, Ya la vi, descartar o deshacer un descarte) sube la versión → clave nueva;
//   - cambió el Home (otro día, otro toggle, otras plataformas) → clave nueva;
//   - pasaron más de 5 minutos → se vuelve a pedir (cubre escrituras desde otro
//     dispositivo o pestaña, que esta pestaña no ve);
//   - recargar la página vacía la memoria.
export const VIGENCIA_MEMO_MS = 5 * 60 * 1000;

let version = 0;
/** Sube la versión: lo llama toda escritura que afecta al riel. */
export function tocarDatosReco(): void { version++; }
export function versionDatosReco(): number { return version; }

/** Clave del riel. Las plataformas se ordenan: "n,d,m" y "m,d,n" son el mismo pedido. */
export function claveMemoReco(uid: string, plataformas: readonly string[], enHome: string, v = version): string {
  return `${uid}|${[...plataformas].sort().join(",")}|${v}|${enHome}`;
}

interface Entrada<T> { valor: T; guardado: number }

export function crearMemo<T>(vigenciaMs = VIGENCIA_MEMO_MS, ahora: () => number = Date.now) {
  const m = new Map<string, Entrada<T>>();
  return {
    leer(clave: string): T | undefined {
      const e = m.get(clave);
      if (!e) return undefined;
      if (ahora() - e.guardado > vigenciaMs) { m.delete(clave); return undefined; }
      return e.valor;
    },
    guardar(clave: string, valor: T): void {
      // Una sola entrada por cuenta y plataformas: lo viejo no sirve más.
      const prefijo = clave.split("|").slice(0, 2).join("|") + "|";
      for (const k of m.keys()) if (k.startsWith(prefijo)) m.delete(k);
      m.set(clave, { valor, guardado: ahora() });
    },
    tamaño: () => m.size,
  };
}
