"use client";
// «Yump Play» · etapa 3: «Mis torneos» (los que organizo y en los que participo). Una sola
// lectura al abrir (`torneo_mis`), que además cierra los torneos vencidos: nada en segundo
// plano.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { NOMBRE_JUEGO, diaDelTorneo, fechaCorta, textoPeriodo } from "@/lib/torneos/torneo-nucleo";
import type { MisTorneos, TorneoMio } from "@/lib/torneos/tipos";
import { mensajeTorneo } from "@/lib/torneos/mensajes";
import { SubnavTrivia, useClienteTrivia } from "@/components/juegos/trivia/RankingPiezas";
import { Cabecera, Cargando, Envoltura, EstadoChip, finalesEl, nombreDe, rutaTorneo } from "./TorneoPiezas";
import NavYump from "@/components/juegos/NavYump";

function lineaTorneo(x: TorneoMio, hoy: string): string {
  if (x.estado === "pendiente") return `Empieza el ${fechaCorta(x.inicio)}`;
  if (x.estado === "terminado") {
    return x.campeones.length === 0 ? "Terminó sin campeón" : `${x.campeones.length === 1 ? "Campeón" : "Campeones"}: ${x.campeones.map(nombreDe).join(" y ")}`;
  }
  if (x.estado === "en_revision") return `Resultados finales el ${finalesEl(x)}`;
  const dia = diaDelTorneo(x, hoy) ?? 1;
  return x.mi && x.mi.partidas > 0 ? `Día ${dia} de ${x.dias}` : `Día ${dia} de ${x.dias} · todavía no jugaste`;
}

function Fila({ x, hoy }: { x: TorneoMio; hoy: string }) {
  const terminado = x.estado === "terminado";
  const mio = terminado ? x.mi_final : x.mi;
  return (<Link className="jt-to-fila" href={rutaTorneo(x.id)}>
    <span className="jt-to-info">
      <span className="jt-to-torneo-cab"><EstadoChip e={x.estado} /></span>
      <b>{x.nombre}</b>
      <small>{NOMBRE_JUEGO[x.juego]} · {textoPeriodo(x)}</small>
      <small className="jt-to-linea">{lineaTorneo(x, hoy)}</small>
    </span>
    {mio?.pos && x.estado !== "pendiente" && <span className={`jt-to-lugar${mio.pos === 1 && terminado && x.campeones.length > 0 ? " jt-to-oro" : ""}`}><b>{mio.pos}.º</b><small>{terminado ? "puesto final" : "tu puesto"}</small></span>}
  </Link>);
}

export default function MisTorneosPantalla() {
  const api = useClienteTrivia();
  const { user, ready } = useAuth();
  const [m, setM] = useState<MisTorneos | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || !user) return;
    api.torneosMios().then(setM).catch((e) => setError(mensajeTorneo(e)));
  }, [api, ready, user]);

  const organizo = m?.torneos.filter((x) => x.organizo) ?? [];
  const participo = m?.torneos.filter((x) => !x.organizo) ?? [];
  const motivo = !m ? null
    : m.organizados_abiertos >= m.limites.organizados ? `Ya organizás ${m.limites.organizados} torneos sin terminar. Cuando termine alguno, vas a poder crear otro.`
    : m.participaciones_abiertas >= m.limites.participaciones ? `Ya participás en ${m.limites.participaciones} torneos sin terminar. Cuando termine alguno, vas a poder crear otro.`
    : null;
  return (<div className="jt"><NavYump volver="/jugar/trivia" />
    <Cabecera kicker={NOMBRE_JUEGO.trivia} titulo="Mis torneos" bajada="Competí con tu gente usando la trivia de cada día." />
    <SubnavTrivia actual="torneos" />
    <Envoltura>
      {ready && !user ? (
        <section className="jt-card jt-to-vacio jt-sec">
          <img src="/juegos/trivia/tito-telefono.webp" alt="" />
          <h2>Para competir necesitás una cuenta</h2>
          <div className="jt-fila-btn" style={{ justifyContent: "center" }}><Link className="jt-btn jt-btn-yump" href="/cuenta">Iniciar sesión</Link></div>
        </section>
      ) : error ? <div className="jt-aviso jt-sec" role="alert">{error}</div>
        : !m ? <Cargando /> : (<>
        <div className="jt-fila-btn jt-sec">
          {motivo ? <button className="jt-btn jt-btn-yump" disabled aria-describedby="limite-crear">+ Crear torneo</button> : <Link className="jt-btn jt-btn-yump" href="/jugar/torneos/crear">+ Crear torneo</Link>}
        </div>
        {motivo && <p className="jt-nota" id="limite-crear">{motivo}</p>}
        <section className="jt-sec" aria-labelledby="h-org">
          <h2 className="jt-to-h2" id="h-org">Organizás</h2>
          {organizo.length ? <div className="jt-to-lista">{organizo.map((x) => <Fila key={x.id} x={x} hoy={m.hoy} />)}</div> : <p className="jt-to-sub">Todavía no armaste ninguno.</p>}
        </section>
        <section className="jt-sec" aria-labelledby="h-part">
          <h2 className="jt-to-h2" id="h-part">Participás</h2>
          {participo.length ? <div className="jt-to-lista">{participo.map((x) => <Fila key={x.id} x={x} hoy={m.hoy} />)}</div> : <p className="jt-to-sub">Cuando aceptes una invitación, el torneo aparece acá.</p>}
        </section>
      </>)}
    </Envoltura>
  </div>);
}
