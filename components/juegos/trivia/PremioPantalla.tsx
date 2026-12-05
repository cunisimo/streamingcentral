"use client";
// «Yump Play» · DON TITO DE ORO (etapa 2): el premio, el último campeón (de un mes
// CERRADO: nunca de uno que todavía puede cambiar), los propios (en Mi vitrina) y la
// opción de compartir el premio propio (D-04 pendiente: hoy texto y enlace).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { compartir } from "@/lib/compartir-accion";
import { mensajePremio, mesLargo, nombreVisible, tiempoMes, type MesVitrina, type PremioPropio } from "@/lib/trivia/ranking-nucleo";
import { mensajeDe } from "./Recorrido";
import NavYump, { Acordeon } from "@/components/juegos/NavYump";
import { SubnavTrivia, TROFEO, useClienteTrivia } from "./RankingPiezas";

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
  return (<div className="jt"><NavYump volver="/jugar/trivia" />
    <SubnavTrivia actual="premio" />
    <div className="jt-wrap" style={{ maxWidth: 1100, paddingBottom: 24 }}>
      {error && <div className="jt-aviso jt-sec" role="alert">{error}</div>}
      <div className="jt-dos-col jt-premio-cols jt-sec">
        <section className="jt-escenario-premio" aria-labelledby="tit-premio">
          <img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" srcSet="/juegos/trivia/fondo-760.webp 760w, /juegos/trivia/fondo-1400.webp 1400w" sizes="(min-width: 900px) 560px, 100vw" alt="" />
          <div className="jt-in">
            <span className="jt-kicker">El premio de Trivia Yump</span>
            <h1 id="tit-premio" tabIndex={-1} className="jt-premio-titulo">Don Tito de Oro</h1>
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
        <section className="jt-premio-acciones">
          {mios.length > 0 && (<div className="jt-card">
            <h2 className="jt-premio-h">En tu vitrina</h2>
            <p className="jt-nota" style={{ margin: "0 0 12px" }}>{mios.length === 1 ? "Tenés 1 Don Tito de Oro." : `Tenés ${mios.length} Don Tito de Oro.`}</p>
            <Link className="jt-btn jt-btn-sec jt-btn-ch" href="/cuenta/vitrina/?juego=trivia">Ver en Mi vitrina</Link></div>)}
          <Link className="jt-btn jt-btn-yump jt-btn-full" href="/jugar/trivia/vitrina">Ver la vitrina de campeones</Link>
        </section>
      </div>
      {/* Las explicaciones, juntas y cerradas por defecto (05/12/2026, segunda revisión). */}
      <div className="jt-sec"><Acordeon titulo="Sobre el Don Tito de Oro">
        <h3 className="jt-reglas-sub">Qué recibe quien gana</h3>
        <ul className="jt-recibe">
          <li><span className="jt-ic" aria-hidden="true">🏆</span><span><b>Trofeo digital</b>Con la ilustración del Don Tito de Oro.</span></li>
          <li><span className="jt-ic" aria-hidden="true">🗂️</span><span><b>En su vitrina personal</b>Cada Don Tito de Oro se guarda en Mi vitrina, con el mes y el año.</span></li>
          <li><span className="jt-ic" aria-hidden="true">⭐</span><span><b>Lugar en la vitrina de campeones</b>Junto a los campeones anteriores.</span></li>
          <li><span className="jt-ic" aria-hidden="true">📣</span><span><b>Para compartir</b>Un mensaje con el resultado y el enlace a la vitrina de campeones.</span></li>
        </ul>
        <h3 className="jt-reglas-sub">Cuándo se entrega</h3>
        <p>Cuando el mes queda cerrado y ya no puede cambiar. Con empate exacto en el primer puesto, el premio se comparte.</p>
        <h3 className="jt-reglas-sub">Qué no incluye</h3>
        <p>Sin premios materiales, monedas, compras ni ventajas para próximas partidas.</p>
      </Acordeon></div>
    </div></div>);
}
