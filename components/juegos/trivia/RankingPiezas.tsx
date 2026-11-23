"use client";
// «Yump Play» · piezas de la etapa 2 (ranking, Don Tito de Oro y vitrina), con la
// UI aprobada del prototipo: posiciones circulares que no se deforman, trofeo
// transparente chico al costado del avatar, insignia con mes y año.
import Link from "next/link";
import { useMemo } from "react";
import { rutaAvatar } from "@/lib/avatares";
import { supabaseBrowser } from "@/lib/supabase";
import { clienteTrivia } from "@/lib/trivia/cliente";
import { textoInsignia } from "@/lib/trivia/ranking-nucleo";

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
export function AvatarConTrofeo({ avatar, trofeo, eliminada = false }: { avatar: string | null; trofeo: boolean; eliminada?: boolean }) {
  return (<div className="jt-av"><img className="jt-a" src={avatarSrc(avatar, eliminada)} alt="" width={76} height={76} />
    {trofeo && <img className="jt-t" src={TROFEO_CHICO} alt="Don Tito de Oro" />}</div>);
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

type Seccion = "hoy" | "ranking" | "premio" | "archivo";
export function SubnavTrivia({ actual }: { actual: Seccion }) {
  const items: [Seccion, string, string][] = [["hoy", "/jugar/trivia", "Desafío de hoy"], ["ranking", "/jugar/trivia/ranking", "Ranking del mes"], ["premio", "/jugar/trivia/premio", "Don Tito de Oro"], ["archivo", "/jugar/trivia/archivo", "Archivo"]];
  return (<nav className="jt-subnav" aria-label="Secciones de la trivia">
    {items.map(([id, href, texto]) => <Link key={id} href={href} aria-current={actual === id ? "page" : undefined}>{texto}</Link>)}
  </nav>);
}

export function SubnavArea({ actual }: { actual: "juegos" | "vitrina" }) {
  return (<nav className="jt-subnav" aria-label="Secciones del área">
    <Link href="/jugar" aria-current={actual === "juegos" ? "page" : undefined}>Juegos</Link>
    <Link href="/jugar/vitrina" aria-current={actual === "vitrina" ? "page" : undefined}>Vitrina</Link>
  </nav>);
}
