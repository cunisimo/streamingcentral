"use client";
// «Yump Play» · la COMPETENCIA de Trivia Yump en su propia portada (/jugar/trivia):
// el ranking CORTO del mes, la racha, el resumen de Mis torneos, los enlaces al Don Tito de
// Oro, la vitrina y el archivo (05/12/2026), y la PRESENTACIÓN del premio a quien lo ganó (una sola vez:
// se marca vista al compartir, ver el premio o cerrar; después queda en la vitrina y
// en Mi vitrina). Se pide al abrir la portada de la trivia, nunca en segundo
// plano. La portada general de Yump Play no lo muestra ni lo consulta (25/11/2026).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { compartir } from "@/lib/compartir-accion";
import { mensajePremio, mesLargo, premiosSinPresentar, tiempoMes, type PremioPropio, type Ranking } from "@/lib/trivia/ranking-nucleo";
import type { MisTorneos } from "@/lib/torneos/tipos";
import { EstadoChip, rutaTorneo } from "@/components/juegos/torneos/TorneoPiezas";
import { Podio, TROFEO, useClienteTrivia } from "./RankingPiezas";
import { leerIntentos, type Store } from "@/lib/trivia/intentos-nucleo";
import { rachaInvitado, textoRacha } from "@/lib/trivia/racha-nucleo";

const almacen = (): Store | null => { try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; } };

/** Racha: con cuenta, la de la base; sin sesión, la local del dispositivo. */
export function Racha() {
  const api = useClienteTrivia();
  const { user, ready } = useAuth();
  const [r, setR] = useState<{ dias: number; local: boolean } | null>(null);
  useEffect(() => {
    if (!ready) return;
    let vivo = true;
    if (user) api.racha().then((x) => { if (vivo) setR({ dias: x.dias, local: false }); }).catch(() => { if (vivo) setR(null); });
    else Promise.all([api.hoy(), api.archivoLista()]).then(([h, lista]) => {
      const dias = lista.map((t) => ({ fecha: t.fecha, cerrado: true }));
      if (h.hay_desafio) dias.push({ fecha: h.fecha, cerrado: false });
      if (vivo) setR({ dias: rachaInvitado(leerIntentos(almacen()), dias), local: true });
    }).catch(() => { if (vivo) setR(null); });
    return () => { vivo = false; };
  }, [api, ready, user]);
  if (!r || r.dias < 1) return null;
  return (<div className="jt-racha"><span aria-hidden="true">🔥</span><span><b>{textoRacha(r.dias)}{r.local ? " en este dispositivo" : ""}</b>
    <small>{r.local ? "Reconocimiento personal: no suma puntos y no se transfiere a una cuenta." : "Reconocimiento personal: no suma puntos."}</small></span></div>);
}

export function PresentacionPremio() {
  const api = useClienteTrivia();
  const { user, ready } = useAuth();
  const [p, setP] = useState<PremioPropio | null>(null);
  useEffect(() => {
    if (!ready || !user) { setP(null); return; }
    api.misPremios().then((x) => setP(premiosSinPresentar(x)[0] ?? null)).catch(() => setP(null));
  }, [api, ready, user]);
  if (!p) return null;
  const visto = () => { void api.premioVisto(p.mes).catch(() => {}); };
  return (<section className="jt-escenario-premio jt-chico" style={{ marginTop: 14 }} aria-labelledby="tit-ganaste" role="status">
    <img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" alt="" />
    <div className="jt-in">
      <img className="jt-trofeo" src={TROFEO} alt="" />
      <span className="jt-kicker" style={{ marginTop: 8 }}>Trivia Yump · Don Tito de Oro · {mesLargo(p.mes)}</span>
      <h2 id="tit-ganaste">¡Ganaste el Don Tito de Oro!</h2>
      <p>{p.aciertos} aciertos en {tiempoMes(p.decimas)}{p.compartido ? " · empate exacto: el premio se comparte" : ""}. Ya está en la vitrina de campeones y en tu vitrina personal.</p>
      <div className="jt-fila-btn" style={{ justifyContent: "center" }}>
        <button className="jt-btn jt-btn-oro" onClick={() => { visto(); void compartir(mensajePremio(p)).catch(() => {}); }}>Compartir</button>
        <Link className="jt-btn jt-btn-vidrio" href="/jugar/trivia/premio" onClick={visto}>Ver mi premio</Link>
        <button className="jt-btn jt-btn-vidrio" onClick={() => { visto(); setP(null); }}>Cerrar</button>
      </div>
    </div></section>);
}

/** Ranking CORTO del mes en la portada de Trivia Yump (05/12/2026): el podio, tu puesto y
 *  «Ver ranking completo». Se pide al abrir la portada, nunca en segundo plano. */
export default function CompetenciaTrivia() {
  const api = useClienteTrivia();
  const { ready } = useAuth();
  const [r, setR] = useState<Ranking | null>(null);
  useEffect(() => {
    if (!ready) return;
    api.ranking(null, 3).then(setR).catch(() => setR(null));
  }, [api, ready]);
  if (!r) return null;
  return (<section className="jt-comp" aria-labelledby="h-comp-trivia">
    <div className="jt-sec-h"><h2 id="h-comp-trivia">Ranking de {mesLargo(r.mes).split(" ")[0]}</h2></div>
    {r.filas.length === 0 ? <p className="jt-nota">Todavía nadie terminó una partida este mes.</p> : <Podio r={r} />}
    {r.con_sesion ? (r.yo ? <p className="jt-nota" style={{ margin: "12px 2px 0" }}>Vas <b style={{ color: "var(--text)" }}>#{r.yo.pos}</b> del mes · {r.yo.aciertos} aciertos</p>
      : <p className="jt-nota" style={{ margin: "12px 2px 0" }}>Todavía no tenés partidas este mes.</p>)
      : <p className="jt-nota" style={{ margin: "12px 2px 0" }}>Jugando como invitado no aparecés en el ranking.</p>}
    <div className="jt-fila-btn"><Link className="jt-btn jt-btn-sec jt-btn-ch" href="/jugar/trivia/ranking">Ver ranking completo</Link></div>
  </section>);
}

/** Resumen de «Mis torneos» en la portada: los que siguen abiertos (hasta tres), con acceso a
 *  cada uno y a la lista completa. Una lectura al abrir (`torneo_mis`), sólo con sesión. */
export function ResumenTorneos() {
  const api = useClienteTrivia();
  const { user, ready } = useAuth();
  const [m, setM] = useState<MisTorneos | null>(null);
  useEffect(() => {
    if (!ready || !user) { setM(null); return; }
    api.torneosMios().then(setM).catch(() => setM(null));
  }, [api, ready, user]);
  if (!ready) return null;
  const abiertos = m?.torneos.filter((x) => x.estado !== "terminado") ?? [];
  return (<section aria-labelledby="h-res-torneos">
    <div className="jt-sec-h"><h2 id="h-res-torneos">Mis torneos</h2></div>
    {!user ? <p className="jt-nota">Con una cuenta podés armar un torneo con tu gente usando la trivia de cada día.</p>
      : !m ? null
      : abiertos.length === 0 ? <p className="jt-nota">No estás en ningún torneo abierto.</p>
      : <div className="jt-to-res-lista">{abiertos.slice(0, 3).map((x) => (
        <Link key={x.id} className="jt-to-res-fila" href={rutaTorneo(x.id)}>
          <span className="jt-to-res-n">{x.nombre}</span>
          {x.mi?.pos && x.estado !== "pendiente" ? <small>Vas {x.mi.pos}.º</small> : <EstadoChip e={x.estado} />}
        </Link>))}</div>}
    <div className="jt-fila-btn"><Link className="jt-btn jt-btn-sec jt-btn-ch" href="/jugar/torneos">{user && abiertos.length > 3 ? `Ver mis ${m!.torneos.length} torneos` : "Ver Mis torneos"}</Link></div>
  </section>);
}

/** Destinos secundarios de Trivia Yump: el premio del mes, la vitrina y el archivo. */
export function MasDeTrivia() {
  return (<nav className="jt-mas-trivia" aria-label="Más de Trivia Yump">
    <Link href="/jugar/trivia/premio">Don Tito de Oro</Link>
    <Link href="/jugar/trivia/vitrina">Vitrina de campeones</Link>
    <Link href="/jugar/trivia/archivo">Archivo de desafíos</Link>
  </nav>);
}
