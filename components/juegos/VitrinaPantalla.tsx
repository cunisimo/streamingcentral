"use client";
// «Yump Play» · VITRINA de campeones del Don Tito de Oro de TRIVIA YUMP (etapa 2).
// Sólo meses cerrados; un empate exacto muestra a todos los ganadores de ese mes.
// Ruta propia de la trivia (/jugar/trivia/vitrina, 25/11/2026); /jugar/vitrina
// queda como alias para no romper enlaces.
import { useEffect, useState } from "react";
import { mesTitulo, nombreVisible, tiempoMes, type MesVitrina } from "@/lib/trivia/ranking-nucleo";
import { mensajeDe } from "./trivia/Recorrido";
import NavYump from "./NavYump";
import { AvatarConTrofeo, Cabecera, SubnavTrivia, useClienteTrivia } from "./trivia/RankingPiezas";

export default function VitrinaPantalla() {
  const api = useClienteTrivia();
  const [v, setV] = useState<MesVitrina[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.vitrina().then(setV).catch((e) => setError(mensajeDe(e))); }, [api]);

  return (<div className="jt"><NavYump volver="/jugar/trivia" />
    <Cabecera kicker="Don Tito de Oro · Trivia Yump" titulo="Vitrina de campeones" bajada="Cada mes, quien terminó primero en Trivia Yump." />
    <SubnavTrivia actual="vitrina" />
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
      <p className="jt-nota" style={{ marginTop: 12 }}>Esta es la vitrina de Trivia Yump. Cada juego tiene su propia vitrina y su propio premio: los resultados de juegos distintos no se mezclan.</p>
    </div></div>);
}
