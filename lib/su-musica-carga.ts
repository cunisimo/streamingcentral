// «Su música» (CP2): carga diferida, sin React ni DOM para poder probarla.
//
// Contrato (lo fija lib/su-musica-carga.test.ts):
// - UNA consulta por montaje y título: se pide recién cuando el ancla se acerca
//   a la pantalla (margen de una pantalla) y nunca dos veces para la misma carga, por
//   más avisos de visibilidad o renders que haya.
// - Lo que vuelve se entrega sólo si la carga sigue viva: al desmontar, o al
//   cambiar de título (que crea otra carga), la respuesta vieja se descarta.
// - Un fallo de la consulta es «no hay música»: se entrega `[]` y la sección no
//   aparece. Nunca un mensaje de error.
// - Sin IntersectionObserver (navegador viejo o WebView recortada) se pide una
//   vez, apenas montado y fuera del render. Es la alternativa segura: una sola
//   consulta chica, sin bloquear la ficha.

// Una pantalla de anticipación ("100%" del alto del viewport): la consulta sale
// antes de que el usuario llegue, así el acordeón ya está cuando aparece.
export const MARGEN_ANTICIPACION = "100%";

export type ObservadorCtor = new (
  cb: (entradas: { isIntersecting: boolean }[]) => void,
  opciones: { rootMargin: string },
) => { observe(el: unknown): void; disconnect(): void };

export type EntornoCarga = {
  /** `globalThis.IntersectionObserver` o undefined si no existe. */
  Observador?: ObservadorCtor;
  /** Para la alternativa sin observador. */
  diferir: (fn: () => void) => () => void;
};

export type Carga = { soltar(): void };

/**
 * Observa `ancla` y, cuando se acerca, corre `consultar` UNA vez y entrega el
 * resultado con `alListo`, salvo que `soltar()` ya se haya llamado.
 */
export function iniciarCarga<T>(
  ancla: unknown,
  consultar: () => Promise<T[]>,
  alListo: (items: T[]) => void,
  entorno: EntornoCarga,
): Carga {
  let viva = true;
  let pedida = false;
  let desconectar: () => void = () => {};

  const pedir = () => {
    if (!viva || pedida) return;
    pedida = true;
    desconectar();
    let resultado: Promise<T[]>;
    try {
      resultado = consultar();
    } catch {
      resultado = Promise.resolve([]);
    }
    resultado
      .catch(() => [] as T[])
      .then((items) => { if (viva) alListo(Array.isArray(items) ? items : []); });
  };

  if (entorno.Observador) {
    try {
      const obs = new entorno.Observador((entradas) => {
        if (entradas.some((e) => e.isIntersecting)) pedir();
      }, { rootMargin: `${MARGEN_ANTICIPACION} 0px` });
      obs.observe(ancla);
      desconectar = () => obs.disconnect();
    } catch {
      desconectar = entorno.diferir(pedir);
    }
  } else {
    desconectar = entorno.diferir(pedir);
  }

  return {
    soltar() {
      viva = false;
      desconectar();
    },
  };
}

/** El entorno real del navegador. */
export function entornoNavegador(): EntornoCarga {
  const g = globalThis as { IntersectionObserver?: ObservadorCtor };
  return {
    Observador: typeof g.IntersectionObserver === "function" ? g.IntersectionObserver : undefined,
    diferir: (fn) => {
      const t = setTimeout(fn, 0);
      return () => clearTimeout(t);
    },
  };
}
