"use client";
// «Yump Play» · VOLVER (05/12/2026, segunda revisión): una flecha hacia la izquierda, siempre en
// el mismo lugar (arriba a la izquierda) y con nombre accesible «Volver». Reemplazó a las migas.
// El destino es FIJO por pantalla (la pantalla madre), no `history.back()`: así funciona igual
// al entrar por un enlace directo o al recargar, nunca saca de Yump y no arma bucles entre
// resultado, partida y portada. La cadena: Resultado/Partida → Trivia Yump → Yump Play →
// Inicio de Yump; Torneo → Mis torneos → Trivia Yump; Mi vitrina → Mi cuenta.
// Durante una partida avisa, sin impedir salir, que el reloj sigue corriendo: la partida y su
// reloj viven en el servidor (o en el token del invitado), así que salir nunca la reinicia.
import Link from "next/link";
import { useId, useState } from "react";

/** Destino de la flecha: una ruta interna o una acción (p. ej. dejar la vista de la partida). */
export type Volver = string | (() => void);

const FLECHA = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>;

export default function NavYump({ volver, aviso }: { volver: Volver; aviso?: string }) {
  return (<div className="jt-nav-cont">
    <nav className="jt-nav" aria-label="Navegación">
      {typeof volver === "string"
        ? <Link className="jt-volver" href={volver} aria-label="Volver" title="Volver">{FLECHA}</Link>
        : <button type="button" className="jt-volver" onClick={volver} aria-label="Volver" title="Volver">{FLECHA}</button>}
    </nav>
    {aviso && <p className="jt-nav-aviso" role="note">{aviso}</p>}
  </div>);
}

/** Acordeón de Yump Play: cerrado por defecto, con el estilo de los acordeones de Yump. */
export function Acordeon({ titulo, children, clase = "" }: { titulo: string; children: React.ReactNode; clase?: string }) {
  const [abierto, setAbierto] = useState(false);
  const panel = useId();
  return (<section className={`resenas jt-reglas ${clase}${abierto ? " abierto" : ""}`}>
    <button type="button" className="resenas-cab" aria-expanded={abierto} aria-controls={panel} onClick={() => setAbierto((a) => !a)}>
      <span className="resenas-t">{titulo}</span>
      <svg className="resenas-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    {abierto && <div id={panel} className="jt-reglas-cuerpo" role="region" aria-label={titulo}>{children}</div>}
  </section>);
}
