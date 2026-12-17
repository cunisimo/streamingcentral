"use client";
// «Mundialito Yump» · «Mis votos» (`/jugar/mundialito/votos`): lo que elegiste en cada mundial y
// cómo le fue a tu elegida. Sin sesión, la invitación a entrar.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import NavYump from "@/components/juegos/NavYump";
import {
  PILDORA_SUERTE, RUTA_PORTADA, RUTA_VOTOS, mensajeError, nombreRonda, rutaCruce, rutaMundial, suerte,
  type GrupoVotosMu, type VotoMu,
} from "@/lib/mundialito/nucleo";
import { Cab } from "./GanadoresPantalla";
import { Arte, Ico, Poster, useMundialito } from "./Piezas";

function Fila({ g, v }: { g: GrupoVotosMu; v: VotoMu }) {
  const s = suerte(v.cruce) ?? "abierta";
  const pill = s === "avanzo" || s === "campeona" ? "jt-ok" : s === "eliminada" ? "mu-pill-mal" : "mu-pill-ab";
  return (<Link className={`mu-mv ${s === "eliminada" ? "mu-mv-mal" : ""}`} href={rutaCruce(g.id, v.cruce.id, "votos")}>
    <Poster path={v.elegido.poster} ancho={92} />
    <span className="mu-mv-txt"><b>{v.elegido.titulo}</b><small>{nombreRonda(v.cruce.ronda)} · contra {v.rival.titulo}</small></span>
    <span className={`jt-pill ${pill}`}>{PILDORA_SUERTE[s]}</span>
  </Link>);
}

function Grupo({ g }: { g: GrupoVotosMu }) {
  const [todos, setTodos] = useState(false);
  const fin = g.fase === "terminado", falta = g.faltan ?? 0;
  const estado = g.fase === "cancelado" ? "Cancelado" : fin ? "Terminado" : `${g.ronda ? nombreRonda(g.ronda) : ""} · ${falta ? `te ${falta === 1 ? "falta 1 voto" : `faltan ${falta} votos`}` : "ya votaste todo"}`;
  const vs = todos ? g.votos : g.votos.slice(0, 3);
  return (<section className="jt-card mu-grupo" aria-labelledby={`g-${g.id}`}>
    <Link className="mu-grupo-cab" href={rutaMundial(g.id)}><Arte posters={g.arte} portada={g.portada} /><span><h2 id={`g-${g.id}`}>{g.nombre}</h2><small>{estado}</small></span><Ico n="der" c="mu-chev" /></Link>
    {vs.map((v) => <Fila key={v.cruce.id} g={g} v={v} />)}
    {!todos && g.votos.length > 3 && <button type="button" className="mu-mas" onClick={() => setTodos(true)}>Ver los {g.votos.length} votos</button>}
  </section>);
}

export default function MisVotosPantalla() {
  const api = useMundialito();
  const { user, ready } = useAuth();
  const [grupos, setGrupos] = useState<GrupoVotosMu[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (ready && user) api.misVotos().then((r) => setGrupos(r.mundiales), (e) => setError(mensajeError(e))); }, [api, ready, user]);

  const vacio = (titulo: string, texto: string, boton: React.ReactNode) => (<div className="jt-wrap"><div className="jt-to-vacio mu-vacio">
    <img src="/juegos/trivia/tito-claqueta.webp" alt="" /><h1 tabIndex={-1}>{titulo}</h1><p>{texto}</p>{boton}</div></div>);

  let cuerpo: React.ReactNode;
  if (ready && !user) cuerpo = vacio("Tus votos, en un solo lugar", "Para votar y guardar lo que elegiste necesitás iniciar sesión.",
    <Link className="jt-btn jt-btn-yump" href={`/cuenta?volver=${encodeURIComponent(RUTA_VOTOS)}`}>Iniciar sesión</Link>);
  else if (error) cuerpo = <div className="jt-wrap"><div className="jt-aviso jt-sec" role="alert">{error}</div></div>;
  else if (!grupos) cuerpo = <div className="jt-wrap"><p className="jt-nota" role="status" style={{ paddingTop: 20 }}>Cargando…</p></div>;
  else if (!grupos.length) cuerpo = vacio("Todavía no votaste", "Entrá a un mundial y elegí tu favorita en el primer cruce.",
    <Link className="jt-btn jt-btn-yump" href={`${RUTA_PORTADA}?ver=vigentes`}>Explorar mundiales vigentes</Link>);
  else cuerpo = (<><Cab titulo="Mis votos" bajada="Lo que elegiste en cada mundial." img="/juegos/mundialito/mod-votos.webp" />
    <div className="jt-wrap"><div className="mu-grupos">{grupos.map((g) => <Grupo key={g.id} g={g} />)}</div></div></>);

  return <div className="jt mu"><NavYump volver={RUTA_PORTADA} />{cuerpo}</div>;
}
