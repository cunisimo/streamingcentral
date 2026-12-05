"use client";
// «Yump Play» · navegación compacta y consistente (05/12/2026): las pantallas de /jugar no
// tienen la barra de Yump, así que ESTA es la salida al Inicio. Tres enlaces con texto
// (nunca sólo un logo ni el «atrás» del navegador): Inicio de Yump, la portada de Yump Play
// y la portada de Trivia Yump. Durante una partida avisa, sin impedir salir, que el reloj
// sigue corriendo: la partida y su reloj viven en el servidor (o en el token del invitado),
// así que salir nunca la reinicia ni la duplica.
import Link from "next/link";
import { useId, useState } from "react";
import { NOMBRE_AREA } from "@/lib/juegos/catalogo";

export type SeccionNav = "play" | "trivia" | null;

export default function NavYump({ actual = null, aviso }: { actual?: SeccionNav; aviso?: string }) {
  return (<div className="jt-nav-cont">
    <nav className="jt-nav" aria-label="Navegación de Yump Play">
      <Link className="jt-nav-l jt-nav-inicio" href="/">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10l9-7 9 7v9a2 2 0 0 1-2 2h-4v-6h-6v6H5a2 2 0 0 1-2-2z" /></svg>
        <span>Inicio<span className="jt-nav-largo"> de Yump</span></span>
      </Link>
      <span className="jt-nav-sep" aria-hidden="true">›</span>
      <Link className="jt-nav-l" href="/jugar" aria-current={actual === "play" ? "page" : undefined}>{NOMBRE_AREA}</Link>
      <span className="jt-nav-sep" aria-hidden="true">›</span>
      <Link className="jt-nav-l" href="/jugar/trivia" aria-current={actual === "trivia" ? "page" : undefined}>Trivia Yump</Link>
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
