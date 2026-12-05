"use client";
// «Yump Play» · RANKING MENSUAL de la trivia (etapa 2, migración 027). Se pide al
// abrir la pantalla y al cambiar de mes: nada en segundo plano.
// Un mes abierto o en revisión NO muestra trofeo ni ganador: el premio se otorga
// recién cuando el mes es definitivo (no puede cambiar por partidas pendientes ni
// por anulaciones permitidas).
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { mesLargo, mesSiguiente, mesTitulo, movimiento, nombreVisible, textoMovimiento, tiempoMes, yoEnFilas, type FilaRanking, type Ranking } from "@/lib/trivia/ranking-nucleo";
import { mensajeDe } from "./Recorrido";
import NavYump from "@/components/juegos/NavYump";
import { Cabecera, Podio, PosC, SubnavTrivia, avatarSrc, useClienteTrivia } from "./RankingPiezas";

/** Reglas del ranking: acordeón cerrado por defecto, con el estilo de los acordeones de Yump. */
function ReglasRanking() {
  const [abierto, setAbierto] = useState(false);
  const panel = useId();
  return (<section className={`resenas jt-reglas${abierto ? " abierto" : ""}`}>
    <button type="button" className="resenas-cab" aria-expanded={abierto} aria-controls={panel} onClick={() => setAbierto((a) => !a)}>
      <span className="resenas-t">Cómo funciona el ranking</span>
      <svg className="resenas-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    {abierto && (<div id={panel} className="jt-reglas-cuerpo" role="region" aria-label="Cómo funciona el ranking">
      <ul>
        <li><b>Orden:</b> más aciertos del mes; a igualdad, menos tiempo total acumulado (incluye incorrectas y agotadas).</li>
        <li><b>Empates:</b> «=» marca un empate exacto: comparten puesto y premio.</li>
        <li><b>Partidas:</b> son contexto y no puntúan.</li>
        <li><b>Qué cuenta:</b> sólo el primer intento competitivo de cada desafío; invitados y archivo no suman, y la racha no da puntos.</li>
        <li><b>Tiempo del mes:</b> suma los tiempos exactos de cada respuesta y se redondea una sola vez, al final. Por eso puede diferir en algunas décimas de sumar los tiempos diarios ya redondeados.</li>
      </ul>
    </div>)}
  </section>);
}

/** Indicador de movimiento: flecha + cantidad (o guion, o «Nuevo») y su texto para lectores. */
function Mov({ f }: { f: FilaRanking }) {
  const m = movimiento(f);
  const visual = m.tipo === "nuevo" ? "Nuevo" : m.tipo === "igual" ? "–" : `${m.tipo === "subio" ? "▲" : "▼"} ${m.puestos}`;
  return <span className={`jt-mov jt-mov-${m.tipo}`} title={textoMovimiento(m)}><span aria-hidden="true">{visual}</span><span className="sr">{textoMovimiento(m)}</span></span>;
}

function FilaTabla({ f, cerrado, conMov }: { f: FilaRanking; cerrado: boolean; conMov: boolean }) {
  const clase = f.yo ? "jt-yo" : f.pos <= 3 ? `jt-o${f.pos}` : "";
  return (<tr className={f.yo ? "jt-yo" : ""}>
    <td className="jt-pos"><PosC n={f.pos} clase={clase} />{f.empate && <abbr className="jt-empate-m" title="Empate exacto">=</abbr>}</td>
    <td><span className="jt-quien"><img src={avatarSrc(f.avatar, f.eliminada)} alt="" width={30} height={30} /><span>{nombreVisible(f)}{f.yo ? " (vos)" : ""}</span>
      {f.pos === 1 && <span className="sr">{cerrado ? " · Don Tito de Oro" : " · Líder provisional"}</span>}</span></td>
    <td className="jt-num">{f.aciertos}</td>
    <td className="jt-num">{tiempoMes(f.decimas)}</td>
    <td className="jt-num">{f.partidas}</td>
    {conMov && <td className="jt-num"><Mov f={f} /></td>}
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
  // Movimiento respecto de ayer: sólo en el mes en curso (030). Un mes en revisión o cerrado no lo muestra.
  const conMov = !!r?.con_movimiento;
  const bajada = r ? `${mesTitulo(r.mes)} · ${r.participantes.toLocaleString("es-AR")} ${r.participantes === 1 ? "participante" : "participantes"}` : "";
  return (<div className="jt"><NavYump volver="/jugar/trivia" />
    <Cabecera kicker="Trivia Yump" titulo="Ranking del mes" bajada={bajada} />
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
            <Podio r={r} />
            <section className="jt-card jt-tabla-card">
              {conMov && <p className="jt-mov-leyenda" id="mov-leyenda">Cambio respecto de ayer</p>}
              <table className="jt-tabla"><caption className="sr">Primeros puestos del ranking mensual de la trivia</caption>
              <thead><tr><th>#</th><th>Jugador</th><th className="jt-num">Aciertos</th><th className="jt-num">Tiempo</th><th className="jt-num" title="Partidas jugadas">Part.</th>
                {conMov && <th className="jt-num" aria-labelledby="mov-leyenda"><span aria-hidden="true">±</span></th>}</tr></thead>
              <tbody>{r.filas.map((f, i) => <FilaTabla key={i} f={f} cerrado={cerrado} conMov={conMov} />)}
                {r.yo && !yoEnFilas(r) && (<><tr className="jt-corte" aria-hidden="true"><td colSpan={conMov ? 6 : 5}>···</td></tr><FilaTabla f={{ ...r.yo, yo: true }} cerrado={cerrado} conMov={conMov} /></>)}</tbody></table></section>
          </div>)}
        <ReglasRanking />
        {r.con_sesion ? (r.yo
          ? <div className="jt-mi-pos" role="status"><img src={avatarSrc(r.yo.avatar)} alt="" /><span className="jt-t">Tu puesto<small>{r.yo.aciertos} aciertos · {tiempoMes(r.yo.decimas)}</small></span><b>#{r.yo.pos}</b></div>
          : <p className="jt-aviso jt-sec">Todavía no tenés partidas competitivas terminadas en {mesLargo(r.mes)}.</p>)
          : <div className="jt-aviso jt-sec">Iniciá sesión antes de jugar para aparecer en el ranking. Las partidas de invitado no cuentan. <Link href="/cuenta">Iniciar sesión</Link></div>}
      </>)}
    </div></div>);
}
