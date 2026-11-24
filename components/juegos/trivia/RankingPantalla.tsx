"use client";
// «Yump Play» · RANKING MENSUAL de la trivia (etapa 2, migración 027). Se pide al
// abrir la pantalla y al cambiar de mes: nada en segundo plano.
// Un mes abierto o en revisión NO muestra trofeo ni ganador: el premio se otorga
// recién cuando el mes es definitivo (no puede cambiar por partidas pendientes ni
// por anulaciones permitidas).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { mesLargo, mesSiguiente, mesTitulo, nombreVisible, podio, tiempoMes, yoEnFilas, type FilaRanking, type Ranking } from "@/lib/trivia/ranking-nucleo";
import { mensajeDe } from "./Recorrido";
import { AvatarConTrofeo, Cabecera, PosC, SubnavTrivia, avatarSrc, useClienteTrivia } from "./RankingPiezas";

function FilaTabla({ f, cerrado }: { f: FilaRanking; cerrado: boolean }) {
  const clase = f.yo ? "jt-yo" : f.pos <= 3 ? `jt-o${f.pos}` : "";
  return (<tr className={f.yo ? "jt-yo" : ""}>
    <td className="jt-pos"><PosC n={f.pos} clase={clase} />{f.empate && <abbr className="jt-empate-m" title="Empate exacto">=</abbr>}</td>
    <td><span className="jt-quien"><img src={avatarSrc(f.avatar, f.eliminada)} alt="" width={30} height={30} /><span>{nombreVisible(f)}{f.yo ? " (vos)" : ""}</span>
      {cerrado && f.pos === 1 && <span className="sr"> · Don Tito de Oro</span>}</span></td>
    <td className="jt-num">{f.aciertos}</td>
    <td className="jt-num">{tiempoMes(f.decimas)}</td>
    <td className="jt-num">{f.partidas}</td>
  </tr>);
}

export default function RankingPantalla() {
  const api = useClienteTrivia();
  const { ready } = useAuth();
  const [mes, setMes] = useState<string | null>(null);
  const [r, setR] = useState<Ranking | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let vivo = true;
    setError(null);
    api.ranking(mes, 10).then((x) => { if (vivo) setR(x); }).catch((e) => { if (vivo) setError(mensajeDe(e)); });
    return () => { vivo = false; };
  }, [api, mes, ready]);

  const cerrado = r?.estado === "cerrado";
  const bajada = r ? `${mesTitulo(r.mes)} · ${r.participantes.toLocaleString("es-AR")} ${r.participantes === 1 ? "participante" : "participantes"}` : "";
  return (<div className="jt">
    <Cabecera migas={{ href: "/jugar/trivia", texto: "Trivia diaria" }} kicker="Trivia diaria" titulo="Ranking del mes" bajada={bajada} />
    <SubnavTrivia actual="ranking" />
    <div className="jt-wrap" style={{ maxWidth: 1100, paddingBottom: 24 }}>
      {error && <div className="jt-aviso jt-sec" role="alert">{error}</div>}
      {!r && !error && <p className="jt-nota jt-sec" role="status">Cargando…</p>}
      {r && (<>
        <div className="jt-sec jt-mes-fila">
          <label className="jt-mes-sel">Mes
            <select value={r.mes} onChange={(e) => { setR(null); setMes(e.target.value); }} aria-label="Elegir mes">
              {r.meses.map((m) => <option key={m} value={m}>{mesTitulo(m)}{m === r.mes ? (r.estado === "en_curso" ? " (en curso)" : r.estado === "en_revision" ? " (en revisión)" : " (cerrado)") : ""}</option>)}
            </select></label>
          <span className="jt-pill">{r.estado === "en_curso" ? `Se reinicia el 1/${Number(mesSiguiente(r.mes).slice(5))} a las 00:00`
            : r.estado === "en_revision" ? `En revisión hasta el 2/${Number(mesSiguiente(r.mes).slice(5))} a las 00:00` : "Cerrado: resultado definitivo"}</span>
        </div>
        {r.estado === "en_revision" && <div className="jt-aviso jt-sec">En revisión: hasta el cierre del 2/{Number(mesSiguiente(r.mes).slice(5))} a las 00:00 una pregunta todavía puede anularse y mover este ranking. El Don Tito de Oro se entrega cuando el mes queda cerrado.</div>}
        {r.filas.length === 0 ? <p className="jt-nota jt-sec">Todavía nadie terminó una partida competitiva en {mesLargo(r.mes)}.</p> : (
          <div className="jt-rank-top jt-sec">
            <section className="jt-podio-card" aria-label="Podio">
              <span className="jt-kicker">{cerrado ? `Podio de ${mesLargo(r.mes)}` : `Así va ${mesLargo(r.mes)}`}</span>
              <div className="jt-podio">{podio(r.filas).map(({ fila, lugar }) => (
                <div key={`${lugar}-${fila.pos}`} className={`jt-escalon jt-p${lugar}`}>
                  <AvatarConTrofeo avatar={fila.avatar} eliminada={fila.eliminada} trofeo={cerrado && fila.pos === 1} />
                  <div className="jt-nom">{nombreVisible(fila)}</div><div className="jt-pts">{fila.aciertos} aciertos</div>
                  <div className="jt-bloque">{fila.pos}</div></div>))}</div>
            </section>
            <section className="jt-card jt-tabla-card"><table className="jt-tabla"><caption className="sr">Primeros puestos del ranking mensual de la trivia</caption>
              <thead><tr><th>#</th><th>Jugador</th><th className="jt-num">Aciertos</th><th className="jt-num">Tiempo</th><th className="jt-num" title="Partidas jugadas">Part.</th></tr></thead>
              <tbody>{r.filas.map((f, i) => <FilaTabla key={i} f={f} cerrado={cerrado} />)}
                {r.yo && !yoEnFilas(r) && (<><tr className="jt-corte" aria-hidden="true"><td colSpan={5}>···</td></tr><FilaTabla f={{ ...r.yo, yo: true }} cerrado={cerrado} /></>)}</tbody></table></section>
          </div>)}
        <p className="jt-nota" style={{ margin: "12px 2px 0" }}>Orden: más aciertos del mes; a igualdad, menos tiempo total acumulado (incluye incorrectas y agotadas). «=» marca un empate exacto: comparten puesto y premio. Las partidas son contexto y no puntúan. Sólo cuenta el primer intento competitivo de cada desafío; invitados y archivo no suman, y la racha no da puntos. El tiempo del mes suma los tiempos exactos de cada respuesta y se redondea una sola vez, al final: por eso puede diferir en algunas décimas de sumar los tiempos diarios ya redondeados.</p>
        {r.con_sesion ? (r.yo
          ? <div className="jt-mi-pos" role="status"><img src={avatarSrc(r.yo.avatar)} alt="" /><span className="jt-t">Tu puesto<small>{r.yo.aciertos} aciertos · {tiempoMes(r.yo.decimas)}</small></span><b>#{r.yo.pos}</b></div>
          : <p className="jt-aviso jt-sec">Todavía no tenés partidas competitivas terminadas en {mesLargo(r.mes)}.</p>)
          : <div className="jt-aviso jt-sec">Iniciá sesión antes de jugar para aparecer en el ranking. Las partidas de invitado no cuentan. <Link href="/cuenta">Iniciar sesión</Link></div>}
      </>)}
    </div></div>);
}
