"use client";
// «Mundialito Yump» · piezas compartidas por las pantallas. Diseño APROBADO el 13/12/2026 (la
// muestra de docs/yump-play/prototipo-mundialito): mismas clases (jt-* reales y mu-* propias).
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { ES_NATIVO } from "@/lib/plataforma";
import type { MensajeCompartir } from "@/lib/compartir";
import { abrirWhatsapp } from "@/lib/torneos/torneo-nucleo";
import { clienteMundialito } from "@/lib/mundialito/cliente";
import {
  ILUSTRACION, RONDAS, TEXTO_SUERTE, ladoDe, urlFondo, pctDe, pendiente, posDe, rutaCruce, suerte, tituloEn, urlPoster,
  type CruceMu, type Desde, type Lado, type MundialMu,
} from "@/lib/mundialito/nucleo";
import { InvitarAlternativas } from "@/components/juegos/torneos/TorneoPiezas";

export function useMundialito() {
  return useMemo(() => clienteMundialito({ rpc: (fn, args) => supabaseBrowser().rpc(fn, args) }), []);
}

const I = {
  chev: <path d="M6 9l6 6 6-6" />, der: <path d="M9 6l6 6-6 6" />, check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  reloj: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, cuadro: <path d="M4 5h5v5H4zM4 14h5v5H4zM9 7.5h4v9H9M13 12h7" />,
};
export function Ico({ n, c = "" }: { n: keyof typeof I; c?: string }) {
  return <svg className={`mu-ico ${c}`} viewBox="0 0 24 24" aria-hidden="true">{I[n]}</svg>;
}
export function IcoWa() {
  return (<svg className="mu-ico mu-wa-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z" /></svg>);
}

/** La copa del Mundialito con el símbolo oficial de Yump (`assets/brand/yump-simbolo.png`, sin
 *  modificar) en el medallón. El dorado queda sólo en la copa. */
export const COPA = "/juegos/mundialito/copa-yump.webp";

/** Ambientación de celebración: confeti moderado con los colores de Yump, luces de estadio y
 *  destellos (todo en CSS, decorativo). Con «reducir movimiento», el confeti queda quieto. */
export function Festejo({ chico = false }: { chico?: boolean }) {
  return (<span className={`mu-festejo${chico ? " mu-festejo-chico" : ""}`} aria-hidden="true">
    {Array.from({ length: chico ? 8 : 16 }, (_, i) => <i key={i} />)}</span>);
}

export function Poster({ path, ancho = 185, className = "" }: { path: string | null | undefined; ancho?: 92 | 185 | 342 | 500; className?: string }) {
  const [falla, setFalla] = useState(false);
  const src = urlPoster(path, ancho);
  if (!src || falla) return <span className={`mu-poster mu-sin-img ${className}`} aria-hidden="true" />;
  return <img className={`mu-poster ${className}`} src={src} alt="" loading="lazy" decoding="async" onError={() => setFalla(true)} />;
}

/** Portada de un mundial: la imagen elegida en el panel (un fondo de TMDB o la ilustración) o, si
 *  no hay, el mosaico con los primeros pósters. */
export function Arte({ posters, portada }: { posters: string[]; portada?: string | null }) {
  const una = portada === "ilustracion" ? ILUSTRACION : urlFondo(portada);
  if (una) return <span className="mu-arte mu-arte-una" aria-hidden="true"><img src={una} alt="" decoding="async" /></span>;
  return (<span className="mu-arte" aria-hidden="true">
    {posters.slice(0, 4).map((p, i) => { const s = urlPoster(p, 342); return <span key={i}>{s && <img src={s} alt="" decoding="async" />}</span>; })}
  </span>);
}

export function Avance({ hechos, total }: { hechos: number; total: number }) {
  return <span className="mu-avance" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < hechos ? "on" : ""} />)}</span>;
}

/** Pestañas de rondas. `actual` marca la ronda en juego con un punto. */
export function Tabs({ activa, actual, onElegir, clase = "" }: { activa: number; actual: number | null; onElegir: (r: number) => void; clase?: string }) {
  return (<div className={`mu-tabs ${clase}`} role="group" aria-label="Rondas">
    {RONDAS.map((r, i) => (<button key={r} type="button" aria-pressed={activa === i + 1} data-ir={i + 1} onClick={() => onElegir(i + 1)}>
      {r}{actual === i + 1 && <i title="Ronda actual" />}</button>))}
  </div>);
}

/** Cruce en dos renglones (listas, «Mis votos», cuadro). Dice quién pasó y cuál elegiste. */
export function Partido({ m, c, chico = false, pie = false, desde }: { m: MundialMu; c: CruceMu; chico?: boolean; pie?: boolean; desde?: Desde }) {
  if (c.a == null || c.b == null) {
    return (<div className={`mu-partido mu-futuro ${chico ? "mu-chico" : ""}`}>
      {[0, 1].map((l) => (<span key={l} className="mu-lado"><span className="mu-hueco" />
        <span className="mu-nom">{chico ? "A definir" : `Ganadora del cruce ${(c.numero - 1) * 2 + l + 1}`}</span></span>))}
    </div>);
  }
  const resuelto = c.fase === "resuelto";
  const falta = pendiente(c);
  const s = suerte(c);
  let txt = "", cl = "";
  if (pie) {
    if (s) { txt = TEXTO_SUERTE[s]; cl = s === "avanzo" || s === "campeona" ? "mu-bien" : s === "eliminada" ? "mu-mal" : ""; }
    else if (resuelto) txt = c.resolucion === "sorteo" ? `¡Por penales! ${c.sorteo?.motivo === "sin_votos" ? "No recibió votos" : "Terminó empatado"}` : m.sesion ? "No votaste este cruce" : "";
    if (s && c.resolucion === "sorteo") txt += " · por penales";
  } else if (chico && falta) { txt = "Votar"; cl = "mu-votar"; }
  else if (chico && resuelto && c.resolucion === "sorteo") { txt = "Penales"; }
  const lados = (["a", "b"] as Lado[]).map((l) => {
    const t = tituloEn(m, posDe(c, l));
    const mio = c.mi_voto === l, pasa = resuelto && ladoDe(c, c.ganador) === l;
    const pct = pctDe(c, l);
    return (<span key={l} className={`mu-lado ${resuelto ? (pasa ? "mu-pasa" : "mu-cae") : ""} ${mio ? "mu-mio" : ""}`}>
      <Poster path={t?.poster} ancho={92} /><span className="mu-nom">{t?.titulo}</span>
      {mio && <span className="mu-voto" title="Tu voto"><Ico n="check" /><span className={chico ? "jt-oculto" : ""}>Tu voto</span></span>}
      {pct != null && <span className="mu-pct">{pct}%</span>}
    </span>);
  });
  return (<Link className={`mu-partido ${chico ? "mu-chico" : ""} ${falta ? "mu-falta" : ""}`} href={rutaCruce(m.id, c.id, desde)}>
    {lados}{txt && <span className={`mu-partido-pie ${cl}`}>{txt}</span>}
  </Link>);
}

/** Cruce que todavía no votaste: los dos pósters mandan y la acción está en el medio. */
export function Duelo({ m, c }: { m: MundialMu; c: CruceMu }) {
  const a = tituloEn(m, c.a), b = tituloEn(m, c.b);
  return (<Link className="mu-duelo" href={rutaCruce(m.id, c.id)}>
    <Poster path={a?.poster} ancho={342} />
    <span className="mu-duelo-txt"><b>{a?.titulo}</b><span className="mu-duelo-vs"><span className="jt-btn jt-btn-yump jt-btn-ch">Votar</span></span><b>{b?.titulo}</b></span>
    <Poster path={b?.poster} ancho={342} />
  </Link>);
}

/** Fila de acciones con «Compartir»: abre WhatsApp directo con el mensaje y el enlace, como
 *  «Invitar a alguien» de los torneos. Nunca marca nada como enviado. Las alternativas (otra
 *  app, copiar, reintentar) aparecen SÓLO si la apertura falla. */
export function FilaCompartir({ mensaje, clase, children, avisar }: { mensaje: MensajeCompartir | null; clase: string; children?: React.ReactNode; avisar: (s: string) => void }) {
  const [fallo, setFallo] = useState(false);
  const alt = useRef<HTMLDivElement>(null);
  const abrir = () => {
    if (!mensaje) return;
    const r = abrirWhatsapp(mensaje, { esNativo: ES_NATIVO });
    setFallo(r === "bloqueado");
    if (r === "bloqueado" && fallo) avisar("WhatsApp sigue sin abrir");
  };
  useEffect(() => {
    if (!fallo || !alt.current) return;
    alt.current.querySelector("button")?.focus({ preventScroll: true });
    alt.current.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [fallo]);
  return (<>
    <div className={clase}>{children}
      {mensaje && <button type="button" className="jt-btn jt-to-btn-wa jt-btn-ch" onClick={abrir}><IcoWa />Compartir</button>}
    </div>
    {fallo && mensaje && <div className="mu-alt" ref={alt}><InvitarAlternativas m={mensaje} avisar={avisar} reintentar={abrir} /></div>}
  </>);
}

export const COMO_FUNCIONA = (<ul>
  <li><b>Cada mundial</b> empieza con 16 películas o series elegidas por Yump y una temática. Se enfrentan de a dos: octavos, cuartos, semifinales y final.</li>
  <li><b>Cada ronda dura 48 horas.</b> Todos sus cruces abren y cierran juntos, y la ronda siguiente empieza en ese momento, con todos sus cruces definidos. Un mundial dura 8 días.</li>
  <li><b>Elegís una</b> en cada cruce y confirmás tu voto: es uno por cruce y no se cambia. Para votar necesitás iniciar sesión; sin cuenta podés mirar todo.</li>
  <li><b>Después de votar</b> ves los porcentajes parciales. Al cerrar el cruce, los votos y porcentajes finales. La más votada pasa de ronda.</li>
  <li><b>Penales:</b> si al cierre los dos títulos tienen los mismos votos, o el cruce no recibió ninguno, se define por un sorteo automático entre los dos. Se hace una sola vez, queda registrado y no cambia. El resultado lo informa: «terminó empatado» o «no recibió votos».</li>
  <li><b>Gana un título.</b> La ganadora queda en «Ganadores». Votar no suma puntos, premios ni insignias.</li>
  <li><b>«Mis votos»</b> guarda lo que elegiste y te muestra si tu elegida avanzó o quedó eliminada.</li>
</ul>);

export function Cargando() {
  return <div className="jt-wrap mu-ancho"><p className="jt-nota" role="status" style={{ paddingTop: 20 }}>Cargando…</p></div>;
}
export function Aviso({ texto, volver = "/jugar/mundialito", boton = "Ir a Mundialito Yump" }: { texto: string; volver?: string; boton?: string }) {
  return (<div className="jt-wrap mu-ancho"><div className="jt-aviso jt-sec" role="alert">{texto}</div>
    <div className="jt-fila-btn"><Link className="jt-btn jt-btn-sec" href={volver}>{boton}</Link></div></div>);
}
