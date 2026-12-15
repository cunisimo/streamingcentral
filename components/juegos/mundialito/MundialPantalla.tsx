"use client";
// «Mundialito Yump» · un mundial (`/jugar/mundialito/mundial/?id=`). En juego: cabecera con el
// arte, la ronda y el cierre; pestañas de rondas; «Te falta votar», «Ya votaste» y «Cerrados».
// Terminado: la PLACA DE LA GANADORA (la coronación es del título, no de una persona), «Su
// recorrido» y todos los cruces. «Compartir» abre WhatsApp directo.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import NavYump from "@/components/juegos/NavYump";
import { Toast, useAviso } from "@/components/juegos/torneos/TorneoPiezas";
import {
  DETALLE_SORTEO_FINAL, PREVIA, RUTA_PORTADA, crucesDeRonda, esId, fechaHora, mensajeCampeona, mensajeError, mensajeMundial, nombreRonda, pendiente,
  recorrido, rutaCruce, rutaCuadro, textoCancelado, textoEstadoRonda, textoTerminado, tituloEn, urlPoster, type MundialMu,
} from "@/lib/mundialito/nucleo";
import { Arte, Aviso, COPA, Cargando, Duelo, FilaCompartir, Festejo, Ico, Partido, Poster, Tabs, useMundialito } from "./Piezas";

export default function MundialPantalla() {
  return <Suspense fallback={<div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Cargando /></div>}><DesdeQuery /></Suspense>;
}

function DesdeQuery() {
  const q = useSearchParams();
  const id = q.get("id");
  if (!esId(id)) return <div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Aviso texto="Este mundial no existe." /></div>;
  const r = Number(q.get("ronda"));
  return <Mundial id={id.toLowerCase()} rondaPedida={r >= 1 && r <= 4 ? r : null} ver={q.get("ver")} />;
}

function Mundial({ id, rondaPedida, ver }: { id: string; rondaPedida: number | null; ver: string | null }) {
  const api = useMundialito();
  const [m, setM] = useState<MundialMu | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ronda, setRonda] = useState<number | null>(rondaPedida);
  const [aviso, avisar] = useAviso();
  const { user, ready } = useAuth();
  // Con la sesión resuelta: «Tu voto» y los parciales dependen de quién mira.
  useEffect(() => { if (ready) api.mundial(id).then(setM, (e) => setError(mensajeError(e))); }, [api, id, ready, user?.id]);
  useEffect(() => { if (m && ver) document.getElementById(ver)?.scrollIntoView({ block: "start" }); }, [m, ver]);

  if (error) return <div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Aviso texto={error} /></div>;
  if (!m) return <div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Cargando /></div>;

  const fin = m.fase === "terminado";
  const cancelado = m.fase === "cancelado";
  const activa = ronda ?? (fin ? 1 : m.ronda ?? 1);
  const elegir = (r: number) => {
    setRonda(r);
    const u = new URL(location.href); u.searchParams.set("ronda", String(r)); history.replaceState(history.state, "", u);
  };
  const acciones = cancelado ? (<div className="mu-acciones"><Link className="jt-btn jt-btn-vidrio jt-btn-ch" href={rutaCuadro(m.id)}><Ico n="cuadro" />Ver cuadro</Link></div>) : (<FilaCompartir clase="mu-acciones" avisar={avisar} mensaje={fin ? mensajeCampeona(m) : mensajeMundial(m)}>
    <Link className="jt-btn jt-btn-vidrio jt-btn-ch" href={rutaCuadro(m.id)}><Ico n="cuadro" />Ver cuadro</Link>
  </FilaCompartir>);

  let cabeza: React.ReactNode;
  let recorridoSec: React.ReactNode = null;
  if (fin && m.campeon && m.final) {
    const t = m.campeon, f = m.final, o = f.rival;
    const pen = f.resolucion === "sorteo";
    const pg = f.pct_ganador, pp = pg == null ? null : 100 - pg;
    const marc = (p: number | null, v: number) => (p == null ? `${v} votos` : `${p}%`);
    const fondo = urlPoster(t.poster, 342);
    // Jerarquía aprobada (15/12): «La ganadora es…» → título → mundial → resultado de la final.
    cabeza = (<header className="mu-corona"><span className="mu-corona-fondo" aria-hidden="true">{fondo && <img src={fondo} alt="" />}</span>
      <Festejo />
      <div className="mu-corona-in">
        <div className="mu-corona-poster"><img className="mu-corona-copa" src={COPA} alt="" /><Poster path={t.poster} ancho={500} /></div>
        <div className="mu-corona-txt"><p className="mu-corona-k">La ganadora es…</p><h1 tabIndex={-1}>{t.titulo}</h1>
          <p className="mu-corona-mundial">{m.nombre}</p>
          <Link className="mu-marcador" href={rutaCruce(m.id, f.cruce)} aria-label={pen ? `La final: ${f.votos_ganador} a ${f.votos_rival} votos, definida por sorteo` : `La final: ${t.titulo} ${pg}%, ${o.titulo} ${pp}%`}>
            <span className="mu-marc-g"><b>{marc(pg, f.votos_ganador)}</b><span>{t.titulo}</span></span><em>{pen ? "Penales" : "Final"}</em><span className="mu-marc-p"><b>{marc(pp, f.votos_rival)}</b><span>{o.titulo}</span></span>
          </Link>
          {pen && <p className="mu-corona-pen"><b>⚽ ¡Por penales!</b> {DETALLE_SORTEO_FINAL[f.motivo_sorteo ?? "empate"]}</p>}
          <small className="mu-corona-fecha">{textoTerminado(m.terminado_en)}</small>
          {acciones}</div>
      </div></header>);
    recorridoSec = (<section className="mu-bloque" id="recorrido"><h2 className="mu-h2">Su recorrido</h2><ol className="mu-camino">
      {recorrido(m).map((c) => {
        const ganoA = c.ganador === c.a, rival = tituloEn(m, ganoA ? c.b : c.a);
        return (<li key={c.id}><Link href={rutaCruce(m.id, c.id)}><Poster path={rival?.poster} ancho={92} />
          <span><small>{nombreRonda(c.ronda)}</small><b>{c.resolucion === "sorteo" ? `Pasó por penales ante ${rival?.titulo}` : `Le ganó a ${rival?.titulo}`}</b></span>
          <span className="mu-pct">{c.resolucion === "sorteo" ? "Penales" : `${ganoA ? c.pct_a : c.pct_b}%`}</span></Link></li>);
      })}</ol></section>);
  } else if (cancelado) {
    const t = textoCancelado(m);
    cabeza = (<header className="mu-cab"><Arte posters={m.arte} portada={m.portada} /><div className="mu-cab-in">
      {m.tema && <span className="jt-kicker">{m.tema}</span>}<h1 tabIndex={-1}>{m.nombre}</h1>
      <div className="mu-cancelado" role="status"><b>{t.titulo}</b>{t.motivo && <span>{t.motivo}</span>}</div>
      <p className="mu-cancelado-det">{t.detalle}</p>
      {acciones}</div></header>);
  } else {
    cabeza = (<header className="mu-cab"><Arte posters={m.arte} portada={m.portada} /><div className="mu-cab-in">
      {m.tema && <span className="jt-kicker">{m.tema}</span>}<h1 tabIndex={-1}>{m.nombre}</h1>
      <p className="mu-dat"><b>{m.ronda ? nombreRonda(m.ronda) : ""}</b><span><Ico n="reloj" />{textoEstadoRonda(m, m.ahora)}</span></p>
      {acciones}</div></header>);
  }

  const cs = crucesDeRonda(m, activa);
  const futura = cs.every((c) => c.fase === "espera");
  const faltan = cs.filter(pendiente);
  const votados = cs.filter((c) => c.mi_voto && c.fase !== "resuelto");
  const resto = cs.filter((c) => !pendiente(c) && !(c.mi_voto && c.fase !== "resuelto") && c.fase !== "espera");
  const bloque = (t: string, n: number, cont: React.ReactNode, cl: string) => (n ? <section className="mu-bloque"><h3 className="mu-h3">{t}{n > 1 && <> <span>{n}</span></>}</h3><div className={cl}>{cont}</div></section> : null);

  return (<div className="jt mu"><NavYump volver={RUTA_PORTADA} />
    {cabeza}
    <div className="jt-wrap mu-ancho">
      {recorridoSec}
      <section className="mu-bloque mu-rondas">{fin && <h2 className="mu-h2">Todos los cruces</h2>}
        <Tabs activa={activa} actual={fin || cancelado ? null : m.ronda} onElegir={elegir} />
        {futura ? (<><p className="jt-nota mu-futura">Se define cuando cierren {PREVIA[activa - 1]}.</p><div className="mu-partidos">{cs.map((c) => <Partido key={c.id} m={m} c={c} />)}</div></>)
          : (<>
            {bloque(user ? "Te falta votar" : "Para votar", faltan.length, faltan.map((c) => <Duelo key={c.id} m={m} c={c} />), "mu-duelos")}
            {bloque("Ya votaste", votados.length, votados.map((c) => <Partido key={c.id} m={m} c={c} pie />), "mu-partidos")}
            {resto.length > 0 && <section className="mu-bloque">{!fin && <h3 className="mu-h3">{resto.every((c) => c.fase === "resuelto") ? "Cerrados" : cancelado ? "Votación detenida" : "Resultados"}</h3>}
              <div className="mu-partidos">{resto.map((c) => <Partido key={c.id} m={m} c={c} pie />)}</div></section>}
          </>)}
        {!fin && !cancelado && m.ronda === activa && <p className="jt-nota mu-centro">Todos los cruces de esta ronda cierran juntos{m.cierra ? `: ${fechaHora(m.cierra)}` : ""}.</p>}
      </section>
    </div>
    <Toast texto={aviso} />
  </div>);
}
