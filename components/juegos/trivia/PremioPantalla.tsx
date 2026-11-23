"use client";
// «Yump Play» · DON TITO DE ORO (etapa 2): el premio, el último campeón (de un mes
// CERRADO: nunca de uno que todavía puede cambiar), las insignias propias y la
// opción de compartir el premio propio (D-04 pendiente: hoy texto y enlace).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { compartir } from "@/lib/compartir-accion";
import { mensajePremio, mesLargo, nombreVisible, tiempoMes, type MesVitrina, type PremioPropio } from "@/lib/trivia/ranking-nucleo";
import { mensajeDe } from "./Recorrido";
import { Insignia, SubnavTrivia, TROFEO, avatarSrc, useClienteTrivia } from "./RankingPiezas";

export default function PremioPantalla() {
  const api = useClienteTrivia();
  const { user, ready } = useAuth();
  const [vitrina, setVitrina] = useState<MesVitrina[] | null>(null);
  const [mios, setMios] = useState<PremioPropio[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    api.vitrina().then(setVitrina).catch((e) => setError(mensajeDe(e)));
    if (user) api.misPremios().then(setMios).catch(() => setMios([]));
  }, [api, ready, user]);

  const ultimo = vitrina?.[0];
  const propio = mios[0];
  return (<div className="jt">
    <div className="jt-wrap" style={{ maxWidth: 1100, paddingTop: 14 }}><nav className="jt-migas" aria-label="Volver"><Link href="/jugar/trivia" className="jt-btn jt-btn-sec" style={{ minHeight: 34, padding: "0 12px" }}>‹ Trivia diaria</Link></nav></div>
    <SubnavTrivia actual="premio" />
    <div className="jt-wrap" style={{ maxWidth: 1100, paddingBottom: 24 }}>
      {error && <div className="jt-aviso jt-sec" role="alert">{error}</div>}
      <div className="jt-dos-col jt-premio-cols jt-sec">
        <section className="jt-escenario-premio" aria-labelledby="tit-premio">
          <img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" srcSet="/juegos/trivia/fondo-760.webp 760w, /juegos/trivia/fondo-1400.webp 1400w" sizes="(min-width: 900px) 560px, 100vw" alt="" />
          <div className="jt-in">
            <span className="jt-kicker">El premio de la trivia diaria</span>
            <h1 id="tit-premio" tabIndex={-1} className="sr">Don Tito de Oro</h1>
            <img className="jt-trofeo" src={TROFEO} alt="Trofeo Don Tito de Oro: Don Tito dorado sosteniendo un rollo de película y una estrella, sobre una base que dice Don Tito de Oro." />
            {ultimo ? (<>
              <span className="jt-kicker" style={{ marginTop: 8 }}>{ultimo.ganadores.length > 1 ? "Campeones" : "Campeón"} de {mesLargo(ultimo.mes)}</span>
              <h2>{ultimo.ganadores.map((g) => nombreVisible(g)).join(" y ")}</h2>
              <p>{ultimo.ganadores[0].aciertos} aciertos en {tiempoMes(ultimo.ganadores[0].decimas)}{ultimo.ganadores.length > 1 ? " · empate exacto" : ""}</p>
            </>) : vitrina && <p style={{ marginTop: 8 }}>Todavía no se entregó ninguno. El primero va para quien termine primero el mes.</p>}
            {propio && <div className="jt-fila-btn" style={{ justifyContent: "center" }}>
              <button className="jt-btn jt-btn-oro" onClick={() => void compartir(mensajePremio(propio)).catch(() => {})}>Compartir mi Don Tito de Oro de {mesLargo(propio.mes)}</button></div>}
          </div>
        </section>
        <section>
          <div className="jt-card"><h2 style={{ fontFamily: "var(--display)", fontSize: 19, margin: "0 0 12px" }}>Qué recibe quien gana</h2>
            <ul className="jt-recibe">
              <li><span className="jt-ic" aria-hidden="true">🏆</span><span><b>Trofeo digital</b>Con la ilustración del Don Tito de Oro.</span></li>
              <li><span className="jt-ic" aria-hidden="true">🎖️</span><span><b>Insignia permanente</b>En su perfil, con el mes y el año.</span></li>
              <li><span className="jt-ic" aria-hidden="true">⭐</span><span><b>Lugar en la vitrina</b>Junto a los campeones anteriores.</span></li>
              <li><span className="jt-ic" aria-hidden="true">📣</span><span><b>Para compartir</b>Un mensaje con el resultado y el enlace a la vitrina.</span></li>
            </ul>
            <p className="jt-nota" style={{ marginTop: 14 }}>Sin premios materiales, monedas, compras ni ventajas para próximas partidas. Empate exacto en el primer puesto: el premio se comparte. Se entrega cuando el mes queda cerrado y ya no puede cambiar.</p></div>
          <div className="jt-card" style={{ marginTop: 14 }}>
            {mios.length > 0 ? (<><h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Tus insignias</h3>
              <div className="jt-insignias">{mios.map((p) => <Insignia key={p.mes} mes={p.mes} />)}</div></>)
              : ultimo ? (<><h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Así se ve en el perfil</h3>
                <div className="jt-perfil-falso"><img src={avatarSrc(ultimo.ganadores[0].avatar, ultimo.ganadores[0].eliminada)} alt="" /><div><b>{nombreVisible(ultimo.ganadores[0])}</b>
                  <div className="jt-insignias" style={{ marginTop: 6 }}><Insignia mes={ultimo.mes} /></div></div></div></>)
              : <p className="jt-nota">La insignia lleva el mes y el año en que se ganó, y queda para siempre.</p>}
          </div>
          <Link className="jt-btn jt-btn-sec jt-btn-full" style={{ marginTop: 14 }} href="/jugar/vitrina">Ver la vitrina completa</Link>
        </section>
      </div>
    </div></div>);
}
