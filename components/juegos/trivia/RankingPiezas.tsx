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
/** Llamita del LÍDER PROVISIONAL (mes en curso o en revisión): no es un premio; el trofeo
 *  queda reservado al ganador de un mes cerrado. Va en un círculo negro con borde sutil,
 *  superpuesto al borde inferior derecho del avatar, para distinguirla del aro dorado. */
export function Llamita() {
  return (<span className="jt-llama" role="img" aria-label="Líder provisional" title="Líder provisional"><svg viewBox="0 0 24 24" aria-hidden="true">
    <defs><linearGradient id="jt-llama-g" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#ed2f59" /><stop offset=".55" stopColor="#f58634" /><stop offset="1" stopColor="#f5c04a" /></linearGradient></defs>
    <path fill="url(#jt-llama-g)" d="M12 2.5c.6 3-1.6 4.6-3.2 6.6C7.3 11 6.5 12.8 6.5 14.8A5.5 5.5 0 0 0 12 20.5a5.5 5.5 0 0 0 5.5-5.7c0-2.3-1.1-3.9-2.2-5.2-.2 1.3-.8 2.3-1.8 2.8.3-3.4-.4-7.1-1.5-9.9Z" />
    <path fill="#fff4d6" d="M12 13.2c-1.3 1.3-2.2 2.4-2.2 3.7a2.2 2.2 0 0 0 4.4 0c0-1.2-.8-2.3-2.2-3.7Z" /></svg></span>);
}

export function AvatarConTrofeo({ avatar, trofeo, eliminada = false, lider = false }: { avatar: string | null; trofeo: boolean; eliminada?: boolean; lider?: boolean }) {
  return (<div className="jt-av"><img className="jt-a" src={avatarSrc(avatar, eliminada)} alt="" width={76} height={76} />
    {trofeo && <img className="jt-t" src={TROFEO_CHICO} alt="Don Tito de Oro" />}
    {!trofeo && lider && <Llamita />}</div>);
}

export function Cabecera({ migas, kicker, titulo, bajada }: { migas?: { href: string; texto: string }; kicker?: string; titulo: string; bajada?: string }) {
  return (<header className="jt-cab">
    <img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" srcSet="/juegos/trivia/fondo-760.webp 760w, /juegos/trivia/fondo-1400.webp 1400w" sizes="100vw" alt="" />
    <div className="jt-cab-in">
      <div className="jt-cab-txt">
        {migas && <nav className="jt-migas" aria-label="Volver"><Link href={migas.href}>‹ {migas.texto}</Link></nav>}
        <div>{kicker && <span className="jt-kicker">{kicker}</span>}<h1 tabIndex={-1}>{titulo}</h1></div>
        {bajada && <p>{bajada}</p>}
      </div>
      <img className="jt-cab-ilus" src={TROFEO_CHICO} alt="" />
    </div></header>);
}

/** Podio aprobado (2.º, 1.º, 3.º): trofeo sólo en un mes cerrado; en curso o en
 *  revisión, la llamita del líder provisional. Lo usan el ranking y la portada. */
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
