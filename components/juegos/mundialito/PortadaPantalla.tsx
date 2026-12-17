"use client";
// «Mundialito Yump» · portada (`/jugar/mundialito`). Mundiales vigentes, accesos a «Ganadores» y
// «Mis votos», finalizados y «Cómo funciona». La base resuelve lo vencido antes de responder.
import Link from "next/link";
import { useEffect, useState } from "react";
import NavYump, { Acordeon } from "@/components/juegos/NavYump";
import {
  RUTA_GANADORES, RUTA_VOTOS, invitaAVotar, mensajeError, nombreRonda, rutaMundial, textoAvance, textoCancelado, textoEstadoRonda, textoTerminado,
  type PortadaMu, type ResumenMu,
} from "@/lib/mundialito/nucleo";
import { Arte, Avance, COMO_FUNCIONA, COPA, Cargando, Ico, Poster, useMundialito } from "./Piezas";

const HERO = "/juegos/mundialito/hero-mundialito";

export function TarjetaVigente({ m, ahora }: { m: ResumenMu; ahora: string }) {
  const total = m.total_ronda ?? 0, hechos = m.votados_ronda ?? 0, faltan = m.faltan;
  const votar = invitaAVotar(m);
  return (<Link className="mu-card" href={rutaMundial(m.id)}>
    <span className="mu-card-img"><Arte posters={m.arte} portada={m.portada} /><span className="mu-card-t">{m.tema && <span className="jt-kicker">{m.tema}</span>}<h3>{m.nombre}</h3></span></span>
    <span className="mu-card-pie">
      <span className="mu-card-info">
        <span className="mu-dat"><b>{m.ronda ? nombreRonda(m.ronda) : ""}</b><span><Ico n="reloj" />{textoEstadoRonda(m, ahora)}</span></span>
        <span className="mu-mi">{faltan !== null && <Avance hechos={hechos} total={total} />}{textoAvance(m)}</span>
      </span>
      <span className={`jt-btn jt-btn-ch ${votar ? "jt-btn-yump" : "jt-btn-sec"}`}>{votar ? "Votar" : "Ver"}</span>
    </span>
  </Link>);
}

function TarjetaTerminado({ m }: { m: ResumenMu }) {
  return (<Link className="mu-fin" href={rutaMundial(m.id)}>
    <Poster path={m.campeon?.poster} />
    <span className="mu-fin-txt"><h3>{m.nombre}</h3>
      <span className="mu-fin-camp"><img src={COPA} alt="Ganadora:" />{m.campeon?.titulo}</span>
      <small>{textoTerminado(m.terminado_en)}</small></span>
    <Ico n="der" c="mu-chev" />
  </Link>);
}

/** Cancelado en curso: sin campeona, con el motivo. */
function TarjetaCancelada({ m }: { m: ResumenMu }) {
  const t = textoCancelado(m);
  return (<Link className="mu-fin mu-fin-cancelado" href={rutaMundial(m.id)}>
    <span className="mu-fin-arte"><Arte posters={m.arte} portada={m.portada} /></span>
    <span className="mu-fin-txt"><h3>{m.nombre}</h3>
      <span className="mu-fin-camp"><span className="mu-cinta-can">{t.titulo}</span></span>
      <small>{t.motivo}</small></span>
    <Ico n="der" c="mu-chev" />
  </Link>);
}

export default function PortadaPantalla() {
  const api = useMundialito();
  const [p, setP] = useState<PortadaMu | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.portada().then(setP, (e) => setError(mensajeError(e))); }, [api]);
  useEffect(() => {
    if (!p) return;
    const ver = new URLSearchParams(location.search).get("ver");
    if (ver) document.getElementById(ver)?.scrollIntoView({ block: "start" });
  }, [p]);

  const cuerpo = () => {
    if (error) return <div className="jt-aviso jt-sec" role="alert">{error}</div>;
    if (!p) return <p className="jt-nota" role="status">Cargando…</p>;
    if (!p.activo && !p.vigentes.length && !p.terminados.length && !(p.cancelados ?? []).length) return <p className="jt-nota">Mundialito Yump no está disponible en este momento.</p>;
    return (<>
      <section id="vigentes" aria-labelledby="h-vig"><h2 id="h-vig" className="mu-h2">Mundiales vigentes</h2>
        {p.vigentes.length ? <div className="mu-cards">{p.vigentes.map((m) => <TarjetaVigente key={m.id} m={m} ahora={p.ahora} />)}</div>
          : <p className="jt-nota">No hay mundiales en juego ahora. El próximo se anuncia acá.</p>}
      </section>
      <nav className="jt-accesos mu-accesos" aria-label="Más de Mundialito Yump">
        <Link className="jt-acceso" href={RUTA_GANADORES}><img className="jt-acceso-img" src={COPA} alt="" /><span className="jt-acceso-t">Ganadores</span></Link>
        <Link className="jt-acceso" href={RUTA_VOTOS}><img className="jt-acceso-img" src="/juegos/mundialito/mod-votos.webp" alt="" /><span className="jt-acceso-t">Mis votos</span></Link>
      </nav>
      {(p.terminados.length > 0 || (p.cancelados ?? []).length > 0) && <section aria-labelledby="h-fin"><h2 id="h-fin" className="mu-h2">Mundiales finalizados</h2>
        <div className="mu-fines">{p.terminados.map((m) => <TarjetaTerminado key={m.id} m={m} />)}
          {(p.cancelados ?? []).map((m) => <TarjetaCancelada key={m.id} m={m} />)}</div></section>}
    </>);
  };

  return (<div className="jt mu"><NavYump volver="/jugar" />
    <div className="jt-wrap mu-ancho mu-portada">
      <h1 className="jt-oculto" tabIndex={-1}>Mundialito Yump</h1>
      <div className="jt-trivia-arte mu-portada-arte"><img src={`${HERO}-800.webp`} srcSet={`${HERO}-800.webp 800w, ${HERO}-1500.webp 1500w`} sizes="(min-width: 1100px) 1068px, 100vw" width={1500} height={500} alt="Mundialito Yump: elegí tus favoritas y llevá tu película o serie hasta la final." /></div>
      {cuerpo()}
      <Acordeon titulo="Cómo funciona">{COMO_FUNCIONA}</Acordeon>
    </div>
  </div>);
}

