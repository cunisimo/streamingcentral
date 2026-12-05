// «¡Llegó Yump Play!»: la presentación de lanzamiento (pedido del dueño, 05/12/2026).
// PURO y apto para el cliente: las reglas de cuándo se dibuja, sin red ni DOM.
//
// Reglas aprobadas:
//  - Una sola vez por usuario para este lanzamiento. Con cuenta se registra en la base
//    (`juegos_presentacion_vista`, 032); el invitado, en el dispositivo (localStorage).
//    Cerrar con la × o tocar el botón la marcan como vista.
//  - Sólo donde Yump Play está activo para quien mira (`acceso` de `juegos_estado`, 029).
//  - Sólo en el Home y sólo si la sesión del navegador o de la app ENTRÓ por el Home: nunca
//    sobre el onboarding (es otra ruta y el gate redirige), una partida, una ficha ni una
//    entrada por invitación o enlace externo (la sesión que entró así no la ve).
//  - No demora el Home: se decide con la respuesta que el banner ya pide y aparece después de
//    una espera corta, cuando el Home ya se dibujó.
//  - Interruptor público APAGADO hasta que el dueño apruebe la versión (`presentacion`,
//    032). La compilación de PRUEBA de Android lo ignora por una bandera de build para que se
//    pueda revisar; la web y el AAB definitivo no la llevan.

import type { EstadoJuegos } from "./acceso-home.ts";

/** Lanzamiento al que pertenece esta presentación (coincide con la clave de 032). */
export const CLAVE_PRESENTACION = "yump-play-1.4";
/** Marca del dispositivo (invitados, y respaldo inmediato con cuenta). */
export const CLAVE_DISPOSITIVO = `yump:presentacion:${CLAVE_PRESENTACION}`;
/** Primera ruta de la sesión (sessionStorage) y marca de entrada por enlace externo. */
export const CLAVE_ENTRADA = "yump:entrada";
export const CLAVE_ENTRADA_EXTERNA = "yump:entrada-externa";
/** Espera después de montar el Home: no compite con su primera pintura. */
export const ESPERA_MS = 1200;

export const TEXTOS = {
  titulo: "¡Llegó Yump Play!",
  texto: "Juegos de cine y series para divertirte y competir. Probá Trivia Yump, subí en el ranking y desafiá a tus amigos.",
  boton: "Descubrir Yump Play",
  cerrar: "Cerrar",
  destino: "/jugar",
} as const;

/** La bandera de build de la compilación de prueba (sólo `prueba` la enciende). */
export function modoPrueba(valor: string | undefined): boolean {
  return valor === "prueba";
}

/** ¿La sesión entró por el Home? `primera` es la primera ruta registrada en la sesión. */
export function entroPorHome(primera: string | null, externa: boolean): boolean {
  if (externa) return false;
  if (primera == null) return true; // sin registro (almacenamiento bloqueado): el Home es lo único montado
  return primera === "/" || primera === "" || primera === "/index.html";
}

export interface EntradaPresentacion {
  estado: EstadoJuegos | null;
  conCuenta: boolean;
  vistaEnDispositivo: boolean;
  prueba: boolean;
  entradaPorHome: boolean;
}

export function debeMostrarse(e: EntradaPresentacion): boolean {
  const { estado } = e;
  if (!estado) return false; // mientras consulta o si falló, nada
  if (estado.acceso !== true) return false; // Yump Play no está activo para quien mira
  if (!estado.presentacion && !e.prueba) return false; // interruptor público apagado
  if (!e.entradaPorHome) return false;
  if (e.vistaEnDispositivo) return false;
  if (e.conCuenta && estado.presentacion_vista === true) return false;
  return true;
}
