"use client";
// «Yump Play» · VITRINA de campeones del Don Tito de Oro (etapa 2). Sólo meses
// cerrados; un empate exacto muestra a todos los ganadores de ese mes.
import { useEffect, useState } from "react";
import { mesTitulo, nombreVisible, tiempoMes, type MesVitrina } from "@/lib/trivia/ranking-nucleo";
import { mensajeDe } from "./trivia/Recorrido";
import { AvatarConTrofeo, Cabecera, SubnavArea, useClienteTrivia } from "./trivia/RankingPiezas";

export default function VitrinaPantalla() {
  const api = useClienteTrivia();
  const [v, setV] = useState<MesVitrina[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.vitrina().then(setV).catch((e) => setError(mensajeDe(e))); }, [api]);

  return (<div className="jt">
    <Cabecera migas={{ href: "/jugar", texto: "Yump Play" }} kicker="Don Tito de Oro · Trivia diaria" titulo="Vitrina de campeones" bajada="Cada mes, quien terminó primero." />
    <SubnavArea actual="vitrina" />
    <div className="jt-wrap jt-sec" style={{ maxWidth: 1100, paddingBottom: 24 }}>
      {error && <div className="jt-aviso" role="alert">{error}</div>}
      {!v && !error && <p className="jt-nota" role="status">Cargando…</p>}
      {v?.length === 0 && <p className="jt-nota">Todavía no hay campeones: el primer Don Tito de Oro se entrega cuando cierre el primer mes con partidas.</p>}
      {v && v.length > 0 && <div className="jt-vitrina">{v.flatMap((m, i) => m.ganadores.map((g, j) => (
        <div key={`${m.mes}-${j}`} className={`jt-vit ${i === 0 ? "jt-actual" : ""}`}>
          <div className="jt-mes">{mesTitulo(m.mes)}</div>
          <AvatarConTrofeo avatar={g.avatar} eliminada={g.eliminada} trofeo />
          <div className="jt-nom">{nombreVisible(g)}</div>
          <small>{g.aciertos} aciertos · {tiempoMes(g.decimas)}</small>
          {m.ganadores.length > 1 && <small>Empate exacto: premio compartido</small>}
        </div>)))}</div>}
      <p className="jt-nota" style={{ marginTop: 12 }}>Cada juego tendrá su propia vitrina y su propio premio. Los resultados de juegos distintos no se mezclan.</p>
    </div></div>);
}
