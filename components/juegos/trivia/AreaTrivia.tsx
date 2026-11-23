"use client";
// «Yump Play» · lo que la portada del área muestra de la etapa 2: el ranking del mes
// (top 3 y tu puesto), el Don Tito de Oro y la PRESENTACIÓN del premio a quien lo
// ganó (una sola vez; después queda en la vitrina y en sus insignias). Se pide al
// abrir la portada, nunca en segundo plano.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { compartir } from "@/lib/compartir-accion";
import { mensajePremio, mesLargo, nombreVisible, premiosSinPresentar, tiempoMes, type MesVitrina, type PremioPropio, type Ranking } from "@/lib/trivia/ranking-nucleo";
import { PosC, TROFEO, TROFEO_CHICO, avatarSrc, useClienteTrivia } from "./RankingPiezas";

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
      <span className="jt-kicker" style={{ marginTop: 8 }}>Don Tito de Oro · {mesLargo(p.mes)}</span>
      <h2 id="tit-ganaste">¡Ganaste el Don Tito de Oro!</h2>
      <p>{p.aciertos} aciertos en {tiempoMes(p.decimas)}{p.compartido ? " · empate exacto: el premio se comparte" : ""}. Ya está en la vitrina y en tus insignias.</p>
      <div className="jt-fila-btn" style={{ justifyContent: "center" }}>
        <button className="jt-btn jt-btn-oro" onClick={() => { visto(); void compartir(mensajePremio(p)).catch(() => {}); }}>Compartir</button>
        <Link className="jt-btn jt-btn-vidrio" href="/jugar/trivia/premio" onClick={visto}>Ver mi premio</Link>
        <button className="jt-btn jt-btn-vidrio" onClick={() => { visto(); setP(null); }}>Cerrar</button>
      </div>
    </div></section>);
}

export default function AreaTrivia() {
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
  return (<div className="jt-dos-col jt-sec" style={{ gridTemplateColumns: undefined }}>
    {r && (<section className="jt-card"><div className="jt-sec-h"><h2>Ranking de {mesLargo(r.mes).split(" ")[0]}</h2><Link href="/jugar/trivia/ranking">Completo</Link></div>
      {r.filas.length === 0 ? <p className="jt-nota">Todavía nadie terminó una partida este mes.</p>
        : <ol className="jt-mini-rank">{r.filas.map((f, i) => (<li key={i}><PosC n={f.pos} clase={f.pos <= 3 ? `jt-o${f.pos}` : ""} /><img src={avatarSrc(f.avatar, f.eliminada)} alt="" width={30} height={30} /><span className="jt-nom">{nombreVisible(f)}</span><b>{f.aciertos}</b></li>))}</ol>}
      {r.con_sesion ? (r.yo ? <p className="jt-nota" style={{ margin: "12px 0 0" }}>Vos: puesto <b style={{ color: "var(--text)" }}>#{r.yo.pos}</b> · {r.yo.aciertos} aciertos</p>
        : <p className="jt-nota" style={{ margin: "12px 0 0" }}>Todavía no tenés partidas este mes.</p>)
        : <p className="jt-nota" style={{ margin: "12px 0 0" }}>Jugando como invitado no aparecés en el ranking.</p>}
    </section>)}
    <div>
      <Link className="jt-premio-mini" href="/jugar/trivia/premio"><img src={TROFEO_CHICO} alt="" />
        {ganador ? <span><span className="jt-kicker">{ganador.ganadores.length > 1 ? "Campeones" : "Campeón"} de {mesLargo(ganador.mes).split(" ")[0]}</span><b>{ganador.ganadores.map((g) => nombreVisible(g)).join(" y ")}</b><small>El premio mensual de la trivia diaria</small></span>
          : <span><span className="jt-kicker">En juego este mes</span><b>Don Tito de Oro</b><small>Para quien termine primero {r ? mesLargo(r.mes) : "el mes"}</small></span>}
      </Link>
      <p className="jt-nota" style={{ margin: "10px 2px 0" }}><Link href="/jugar/vitrina">Ver la vitrina de campeones</Link></p>
    </div>
  </div>);
}
