"use client";
// «Yump Play» · piezas de la etapa 2 (ranking, Don Tito de Oro y vitrina), con la
// UI aprobada del prototipo: posiciones circulares que no se deforman, trofeo
// transparente chico al costado del avatar, insignia con mes y año.
import Link from "next/link";
import { useMemo } from "react";
import { rutaAvatar } from "@/lib/avatares";
import { supabaseBrowser } from "@/lib/supabase";
import { clienteTrivia } from "@/lib/trivia/cliente";
import { mesLargo, nombreVisible, podio, textoInsignia, type Ranking } from "@/lib/trivia/ranking-nucleo";

export const TROFEO = "/juegos/trivia/trofeo.webp";
export const TROFEO_CHICO = "/juegos/trivia/trofeo-sm.webp";

/** El cliente se crea en la primera llamada, nunca al renderizar (export estático). */
export function useClienteTrivia() {
  return useMemo(() => clienteTrivia({ rpc: (fn, args) => supabaseBrowser().rpc(fn, args) }), []);
}

// Silueta neutra para una cuenta eliminada: sin nombre ni avatar (P-09).
const SILUETA = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#3a3842"/><circle cx="32" cy="25" r="11" fill="#6b6874"/><path d="M12 58c2-12 10-18 20-18s18 6 20 18z" fill="#6b6874"/></svg>');

/** Un id del catálogo → la ruta del avatar (nunca texto de la base en el src). */
export const avatarSrc = (id: string | null, eliminada = false) => (eliminada ? SILUETA : rutaAvatar({ avatar_seed: id }));

/** Posición circular de tamaño fijo; el texto se achica con los dígitos. */
export function PosC({ n, clase = "" }: { n: number | string; clase?: string }) {
  return <span className={`jt-pos-c ${clase}`} data-d={String(n).length}>{n}</span>;
}

export function Insignia({ mes }: { mes: string }) {
  return <span className="jt-insignia"><span className="jt-i"><img src={TROFEO_CHICO} alt="" /></span>{textoInsignia(mes)}</span>;
}

/** Avatar con el trofeo chico al costado (podio de un mes cerrado y vitrina). */
/** Corona del LÍDER PROVISIONAL (mes o torneo en curso o finalizando). Reemplazó a la llamita
 *  (05/12/2026): el fuego quedó sólo para la racha. No es un premio: en un mes cerrado manda el
 *  Don Tito de Oro (y en un torneo terminado, la medalla), sin acumular corona. Va sobre el borde
 *  superior del círculo del avatar, sin tapar la cara. Con empate exacto en el primer puesto,
 *  todos los líderes la llevan (todos tienen la posición 1). */
export function Corona() {
  return (<span className="jt-corona" role="img" aria-label="Líder provisional" title="Líder provisional"><svg viewBox="0 0 32 22" aria-hidden="true">
    <defs><linearGradient id="jt-corona-g" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#f58634" /><stop offset="1" stopColor="#ffd36b" /></linearGradient></defs>
    <path fill="url(#jt-corona-g)" stroke="#1a0f24" strokeWidth="1.6" strokeLinejoin="round" d="M3 19.5 1.6 6.8l7.6 5.4L16 2.2l6.8 10 7.6-5.4L29 19.5Z" />
    <rect x="3" y="17" width="26" height="3.6" rx="1.4" fill="#ed2f59" stroke="#1a0f24" strokeWidth="1.2" />
    <circle cx="16" cy="11.6" r="1.9" fill="#fff4d6" /></svg></span>);
}

export function AvatarConTrofeo({ avatar, trofeo, eliminada = false, lider = false }: { avatar: string | null; trofeo: boolean; eliminada?: boolean; lider?: boolean }) {
  return (<div className="jt-av"><img className="jt-a" src={avatarSrc(avatar, eliminada)} alt="" width={76} height={76} />
    {trofeo && <img className="jt-t" src={TROFEO_CHICO} alt="Don Tito de Oro" />}
    {!trofeo && lider && <Corona />}</div>);
}

export function Cabecera({ kicker, titulo, bajada }: { kicker?: string; titulo: string; bajada?: string }) {
  return (<header className="jt-cab">
    <img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" srcSet="/juegos/trivia/fondo-760.webp 760w, /juegos/trivia/fondo-1400.webp 1400w" sizes="100vw" alt="" />
    <div className="jt-cab-in">
      <div className="jt-cab-txt">
        <div>{kicker && <span className="jt-kicker">{kicker}</span>}<h1 tabIndex={-1}>{titulo}</h1></div>
        {bajada && <p>{bajada}</p>}
      </div>
      <img className="jt-cab-ilus" src={TROFEO_CHICO} alt="" />
    </div></header>);
}

/** Podio aprobado (2.º, 1.º, 3.º): trofeo sólo en un mes cerrado; en curso o en
 *  revisión, la corona del líder provisional. Lo usan el ranking y la portada. */
export function Podio({ r }: { r: Ranking }) {
  const cerrado = r.estado === "cerrado";
  return (<section className="jt-podio-card" aria-label="Podio">
    <span className="jt-kicker">{cerrado ? `Podio de ${mesLargo(r.mes)}` : `Así va ${mesLargo(r.mes)}`}</span>
    <div className="jt-podio">{podio(r.filas).map(({ fila, lugar }) => (
      <div key={`${lugar}-${fila.pos}`} className={`jt-escalon jt-p${lugar}`}>
        <AvatarConTrofeo avatar={fila.avatar} eliminada={fila.eliminada} trofeo={cerrado && fila.pos === 1} lider={!cerrado && fila.pos === 1} />
        <div className="jt-nom">{nombreVisible(fila)}</div><div className="jt-pts">{fila.aciertos} aciertos</div>
        {!cerrado && fila.pos === 1 && <div className="jt-lider-txt">Líder provisional</div>}
        <div className="jt-bloque">{fila.pos}</div></div>))}</div>
  </section>);
}

type Seccion = "hoy" | "ranking" | "torneos" | "premio" | "vitrina" | "archivo";
// «Mis torneos» (etapa 3, aprobada el 27/11) va entre «Ranking del mes» y «Don Tito de Oro».
export function SubnavTrivia({ actual }: { actual: Seccion }) {
  const items: [Seccion, string, string][] = [["hoy", "/jugar/trivia", "Desafío de hoy"], ["ranking", "/jugar/trivia/ranking", "Ranking del mes"], ["torneos", "/jugar/torneos", "Mis torneos"], ["premio", "/jugar/trivia/premio", "Don Tito de Oro"], ["vitrina", "/jugar/trivia/vitrina", "Vitrina"], ["archivo", "/jugar/trivia/archivo", "Archivo"]];
  return (<nav className="jt-subnav" aria-label="Secciones de Trivia Yump">
    {items.map(([id, href, texto]) => <Link key={id} href={href} aria-current={actual === id ? "page" : undefined}>{texto}</Link>)}
  </nav>);
}
