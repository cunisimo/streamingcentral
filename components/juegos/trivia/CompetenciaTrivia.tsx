"use client";
// «Yump Play» · la COMPETENCIA de Trivia Yump en su propia portada (/jugar/trivia):
// el ranking del mes con el podio y tu puesto, la racha, los campeones, el Don Tito
// de Oro y la vitrina, y la PRESENTACIÓN del premio a quien lo ganó (una sola vez:
// se marca vista al compartir, ver el premio o cerrar; después queda en la vitrina y
// en Mi vitrina). Se pide al abrir la portada de la trivia, nunca en segundo
// plano. La portada general de Yump Play no lo muestra ni lo consulta (25/11/2026).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { compartir } from "@/lib/compartir-accion";
import { mensajePremio, mesLargo, nombreVisible, premiosSinPresentar, tiempoMes, type MesVitrina, type PremioPropio, type Ranking } from "@/lib/trivia/ranking-nucleo";
import { Podio, TROFEO, TROFEO_CHICO, useClienteTrivia } from "./RankingPiezas";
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

export default function CompetenciaTrivia() {
  const api = useClienteTrivia();
  const { ready } = useAuth();
  const [r, setR] = useState<Ranking | null>(null);
  const [v, setV] = useState<MesVitrina[] | null>(null);
  useEffect(() => {
    if (!ready) return;
    api.ranking(null, 3).then(setR).catch(() => setR(null));
    api.vitrina().then(setV).catch(() => setV(null));
  }, [api, ready]);
  const ganador = v?.[0];
  return (<section className="jt-comp" aria-labelledby="h-comp-trivia">
    {r && (<div>
      <div className="jt-sec-h"><h2 id="h-comp-trivia">Ranking de {mesLargo(r.mes).split(" ")[0]}</h2><Link href="/jugar/trivia/ranking">Ver completo</Link></div>
      {r.filas.length === 0 ? <p className="jt-nota">Todavía nadie terminó una partida este mes.</p> : <Podio r={r} />}
      {r.con_sesion ? (r.yo ? <p className="jt-nota" style={{ margin: "12px 2px 0" }}>Vos: puesto <b style={{ color: "var(--text)" }}>#{r.yo.pos}</b> · {r.yo.aciertos} aciertos · <Link href="/jugar/trivia/ranking">Ver tu fila</Link></p>
        : <p className="jt-nota" style={{ margin: "12px 2px 0" }}>Todavía no tenés partidas este mes.</p>)
        : <p className="jt-nota" style={{ margin: "12px 2px 0" }}>Jugando como invitado no aparecés en el ranking.</p>}
    </div>)}
    {!r && <h2 id="h-comp-trivia" className="sr">La competencia de Trivia Yump</h2>}
    <div style={{ marginTop: 14 }}>
      <Racha />
      <Link className="jt-premio-mini" href="/jugar/trivia/premio" style={{ marginTop: 12 }}><img src={TROFEO_CHICO} alt="" />
        {ganador ? <span><span className="jt-kicker">{ganador.ganadores.length > 1 ? "Campeones" : "Campeón"} de {mesLargo(ganador.mes).split(" ")[0]}</span><b>{ganador.ganadores.map((g) => nombreVisible(g)).join(" y ")}</b><small>El premio mensual de Trivia Yump</small></span>
          : <span><span className="jt-kicker">En juego este mes</span><b>Don Tito de Oro</b><small>Para quien termine primero {r ? mesLargo(r.mes) : "el mes"}</small></span>}
      </Link>
      <p className="jt-nota" style={{ margin: "10px 2px 0" }}><Link href="/jugar/trivia/vitrina">Ver la vitrina de campeones</Link></p>
    </div>
  </section>);
}
