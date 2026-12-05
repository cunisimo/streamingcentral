// Si se dibuja el acceso a «Yump Play» en el Home, con la respuesta de `juegos_estado`.
// `acceso` (029) = el área está activa PARA QUIEN CONSULTA: el interruptor público o, en
// la prueba restringida, una cuenta autorizada. Antes de la 029 sólo existía `yump_play`
// (el interruptor público). La restricción real vive en la base: esto sólo decide si se
// dibuja el banner.
export interface EstadoJuegos {
  yump_play?: boolean;
  acceso?: boolean;
  /** 032: interruptor público de la presentación de lanzamiento. */
  presentacion?: boolean;
  /** 032: la cuenta que consulta ya la vio (false sin sesión). */
  presentacion_vista?: boolean;
}

export function bannerVisible(data: EstadoJuegos | null | undefined): boolean {
  if (!data) return false;
  return typeof data.acceso === "boolean" ? data.acceso : !!data.yump_play;
}
