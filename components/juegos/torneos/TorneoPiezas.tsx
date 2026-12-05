"use client";
// «Yump Play» · etapa 3: piezas de las pantallas de torneos privados (migración 028), con
// la UX APROBADA por el dueño (27/11): estado como etiqueta, invitación compacta, reglas en
// un solo acordeón, administración en «Opciones del torneo» y la medalla PLATEADA del torneo
// (el trofeo dorado sigue siendo sólo del Don Tito de Oro).
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ES_NATIVO } from "@/lib/plataforma";
import { esCancelacion } from "@/lib/compartir-accion";
import type { MensajeCompartir } from "@/lib/compartir";
import { nombreVisible, tiempoMes } from "@/lib/trivia/ranking-nucleo";
import {
  abrirWhatsapp, fechaCorta, mensajeComoTexto, mensajeInvitacionTorneo, sumarDias, urlInvitacion,
  type EstadoTorneo,
} from "@/lib/torneos/torneo-nucleo";
import type { FilaClasificacion, PersonaPublica, ResumenTorneo } from "@/lib/torneos/tipos";
import { AvatarConTrofeo, PosC, avatarSrc } from "@/components/juegos/trivia/RankingPiezas";

/** El estado se MUESTRA, nunca se elige. «en_revision» se presenta como «Finalizando». */
export const ESTADO_TXT: Record<EstadoTorneo | "cancelado", string> = { pendiente: "Programado", activo: "En juego", en_revision: "Finalizando", terminado: "Terminado", cancelado: "Cancelado" };

/** «Resultados finales el [fecha] a las [hora]»: 00:00 del segundo día posterior al último. */
export const finalesEl = (t: Pick<ResumenTorneo, "fin">) => `${fechaCorta(sumarDias(t.fin, 2))} a las 00:00`;

export const rutaTorneo = (id: string) => `/jugar/torneos/torneo/?id=${encodeURIComponent(id)}`;
export const nombreDe = (p: PersonaPublica) => nombreVisible(p);

export function Cabecera({ kicker, titulo, bajada, meta, ilus = "telefono" }: { kicker?: string; titulo: string; bajada?: string; meta?: React.ReactNode; ilus?: "telefono" | "claqueta" | "ninguna" }) {
  return (<header className="jt-cab">
    <img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" srcSet="/juegos/trivia/fondo-760.webp 760w, /juegos/trivia/fondo-1400.webp 1400w" sizes="100vw" alt="" />
    <div className="jt-cab-in">
      <div className="jt-cab-txt">
        <div>{kicker && <span className="jt-kicker">{kicker}</span>}<h1 tabIndex={-1}>{titulo}</h1></div>
        {bajada && <p>{bajada}</p>}
        {meta && <div className="jt-to-cab-meta">{meta}</div>}
      </div>
      {ilus !== "ninguna" && <img className="jt-cab-ilus jt-to-cab-tito" src={ilus === "telefono" ? "/juegos/trivia/tito-telefono.webp" : "/juegos/trivia/tito-claqueta.webp"} alt="" />}
    </div></header>);
}

export function Envoltura({ children, ancho = 720 }: { children: React.ReactNode; ancho?: number }) {
  return <div className="jt-wrap jt-to-wrap" style={{ maxWidth: ancho }}>{children}</div>;
}

/** Etiqueta NO interactiva con el estado real del torneo. */
export function EstadoChip({ e }: { e: EstadoTorneo }) {
  return <span className={`jt-pill jt-to-estado jt-to-e-${e}`}>{ESTADO_TXT[e]}</span>;
}

export function Cargando() {
  return <p className="jt-nota" role="status" style={{ marginTop: 16 }}>Cargando…</p>;
}

/** Diálogo modal nativo (`<dialog>`): foco atrapado, Escape cierra, el foco vuelve al botón. */
export function Dialogo({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    const previo = document.activeElement as HTMLElement | null;
    if (d && !d.open) { d.showModal(); d.querySelector<HTMLElement>("[data-autofocus]")?.focus(); }
    // Sin `close()` en la limpieza: en desarrollo React monta los efectos dos veces y el
    // evento `close` desmontaba el diálogo recién abierto. Al desmontarse de verdad, el
    // foco vuelve a quien lo abrió (o al botón de opciones, si ese elemento ya no existe).
    return () => {
      setTimeout(() => {
        if (d?.isConnected) return;
        const destino = previo?.isConnected ? previo : document.querySelector<HTMLElement>('[aria-label="Opciones del torneo"], .jt-to-salir');
        destino?.focus();
      });
    };
  }, []);
  return (<dialog ref={ref} className="jt-to-dlg" aria-labelledby={id} onClose={onCerrar} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
    <h2 className="jt-to-h2" id={id}>{titulo}</h2>
    {children}
  </dialog>);
}

export function Medalla({ enAvatar = false }: { enAvatar?: boolean }) {
  return <span className={`jt-to-medalla${enAvatar ? " jt-to-medalla-av" : ""}`} role="img" aria-label="Medalla del torneo"><span aria-hidden="true">🎬</span></span>;
}

export function FilaTabla({ f }: { f: FilaClasificacion }) {
  const clase = f.yo ? "jt-yo" : f.pos && f.pos <= 3 ? `jt-o${f.pos}` : "";
  return (<tr className={f.yo ? "jt-yo" : f.pos === null ? "jt-to-sinpuesto" : ""}>
    <td className="jt-pos">{f.pos ? <><PosC n={f.pos} clase={clase} />{f.empate && <abbr className="jt-empate-m" title="Empate exacto">=</abbr>}</> : <span className="jt-to-guion" aria-label="Sin puesto">–</span>}</td>
    <td><span className="jt-quien"><img src={avatarSrc(f.avatar, f.eliminada)} alt="" width={30} height={30} /><span>{nombreVisible(f)}{f.yo ? " (vos)" : ""}</span></span></td>
    <td className="jt-num">{f.pos ? f.aciertos : "–"}</td>
    <td className="jt-num">{f.pos ? tiempoMes(f.decimas) : "–"}</td>
    <td className="jt-num">{f.partidas}</td>
  </tr>);
}

/** Podio: corona del líder provisional mientras se juega o finaliza; al terminar, la
 *  MEDALLA plateada (nunca el trofeo dorado del Don Tito de Oro), sólo si hay campeón. */
export function PodioTorneo({ filas, terminado, conCampeon }: { filas: FilaClasificacion[]; terminado: boolean; conCampeon: boolean }) {
  const top = filas.filter((f) => f.pos !== null).slice(0, 3);
  const orden = [top[1], top[0], top[2]].filter(Boolean).map((f) => ({ f, lugar: top.indexOf(f) + 1 }));
  if (!orden.length) return null;
  return (<section className="jt-podio-card" aria-label="Podio">
    <span className="jt-kicker">{terminado ? "Podio final" : "Así va el torneo"}</span>
    <div className="jt-podio">{orden.map(({ f, lugar }) => (
      <div key={`${lugar}-${f.nombre}-${f.pos}`} className={`jt-escalon jt-p${lugar}`}>
        <div className="jt-to-av-medalla"><AvatarConTrofeo avatar={f.avatar} eliminada={f.eliminada} trofeo={false} lider={!terminado && f.pos === 1} />{terminado && conCampeon && f.pos === 1 && <Medalla enAvatar />}</div>
        <div className="jt-nom">{nombreVisible(f)}</div><div className="jt-pts">{f.aciertos} aciertos</div>
        {f.pos === 1 && <div className="jt-lider-txt">{terminado ? (conCampeon ? "Campeón" : "1.º") : "Líder provisional"}</div>}
        <div className="jt-bloque">{f.pos}</div></div>))}</div>
  </section>);
}

/** ÚNICO lugar con la explicación del torneo, cerrado por defecto. Texto del dueño (27/11),
 *  con la inscripción durante el torneo (05/12). */
export function ReglasTorneo({ t }: { t: Pick<ResumenTorneo, "inicio" | "fin"> }) {
  const [abierto, setAbierto] = useState(false);
  const panel = useId();
  return (<section className={`resenas jt-reglas jt-sec${abierto ? " abierto" : ""}`}>
    <button type="button" className="resenas-cab" aria-expanded={abierto} aria-controls={panel} onClick={() => setAbierto((a) => !a)}>
      <span className="resenas-t">Cómo funciona el torneo</span>
      <svg className="resenas-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    {abierto && (<div id={panel} className="jt-reglas-cuerpo" role="region" aria-label="Cómo funciona el torneo"><ul>
      <li>Podés sumarte hasta el final del último día ({fechaCorta(t.fin)}, hora argentina), mientras quien organiza tenga abiertas las inscripciones.</li>
      <li>Si te sumás con el torneo empezado, cuentan los desafíos desde el día en que entrás hasta el último día; los de días anteriores no. La trivia de ese día cuenta aunque ya la hayas jugado antes de sumarte. No se juega dos veces.</li>
      <li>Antes del inicio podés salir y volver mientras las inscripciones sigan abiertas. Después del inicio, salir es definitivo.</li>
      <li>Del {fechaCorta(t.inicio)} al {fechaCorta(t.fin)}, jugá la trivia diaria con tu cuenta. No tenés que jugar otra partida: tu resultado suma en este torneo y en el ranking general de la trivia.</li>
      <li>Gana quien acumule más respuestas correctas. Si hay empate, gana quien haya tardado menos en total, incluyendo las respuestas incorrectas y las preguntas sin responder.</li>
      <li>Si también empatan en tiempo, comparten el puesto. Si quedan primeros, comparten la medalla.</li>
      <li>Cuando se confirman los resultados finales, Yump anuncia automáticamente al campeón.</li>
      <li>Jugar sin iniciar sesión y las partidas del archivo no suman.</li>
    </ul></div>)}
  </section>);
}

/** Menú accesible «Opciones del torneo» (sólo quien organiza). */
export function OpcionesTorneo({ items }: { items: [string, () => void][] }) {
  const [abierto, setAbierto] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const idMenu = useId();
  useEffect(() => {
    if (!abierto) return;
    menu.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const fuera = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node) && !boton.current?.contains(e.target as Node)) setAbierto(false); };
    const mover = () => setAbierto(false);
    document.addEventListener("mousedown", fuera);
    window.addEventListener("scroll", mover, { passive: true });
    window.addEventListener("resize", mover);
    return () => { document.removeEventListener("mousedown", fuera); window.removeEventListener("scroll", mover); window.removeEventListener("resize", mover); };
  }, [abierto]);
  if (!items.length) return null;
  const cerrar = () => { setAbierto(false); boton.current?.focus(); };
  const activar = (i: number) => { setAbierto(false); items[i]?.[1](); };
  const botones = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  const teclas = (e: React.KeyboardEvent) => {
    const bs = botones();
    const i = bs.indexOf(document.activeElement as HTMLButtonElement);
    // Enter se resuelve acá y en keydown (preventDefault evita el click nativo): si no, el
    // mismo Enter activaba también el botón que recibe el foco en el diálogo recién abierto.
    if (e.key === "Enter" && i >= 0) { e.preventDefault(); activar(i); }
    else if (e.key === " ") e.preventDefault();
    else if (e.key === "Escape") { e.preventDefault(); cerrar(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); bs[(i + 1) % bs.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length]?.focus(); }
  };
  return (<div className="jt-to-opc">
    <button ref={boton} type="button" className="jt-to-opc-btn" aria-label="Opciones del torneo" aria-haspopup="menu" aria-expanded={abierto} aria-controls={idMenu} onClick={() => {
      // Posición fija calculada desde el botón: la cabecera recorta lo que sobresale (overflow).
      const r = boton.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 236)) });
      setAbierto((a) => !a);
    }}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="5" cy="12" r="2" fill="currentColor" /><circle cx="12" cy="12" r="2" fill="currentColor" /><circle cx="19" cy="12" r="2" fill="currentColor" /></svg>
    </button>
    {abierto && (<div ref={menu} id={idMenu} className="jt-to-menu" role="menu" aria-label="Opciones del torneo" style={pos ?? undefined} onKeyDown={teclas}
      onKeyUp={(e) => { if (e.key === " ") { const bs = botones(); const i = bs.indexOf(document.activeElement as HTMLButtonElement); if (i >= 0) { e.preventDefault(); activar(i); } } }}>
      {items.map(([txt, fn]) => <button key={txt} type="button" role="menuitem" onClick={() => { setAbierto(false); fn(); }}>{txt}</button>)}
    </div>)}
  </div>);
}

// ---------------------------------------------------------------- Invitar
const IconoWa = () => (<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z" /></svg>);

async function compartirConOtraApp(m: MensajeCompartir): Promise<"ok" | "cancelado" | "no-disponible" | "error"> {
  const datos = { title: m.titulo, text: m.texto, url: m.url };
  try {
    if (ES_NATIVO) { const { Share } = await import("@capacitor/share"); await Share.share(datos); return "ok"; }
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") { await navigator.share(datos); return "ok"; }
    return "no-disponible";
  } catch (e) {
    return esCancelacion(e) ? "cancelado" : "error";
  }
}
const hayHojaDeCompartir = () => ES_NATIVO || (typeof navigator !== "undefined" && typeof navigator.share === "function");

/** El mensaje de invitación APROBADO con el enlace existente del torneo. */
export const mensajeInvitar = (nombre: string, dias: number, token: string) => mensajeInvitacionTorneo(nombre, dias, urlInvitacion(token));

/** «Invitar a alguien» en la cabecera del torneo, junto a «Opciones del torneo»: abre
 *  WhatsApp con el mensaje aprobado y el enlace. Yump nunca marca el mensaje como enviado:
 *  la persona elige y confirma en WhatsApp. Si la apertura falla, avisa con `onBloqueado`. */
export function InvitarBoton({ m, onBloqueado }: { m: MensajeCompartir; onBloqueado: () => void }) {
  return (<button type="button" className="jt-btn jt-to-btn-wa jt-to-cab-invitar" onClick={() => { if (abrirWhatsapp(m, { esNativo: ES_NATIVO }) === "bloqueado") onBloqueado(); }}>
    <IconoWa />Invitar a alguien</button>);
}

/** Alternativas que aparecen SÓLO si no se pudo abrir WhatsApp. */
export function InvitarAlternativas({ m, avisar, reintentar }: { m: MensajeCompartir; avisar: (s: string) => void; reintentar: () => void }) {
  const [otras, setOtras] = useState(false);
  const [copiaFallo, setCopiaFallo] = useState(false);
  useEffect(() => { setOtras(hayHojaDeCompartir()); }, []);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(mensajeComoTexto(m)); avisar("Mensaje copiado"); } catch { setCopiaFallo(true); }
  };
  const otraApp = async () => {
    const r = await compartirConOtraApp(m);
    if (r === "no-disponible" || r === "error") avisar("No hay otra app disponible: copiá el mensaje");
  };
  return (<div className="jt-aviso jt-to-alt jt-sec" role="alert">
    <p><b>No se pudo abrir WhatsApp.</b> Compartilo de otra forma:</p>
    <div className="jt-fila-btn">
      {otras && <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => void otraApp()}>Otra app</button>}
      <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => void copiar()}>Copiar mensaje</button>
      <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={reintentar}>Reintentar</button>
    </div>
    {copiaFallo && <label className="jt-to-campo"><span>No se pudo copiar. Seleccioná el mensaje:</span><textarea readOnly rows={5} value={mensajeComoTexto(m)} onFocus={(e) => e.currentTarget.select()} /></label>}
  </div>);
}

/** Aviso breve que se va solo (acciones hechas). */
export function useAviso(): [string | null, (s: string) => void] {
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), 3600);
    return () => clearTimeout(id);
  }, [aviso]);
  return [aviso, setAviso];
}
export const Toast = ({ texto }: { texto: string | null }) => (texto ? <div className="jt-to-toast" role="status">{texto}</div> : null);
