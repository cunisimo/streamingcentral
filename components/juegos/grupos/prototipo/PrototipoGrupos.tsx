"use client";
// «Yump Play» · etapa 3 · PROTOTIPO NAVEGABLE de grupos y torneos privados.
//
// 🔴 NO ES PRODUCTO. Datos ficticios (./datos.ts), nada se lee ni se escribe en
// la base, y las reglas de fechas y alcance son las RECOMENDACIONES pendientes de
// docs/YUMP-PLAY-ETAPA3.md §3 (marcadas con «Propuesta N» en pantalla). Lo monta
// `/revision-local/grupos`, que responde 404 en un build de producción y no
// viaja en el artefacto Android.
//
// Reutiliza el diseño aprobado de la trivia: cabecera con fondo, subnavegación,
// tarjetas oscuras, tabla y posiciones circulares, podio con la llamita del líder
// provisional y la barra «Tu puesto». El reconocimiento del torneo es una MEDALLA
// PLATEADA con el ícono del grupo: nunca el trofeo dorado, que es del Don Tito de
// Oro (campeonato general mensual).
//
// Navegación por `#pantalla/argumento`, así cada pantalla tiene su enlace y el
// botón «Atrás» del navegador funciona.
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { compartir } from "@/lib/compartir-accion";
import { tiempoMes } from "@/lib/trivia/ranking-nucleo";
import {
  LIMITES, NOMBRE_JUEGO, campeones, clasificar, definitivoDesde, diaDelTorneo, diasEntre, fechaCorta, fechaLarga,
  iniciosPosibles, mensajeComoTexto, mensajeInvitacionTorneo, nombreMes, periodoTorneo, seSuperpone, sumarDias,
  textoPeriodo, urlInvitacion, type Duracion, type EstadoTorneo, type FilaTorneo, type Periodo,
} from "@/lib/grupos/torneo-nucleo";
import { AvatarConTrofeo, PosC, avatarSrc } from "@/components/juegos/trivia/RankingPiezas";
import {
  GRUPOS, HOY, ICONOS, INVITACION, TORNEO_POR_ESTADO, grupoDe, torneo, torneoVigente, torneosDe,
  type GrupoProto, type TorneoProto,
} from "./datos";

type Pantalla = "mis-grupos" | "crear-grupo" | "grupo" | "crear-torneo" | "compartir" | "invitacion" | "login" | "confirmar" | "torneo" | "campeon" | "admin";
interface Ruta { p: Pantalla; arg: string }

const INDICE: [string, string][] = [
  ["mis-grupos", "1. Mis grupos"],
  ["crear-grupo", "2. Crear grupo"],
  ["crear-torneo/cinefilos", "3. Crear torneo y elegir duración"],
  ["compartir/semana-cine", "4. Compartir invitación"],
  ["invitacion/sin-sesion", "5. Abrir invitación sin sesión → iniciar sesión"],
  ["confirmar", "6. Confirmar ingreso"],
  ["torneo/pendiente", "7a. Torneo pendiente"],
  ["torneo/activo", "7b. Torneo activo · clasificación y tu puesto"],
  ["torneo/en_revision", "7c. Torneo en revisión"],
  ["torneo/terminado", "7d. Torneo terminado"],
  ["campeon/semana-terror", "8. Campeón e historial"],
  ["admin/cinefilos", "9. Administración del grupo"],
  ["grupo/cinefilos", "Grupo (vista de quien administra)"],
  ["grupo/sillon", "Grupo (vista de integrante)"],
  ["invitacion/invalido", "Invitación: estados del enlace"],
];

function leerRuta(): Ruta {
  const h = typeof location === "undefined" ? "" : decodeURIComponent(location.hash.replace(/^#/, ""));
  const [p, ...resto] = h.split("/");
  const validas: Pantalla[] = ["mis-grupos", "crear-grupo", "grupo", "crear-torneo", "compartir", "invitacion", "login", "confirmar", "torneo", "campeon", "admin"];
  return { p: (validas as string[]).includes(p) ? (p as Pantalla) : "mis-grupos", arg: resto.join("/") };
}
const ir = (destino: string) => { location.hash = destino; };

const ESTADO_TXT: Record<EstadoTorneo, string> = { pendiente: "Programado", activo: "En juego", en_revision: "En revisión", terminado: "Terminado" };
const DURACION_TXT: Record<Duracion, string> = { semana: "Una semana", quincena: "Medio mes", mes: "Un mes completo" };

/** Marca de lo que depende de una decisión pendiente (docs/YUMP-PLAY-ETAPA3.md §3). */
function Propuesta({ n }: { n: number }) {
  return <span className="jt-gr-prop" title={`Recomendación pendiente de aprobación: decisión ${n}`}>Propuesta {n}</span>;
}

export default function PrototipoGrupos() {
  const [ruta, setRuta] = useState<Ruta>({ p: "mis-grupos", arg: "" });
  const [sesion, setSesion] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nuevoGrupo, setNuevoGrupo] = useState<GrupoProto | null>(null);

  useEffect(() => {
    const leer = () => { setRuta(leerRuta()); window.scrollTo(0, 0); };
    leer();
    window.addEventListener("hashchange", leer);
    return () => window.removeEventListener("hashchange", leer);
  }, []);
  // El recorrido 5 empieza siempre sin sesión, como quien abre el enlace por primera vez.
  useEffect(() => { if (ruta.p === "invitacion" && ruta.arg === "sin-sesion") setSesion(false); }, [ruta]);
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), 3200);
    return () => clearTimeout(id);
  }, [aviso]);

  const grupos = useMemo(() => (nuevoGrupo ? [...GRUPOS, nuevoGrupo] : GRUPOS), [nuevoGrupo]);
  const grupoPorId = useCallback((id: string) => grupos.find((g) => g.id === id) ?? grupoDe(id), [grupos]);

  let cuerpo: React.ReactNode;
  switch (ruta.p) {
    case "crear-grupo": cuerpo = <CrearGrupo creados={grupos.filter((g) => g.admin).length} onCrear={(g) => { setNuevoGrupo(g); setAviso(`Creaste «${g.nombre}»`); ir(`grupo/${g.id}`); }} />; break;
    case "grupo": cuerpo = <Grupo g={grupoPorId(ruta.arg)} avisar={setAviso} />; break;
    case "crear-torneo": cuerpo = <CrearTorneo g={grupoPorId(ruta.arg)} />; break;
    case "compartir": cuerpo = <Compartir arg={ruta.arg} avisar={setAviso} />; break;
    case "invitacion": cuerpo = <Invitacion estado={!ruta.arg || ruta.arg === "sin-sesion" ? "ok" : ruta.arg} sesion={sesion} />; break;
    case "login": cuerpo = <LoginSimulado onEntrar={() => { setSesion(true); ir("confirmar"); }} />; break;
    case "confirmar": cuerpo = sesion ? <Confirmar onEntrar={() => { setAviso("Entraste a «Club de los viernes» y al torneo «Maratón de noviembre»"); ir("torneo/maraton"); }} /> : <Invitacion estado="ok" sesion={false} />; break;
    case "torneo": cuerpo = <Torneo t={torneo(TORNEO_POR_ESTADO[(ruta.arg as EstadoTorneo)] ?? ruta.arg)} />; break;
    case "campeon": cuerpo = <Campeon t={torneo(ruta.arg || "semana-terror")} />; break;
    case "admin": cuerpo = <Admin g={grupoPorId(ruta.arg)} avisar={setAviso} />; break;
    default: cuerpo = <MisGrupos sesion={sesion} grupos={grupos} />;
  }

  return (<div className="jt">
    <BarraPrototipo ruta={ruta} sesion={sesion} setSesion={setSesion} />
    {cuerpo}
    {aviso && <div className="jt-gr-toast" role="status">{aviso}</div>}
  </div>);
}

// ---------------------------------------------------------------- Marco
function BarraPrototipo({ ruta, sesion, setSesion }: { ruta: Ruta; sesion: boolean; setSesion: (s: boolean) => void }) {
  const actual = `${ruta.p}${ruta.arg ? `/${ruta.arg}` : ""}`;
  return (<div className="jt-gr-barra" role="region" aria-label="Controles del prototipo">
    <span className="jt-gr-barra-t"><b>Prototipo</b> · datos ficticios · nada se guarda · hoy es jue 26/11</span>
    <label className="jt-gr-barra-sel">Pantalla
      <select value={INDICE.some(([h]) => h === actual) ? actual : ""} onChange={(e) => ir(e.target.value)}>
        {!INDICE.some(([h]) => h === actual) && <option value="">—</option>}
        {INDICE.map(([h, t]) => <option key={h} value={h}>{t}</option>)}
      </select></label>
    <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" aria-pressed={sesion} onClick={() => setSesion(!sesion)}>{sesion ? "Con sesión" : "Sin sesión"}</button>
  </div>);
}

function Cabecera({ migas, kicker, titulo, bajada, ilus = "telefono" }: { migas?: [string, string]; kicker?: string; titulo: string; bajada?: string; ilus?: "telefono" | "claqueta" | "ninguna" }) {
  return (<header className="jt-cab">
    <img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" srcSet="/juegos/trivia/fondo-760.webp 760w, /juegos/trivia/fondo-1400.webp 1400w" sizes="100vw" alt="" />
    <div className="jt-cab-in">
      <div className="jt-cab-txt">
        {migas && <nav className="jt-migas" aria-label="Volver"><a href={migas[0]}>‹ {migas[1]}</a></nav>}
        <div>{kicker && <span className="jt-kicker">{kicker}</span>}<h1 tabIndex={-1}>{titulo}</h1></div>
        {bajada && <p>{bajada}</p>}
      </div>
      {ilus !== "ninguna" && <img className="jt-cab-ilus jt-gr-cab-tito" src={ilus === "telefono" ? "/juegos/trivia/tito-telefono.webp" : "/juegos/trivia/tito-claqueta.webp"} alt="" />}
    </div></header>);
}

/** La subnavegación de Trivia Yump con la sección nueva «Grupos» (sólo en el prototipo). */
function Subnav() {
  const items: [string, string][] = [["/jugar/trivia", "Desafío de hoy"], ["/jugar/trivia/ranking", "Ranking del mes"], ["/jugar/trivia/premio", "Don Tito de Oro"], ["/jugar/trivia/vitrina", "Vitrina"], ["/jugar/trivia/archivo", "Archivo"]];
  return (<nav className="jt-subnav" aria-label="Secciones de Trivia Yump">
    {items.slice(0, 2).map(([h, t]) => <Link key={h} href={h}>{t}</Link>)}
    <a href="#mis-grupos" aria-current="page">Grupos</a>
    {items.slice(2).map(([h, t]) => <Link key={h} href={h}>{t}</Link>)}
  </nav>);
}

function Envoltura({ children, ancho = 720 }: { children: React.ReactNode; ancho?: number }) {
  return <div className="jt-wrap jt-gr-wrap" style={{ maxWidth: ancho }}>{children}</div>;
}

function JuegoChip() {
  return <span className="jt-pill jt-gr-juego">🎬 {NOMBRE_JUEGO.trivia}</span>;
}
function EstadoChip({ e }: { e: EstadoTorneo }) {
  return <span className={`jt-pill jt-gr-estado jt-gr-e-${e}`}>{ESTADO_TXT[e]}</span>;
}

// ---------------------------------------------------------------- 1. Mis grupos
function lineaTorneo(g: GrupoProto): { texto: string; puesto: number | null } {
  const t = torneoVigente(g.id);
  if (!t) return { texto: "Sin torneo en curso", puesto: null };
  const yo = clasificar(t.totales).find((f) => f.yo);
  if (t.estado === "pendiente") return { texto: `«${t.nombre}» empieza el ${fechaCorta(t.periodo.inicio)}`, puesto: null };
  if (t.estado === "en_revision") return { texto: `«${t.nombre}» en revisión · campeón el ${fechaCorta(definitivoDesde(t.periodo))}`, puesto: yo?.pos ?? null };
  return { texto: `«${t.nombre}» · día ${diaDelTorneo(t.periodo, HOY)} de ${t.periodo.dias}`, puesto: yo?.pos ?? null };
}

function MisGrupos({ sesion, grupos }: { sesion: boolean; grupos: GrupoProto[] }) {
  const creados = grupos.filter((g) => g.admin).length;
  return (<>
    <Cabecera migas={["/jugar/trivia", "Trivia Yump"]} kicker="Trivia Yump" titulo="Mis grupos" bajada="Torneos privados con tu gente, con la misma trivia diaria." />
    <Subnav />
    <Envoltura ancho={1100}>
      {!sesion ? (
        <section className="jt-card jt-gr-vacio jt-sec">
          <img src="/juegos/trivia/tito-telefono.webp" alt="" />
          <h2>Los grupos necesitan una cuenta</h2>
          <p>Armá torneos con tu familia, tus amigos o la oficina. Tu trivia diaria cuenta en el ranking general y en tus torneos, sin jugar de nuevo.</p>
          <div className="jt-fila-btn" style={{ justifyContent: "center" }}><a className="jt-btn jt-btn-yump" href="#login/mis-grupos">Iniciar sesión</a></div>
        </section>
      ) : (
        <div className="jt-gr-dos jt-sec">
          <section aria-label="Tus grupos">
            <div className="jt-gr-lista">
              {grupos.map((g) => {
                const l = lineaTorneo(g);
                return (<a key={g.id} className="jt-gr-grupo" href={`#grupo/${g.id}`}>
                  <span className="jt-gr-ic" aria-hidden="true">{g.icono}</span>
                  <span className="jt-gr-info"><b>{g.nombre}</b><small>{g.integrantes.length} integrantes{g.admin ? " · Administrás" : ""}</small><small className="jt-gr-linea">{l.texto}</small></span>
                  {l.puesto !== null && <span className={`jt-gr-lugar${l.puesto === 1 ? " jt-gr-oro" : ""}`}><b>{l.puesto}.º</b><small>tu puesto</small></span>}
                </a>);
              })}
            </div>
            <div className="jt-gr-limites"><span className="jt-pill">Creaste {creados} de {LIMITES.creados}</span><span className="jt-pill">Estás en {grupos.length} de {LIMITES.pertenencia}</span><span className="jt-pill">Hasta {LIMITES.integrantes} integrantes por grupo</span></div>
            <div className="jt-fila-btn">
              <a className="jt-btn jt-btn-yump" href="#crear-grupo" aria-disabled={creados >= LIMITES.creados}>+ Crear grupo</a>
              <a className="jt-btn jt-btn-sec" href="#invitacion/ok">Simular invitación recibida</a>
            </div>
          </section>
          <section className="jt-card">
            <h2 className="jt-gr-h2">¿Cómo funcionan?</h2>
            <ul className="jt-gr-reglas">
              <li>El <b>grupo</b> queda armado y organiza <b>torneos</b> de una semana, medio mes o un mes completo.</li>
              <li>Jugás <b>una sola trivia por día</b>: el mismo resultado cuenta en el ranking general y en los torneos que correspondan.</li>
              <li>Ganás con más aciertos y, a igualdad, con menos tiempo total, incluidas incorrectas y agotadas.</li>
              <li>Hace falta una cuenta. Las partidas de invitado y el archivo no suman.</li>
              <li>Se ven tu nombre y tu avatar del perfil.</li>
              <li>El campeón de un torneo recibe la <b>medalla del torneo</b>. El Don Tito de Oro es sólo del ranking general del mes.</li>
              <li>Sin chat ni imágenes subidas.</li>
            </ul>
          </section>
        </div>)}
    </Envoltura></>);
}

// ---------------------------------------------------------------- 2. Crear grupo
function CrearGrupo({ creados, onCrear }: { creados: number; onCrear: (g: GrupoProto) => void }) {
  const [nombre, setNombre] = useState("");
  const [icono, setIcono] = useState(ICONOS[0]);
  const idNombre = useId();
  const limpio = nombre.trim();
  return (<>
    <Cabecera migas={["#mis-grupos", "Mis grupos"]} kicker="Grupos" titulo="Crear grupo" bajada="Un nombre, un ícono y listo para armar el primer torneo." />
    <Envoltura>
      <form className="jt-card jt-sec" onSubmit={(e) => { e.preventDefault(); if (limpio) onCrear({ id: "nuevo", nombre: limpio, icono, admin: true, adminNombre: "Alex M.", inscripcionAbierta: true, token: "Nw4kR8sT1vYb", integrantes: [{ id: "yo", nombre: "Alex M.", avatar: "dontito", yo: true, admin: true }], bloqueados: [] }); }}>
        <div className="jt-gr-previa" aria-hidden="true"><span className="jt-gr-ic">{icono}</span><span><b>{limpio || "Tu grupo"}</b><small>1 integrante · Administrás</small></span></div>
        <div className="jt-gr-campo"><label htmlFor={idNombre}>Nombre del grupo</label>
          <input id={idNombre} maxLength={LIMITES.nombre} required placeholder="Ej.: Los del sillón" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <small>{nombre.length} de {LIMITES.nombre} caracteres. Lo ven quienes reciban la invitación.</small></div>
        <fieldset className="jt-gr-campo"><legend>Ícono</legend>
          <div className="jt-gr-iconos">{ICONOS.map((i) => <button key={i} type="button" className="jt-gr-icono" aria-pressed={i === icono} aria-label={`Ícono ${i}`} onClick={() => setIcono(i)}>{i}</button>)}</div>
          <small>Íconos predeterminados: no se suben imágenes.</small></fieldset>
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" type="submit" disabled={!limpio}>Crear grupo</button><a className="jt-btn jt-btn-sec" href="#mis-grupos">Cancelar</a></div>
      </form>
      <div className="jt-aviso jt-sec">Después de crearlo armás el primer torneo y compartís la invitación. Te quedan {LIMITES.creados - creados - 1} de {LIMITES.creados} grupos para crear.</div>
    </Envoltura></>);
}

// ---------------------------------------------------------------- Grupo
function TarjetaTorneo({ t }: { t: TorneoProto }) {
  const filas = clasificar(t.totales);
  const yo = filas.find((f) => f.yo);
  const dia = diaDelTorneo(t.periodo, HOY);
  return (<a className="jt-card jt-gr-torneo" href={`#torneo/${t.estado}`}>
    <div className="jt-gr-torneo-cab"><JuegoChip /><EstadoChip e={t.estado} /></div>
    <h3>{t.nombre}</h3>
    <p className="jt-gr-sub">{DURACION_TXT[t.duracion]} · {textoPeriodo(t.periodo)}</p>
    {t.estado === "activo" && dia && <Progreso dia={dia} total={t.periodo.dias} />}
    <p className="jt-gr-sub">{t.estado === "pendiente" ? `Empieza el ${fechaCorta(t.periodo.inicio)} a las 00:00 · faltan ${diasEntre(HOY, t.periodo.inicio)} días`
      : t.estado === "en_revision" ? `Campeón el ${fechaCorta(definitivoDesde(t.periodo))} a las 00:00`
      : yo?.pos ? `Vas ${yo.pos}.º de ${filas.length} · ${yo.aciertos} aciertos` : "Todavía no jugaste en este torneo"}</p>
    <span className="jt-gr-ver">Ver torneo ›</span>
  </a>);
}

function Progreso({ dia, total }: { dia: number; total: number }) {
  return (<div className="jt-gr-prog" role="progressbar" aria-label="Avance del torneo" aria-valuemin={1} aria-valuemax={total} aria-valuenow={dia}>
    <span style={{ width: `${(dia / total) * 100}%` }} /><b>Día {dia} de {total}</b></div>);
}

function Grupo({ g, avisar }: { g: GrupoProto; avisar: (s: string) => void }) {
  const ts = torneosDe(g.id);
  const vigente = ts.find((x) => x.estado !== "terminado");
  const historial = ts.filter((x) => x.estado === "terminado");
  const [salir, setSalir] = useState(false);
  return (<>
    <Cabecera migas={["#mis-grupos", "Mis grupos"]} kicker="Grupo privado" titulo={`${g.icono} ${g.nombre}`} bajada={`${g.integrantes.length} integrantes · ${g.admin ? "Administrás vos" : `Administra ${g.adminNombre}`}`} ilus="ninguna" />
    <Envoltura ancho={1100}>
      <div className="jt-gr-acciones jt-sec">
        {g.admin && <a className="jt-btn jt-btn-yump jt-btn-ch" href={`#crear-torneo/${g.id}`}>+ Crear torneo</a>}
        <a className="jt-btn jt-btn-sec jt-btn-ch" href={`#compartir/${vigente?.id ?? g.id}`}>Invitar</a>
        {g.admin && <a className="jt-btn jt-btn-sec jt-btn-ch" href={`#admin/${g.id}`}>Administrar</a>}
      </div>
      <div className="jt-gr-dos jt-sec">
        <div>
          <h2 className="jt-gr-h2">{vigente ? "Torneo actual" : "Torneos"}</h2>
          {vigente ? <TarjetaTorneo t={vigente} /> : (
            <section className="jt-card jt-gr-vacio"><img src="/juegos/trivia/tito-claqueta.webp" alt="" /><h2>Todavía no hay torneos</h2>
              <p>{g.admin ? "Elegí una duración y compartí la invitación." : `Cuando ${g.adminNombre} arme uno, lo vas a ver acá.`}</p>
              {g.admin && <div className="jt-fila-btn" style={{ justifyContent: "center" }}><a className="jt-btn jt-btn-yump" href={`#crear-torneo/${g.id}`}>Crear el primer torneo</a></div>}</section>)}
          {historial.length > 0 && (<section className="jt-sec"><h2 className="jt-gr-h2">Historial</h2><Historial ts={historial} /></section>)}
        </div>
        <section className="jt-card">
          <h2 className="jt-gr-h2">Integrantes · {g.integrantes.length} de {LIMITES.integrantes}</h2>
          <ul className="jt-gr-personas">{g.integrantes.map((i) => <li key={i.id}><img src={avatarSrc(i.avatar)} alt="" width={30} height={30} /><span>{i.nombre}{i.yo ? " (vos)" : ""}</span>{i.admin && <span className="jt-pill">Administra</span>}</li>)}</ul>
          {!g.inscripcionAbierta && <p className="jt-nota">Las inscripciones están cerradas: el enlace no suma gente nueva.</p>}
          {!g.admin && (salir ? (
            <div className="jt-aviso jt-gr-confirma"><p><b>¿Salir de «{g.nombre}»?</b> Dejás de aparecer en sus torneos en curso. Tus resultados siguen en el ranking general y los torneos terminados conservan tu fila. Podés volver con un enlace vigente.</p>
              <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => { setSalir(false); avisar(`Saliste de «${g.nombre}» (simulado)`); }}>Salir del grupo</button><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setSalir(false)}>Cancelar</button></div></div>
          ) : <button className="jt-btn jt-btn-sec jt-btn-ch jt-gr-salir" onClick={() => setSalir(true)}>Salir del grupo</button>)}
        </section>
      </div>
    </Envoltura></>);
}

function Historial({ ts }: { ts: TorneoProto[] }) {
  return (<ul className="jt-gr-historial">{ts.map((t) => {
    const c = campeones(clasificar(t.totales));
    return (<li key={t.id}><a href={`#campeon/${t.id}`}>
      <Medalla icono={grupoDe(t.grupo).icono} chica />
      <span className="jt-gr-info"><b>{t.nombre}</b><small>{DURACION_TXT[t.duracion]} · {textoPeriodo(t.periodo)}</small>
        <small className="jt-gr-linea">{c.length === 0 ? "Terminó sin campeón" : c.length === 1 ? `Campeón: ${c[0].nombre}` : `Campeones: ${c.map((x) => x.nombre).join(" y ")} (empate exacto)`}</small></span>
      <span className="jt-gr-ver">›</span></a></li>);
  })}</ul>);
}

// ---------------------------------------------------------------- 3. Crear torneo
function CrearTorneo({ g }: { g: GrupoProto }) {
  const vigente = torneosDe(g.id).filter((x) => x.estado !== "terminado").map((x) => x.periodo);
  const libre = vigente.length ? sumarDias(vigente.reduce((a, b) => (a.fin > b.fin ? a : b)).fin, 1) : sumarDias(HOY, 1);
  const opciones = iniciosPosibles(HOY);
  const [nombre, setNombre] = useState("Semana de cine II");
  const [duracion, setDuracion] = useState<Duracion>("semana");
  const [inicio, setInicio] = useState(opciones.includes(libre) ? libre : opciones[0]);
  const idNombre = useId();
  const idInicio = useId();
  const p: Periodo = periodoTorneo(duracion, HOY, inicio);
  const choca = seSuperpone(p, vigente);
  const mes = periodoTorneo("mes", HOY);
  return (<>
    <Cabecera migas={[`#grupo/${g.id}`, g.nombre]} kicker={`${g.icono} ${g.nombre}`} titulo="Crear torneo" bajada="Elegí la duración. Las preguntas son las de la trivia diaria." ilus="claqueta" />
    <Envoltura ancho={1100}>
      <div className="jt-gr-dos jt-sec">
        <form className="jt-card" onSubmit={(e) => { e.preventDefault(); if (!choca && nombre.trim()) ir(`compartir/nuevo/${p.dias}/${encodeURIComponent(nombre.trim())}`); }}>
          <div className="jt-gr-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Nombre del torneo</label>
            <input id={idNombre} maxLength={LIMITES.nombre} value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <small>{nombre.length} de {LIMITES.nombre} caracteres. Va en el mensaje de invitación.</small></div>
          <fieldset className="jt-gr-campo"><legend>Duración <Propuesta n={1} /></legend>
            <div className="jt-gr-opciones">
              {(["semana", "quincena", "mes"] as Duracion[]).map((d) => (
                <label key={d} className="jt-gr-opcion"><input type="radio" name="duracion" checked={duracion === d} onChange={() => setDuracion(d)} />
                  <span><b>{DURACION_TXT[d]}</b><small>{d === "semana" ? "7 días seguidos" : d === "quincena" ? "15 días seguidos" : `${nombreMes(mes)} · del 1 al ${mes.dias}`}</small></span></label>))}
            </div></fieldset>
          {duracion !== "mes" ? (
            <div className="jt-gr-campo"><label htmlFor={idInicio}>Empieza <Propuesta n={2} /></label>
              <select id={idInicio} value={inicio} onChange={(e) => setInicio(e.target.value)}>
                {opciones.map((o, i) => <option key={o} value={o}>{fechaCorta(o)}{i === 0 ? " (mañana)" : ""}</option>)}
              </select>
              <small>Siempre a las 00:00 de un día siguiente: nunca el mismo día en que lo creás.</small></div>
          ) : <p className="jt-nota">Un mes completo va siempre del 1 al último día del mes que viene. <Propuesta n={1} /></p>}
          {choca && <div className="jt-aviso" role="alert" style={{ marginTop: 14 }}>Se superpone con «{torneoVigente(g.id)?.nombre}», que termina el {fechaCorta(vigente[0].fin)}. Elegí un inicio desde el {fechaCorta(libre)}. <Propuesta n={7} /></div>}
          <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" type="submit" disabled={choca || !nombre.trim()}>Crear torneo e invitar</button><a className="jt-btn jt-btn-sec" href={`#grupo/${g.id}`}>Cancelar</a></div>
        </form>
        <section className="jt-card jt-gr-resumen" aria-live="polite">
          <span className="jt-kicker">Así queda</span>
          <h2 className="jt-gr-h2">{nombre.trim() || "Tu torneo"}</h2>
          <JuegoChip />
          <dl className="jt-gr-dl">
            <div><dt>Fechas</dt><dd>{textoPeriodo(p)}</dd></div>
            <div><dt>Qué cuenta <Propuesta n={4} /></dt><dd>La trivia diaria del {fechaCorta(p.inicio)} al {fechaCorta(p.fin)}: {p.dias} desafíos como máximo. Lo jugado antes no suma, tampoco el acumulado del mes.</dd></div>
            <div><dt>Quién juega <Propuesta n={3} /></dt><dd>Todo el grupo. Quien entre con el torneo empezado suma los desafíos del período que ya jugó.</dd></div>
            <div><dt>Clasificación</dt><dd>Más aciertos y, a igualdad, menos tiempo total, incluidas incorrectas y agotadas.</dd></div>
            <div><dt>Campeón <Propuesta n={5} /></dt><dd>El {fechaCorta(definitivoDesde(p))} a las 00:00, después de 24 h de revisión. Recibe la medalla del torneo.</dd></div>
          </dl>
        </section>
      </div>
    </Envoltura></>);
}

// ---------------------------------------------------------------- 4. Compartir
function Compartir({ arg, avisar }: { arg: string; avisar: (s: string) => void }) {
  const [clave, dias, nombre] = arg.split("/");
  const nuevo = clave === "nuevo";
  const t = nuevo ? { nombre: nombre || "Tu torneo", dias: Number(dias) || 7, grupo: grupoDe("cinefilos") } : (() => { const x = torneo(arg); return { nombre: x.nombre, dias: x.periodo.dias, grupo: grupoDe(x.grupo) }; })();
  const m = mensajeInvitacionTorneo(t.nombre, t.dias, urlInvitacion(t.grupo.token));
  const copiar = async (texto: string, ok: string) => { try { await navigator.clipboard.writeText(texto); avisar(ok); } catch { avisar("No se pudo copiar"); } };
  return (<>
    <Cabecera migas={[`#grupo/${t.grupo.id}`, t.grupo.nombre]} kicker={nuevo ? "Torneo creado" : "Invitar"} titulo="Compartí la invitación" bajada={`«${t.nombre}» · ${t.grupo.icono} ${t.grupo.nombre}`} />
    <Envoltura>
      <section className="jt-card jt-sec">
        <span className="jt-kicker">Así llega el mensaje</span>
        <div className="jt-gr-burbuja"><p>{m.texto}</p><p className="jt-gr-burbuja-url">{m.url}</p></div>
        <div className="jt-fila-btn">
          <button className="jt-btn jt-btn-yump" onClick={() => void compartir(m).catch(() => {})}>Compartir invitación</button>
          <button className="jt-btn jt-btn-sec" onClick={() => void copiar(mensajeComoTexto(m), "Mensaje copiado")}>Copiar mensaje</button>
        </div>
      </section>
      <section className="jt-card jt-sec">
        <h2 className="jt-gr-h2">Enlace del grupo</h2>
        <div className="jt-gr-enlace"><code>{m.url}</code><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => void copiar(m.url, "Enlace copiado")}>Copiar</button></div>
        <ul className="jt-gr-reglas">
          <li>Quien entra por el enlace se suma al grupo y juega este torneo y los siguientes.</li>
          <li>Necesita una cuenta de Yump. Si no tiene sesión, después de entrar vuelve a esta invitación.</li>
          <li>Si el enlace circula de más, renovalo desde Administrar: el anterior deja de funcionar.</li>
        </ul>
      </section>
    </Envoltura></>);
}

// ---------------------------------------------------------------- 5. Invitación
const ERRORES: Record<string, [string, string]> = {
  invalido: ["Este enlace ya no funciona", "Puede que lo hayan renovado. Pedile uno nuevo a quien administra el grupo."],
  cerradas: ["Las inscripciones están cerradas", "Quien administra «Club de los viernes» no está sumando gente por ahora."],
  lleno: ["El grupo está completo", "«Club de los viernes» ya tiene 50 integrantes, el máximo."],
  limite: ["Ya estás en 5 grupos", "Es el máximo. Para entrar a este, primero salí de otro desde Mis grupos."],
  bloqueado: ["No podés entrar a este grupo", "Quien lo administra no permite que vuelvas a entrar."],
  terminado: ["El torneo ya terminó", "Igual podés entrar al grupo: vas a jugar los próximos torneos que se armen."],
};

function Invitacion({ estado, sesion }: { estado: string; sesion: boolean }) {
  const { grupo: g, torneo: t } = INVITACION;
  const err = ERRORES[estado];
  return (<>
    <Envoltura>
      <nav className="jt-migas jt-gr-migas-sueltas" aria-label="Volver"><Link href="/jugar/trivia">‹ Trivia Yump</Link></nav>
      <section className="jt-gr-invitacion">
        <img className="jt-gr-inv-fondo" src="/juegos/trivia/fondo-760.webp" alt="" />
        <div className="jt-gr-inv-in">
          <div className="jt-gr-inv-txt">
            <span className="jt-gr-ic" aria-hidden="true">{g.icono}</span>
            <span className="jt-kicker">Te invitaron a un torneo</span>
            <h1 tabIndex={-1}>{t.nombre}</h1>
            <p>{g.nombre} · lo armó {g.admin}</p>
          </div>
          <img className="jt-gr-inv-tito" src="/juegos/trivia/tito-telefono.webp" alt="" />
        </div>
      </section>
      {err ? (
        <section className="jt-card jt-sec" role="alert"><h2 className="jt-gr-h2">{err[0]}</h2><p className="jt-gr-sub">{err[1]}</p>
          <div className="jt-fila-btn"><Link className="jt-btn jt-btn-sec" href="/jugar/trivia">Ir a Trivia Yump</Link></div></section>
      ) : (<>
        <section className="jt-card jt-sec">
          <div className="jt-gr-torneo-cab"><JuegoChip /><EstadoChip e="activo" /></div>
          <dl className="jt-gr-dl">
            <div><dt>Duración</dt><dd>{DURACION_TXT[t.duracion]} · {textoPeriodo(t.periodo)}</dd></div>
            <div><dt>Hoy</dt><dd>Día {diaDelTorneo(t.periodo, HOY)} de {t.periodo.dias} · {g.integrantes} integrantes</dd></div>
            <div><dt>Cómo se juega</dt><dd>Una trivia de cine y series por día, cinco preguntas, y cada segundo cuenta.</dd></div>
          </dl>
        </section>
        {sesion ? (
          <div className="jt-fila-btn"><a className="jt-btn jt-btn-yump jt-btn-full" href="#confirmar">Ver detalles y entrar</a></div>
        ) : (<>
          <div className="jt-aviso jt-sec">Para competir necesitás una cuenta de Yump. Después de iniciar sesión volvés a esta invitación para confirmar.</div>
          <div className="jt-gr-pila">
            <a className="jt-btn jt-btn-yump jt-btn-full" href="#login/invitacion">Iniciar sesión para entrar</a>
            <a className="jt-btn jt-btn-sec jt-btn-full" href="#login/registro">Crear una cuenta</a>
          </div>
        </>)}
      </>)}
      <section className="jt-card jt-sec jt-gr-revision" aria-label="Estados del enlace">
        <span className="jt-kicker">Para revisar · estados del enlace</span>
        <div className="jt-gr-chips">
          {[["ok", "Vigente"], ["invalido", "Renovado o inválido"], ["cerradas", "Inscripciones cerradas"], ["lleno", "Grupo lleno"], ["limite", "Límite de 5"], ["bloqueado", "Bloqueado"], ["terminado", "Torneo terminado"]].map(([k, v]) =>
            <a key={k} className="jt-pill" href={`#invitacion/${k}`} aria-current={estado === k ? "true" : undefined}>{v}</a>)}
        </div>
        <p className="jt-nota">Usá «Con sesión / Sin sesión» arriba para ver los dos recorridos del enlace vigente.</p>
      </section>
    </Envoltura></>);
}

// ---------------------------------------------------------------- Iniciar sesión (simulado)
function LoginSimulado({ onEntrar }: { onEntrar: () => void }) {
  return (<Envoltura>
    <section className="jt-card jt-sec">
      <span className="jt-kicker">Mi cuenta · simulado</span>
      <h1 className="jt-gr-h1">Iniciar sesión</h1>
      <div className="jt-aviso">Después de entrar, volvés a la invitación de «{INVITACION.torneo.nombre}».</div>
      <div className="jt-gr-campo"><label>Correo</label><input disabled placeholder="Sin datos reales en el prototipo" /></div>
      <div className="jt-gr-campo"><label>Contraseña</label><input disabled type="password" placeholder="••••••••" /></div>
      <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" onClick={onEntrar}>Entrar (simulado)</button></div>
      <p className="jt-nota">Si se crea la cuenta y el correo se confirma más tarde, el enlace del correo también vuelve a la invitación. El destino se guarda en la sesión del navegador y sólo admite rutas de invitación.</p>
    </section>
  </Envoltura>);
}

// ---------------------------------------------------------------- 6. Confirmar ingreso
function Confirmar({ onEntrar }: { onEntrar: () => void }) {
  const { grupo: g, torneo: t, mias, puestoAlEntrar, pertenencia } = INVITACION;
  const jugadas = mias.filter((x) => x.aciertos !== null);
  const aciertos = jugadas.reduce((a, x) => a + (x.aciertos ?? 0), 0);
  const restantes = diasEntre(HOY, t.periodo.fin);
  return (<>
    <Cabecera migas={["#invitacion/ok", "Invitación"]} kicker={`${g.icono} ${g.nombre}`} titulo="Confirmá tu ingreso" bajada={`Torneo «${t.nombre}» · ${NOMBRE_JUEGO.trivia}`} />
    <Envoltura ancho={1100}>
      <div className="jt-gr-dos jt-sec">
        <div>
          <section className="jt-card">
            <h2 className="jt-gr-h2">Qué resultados cuentan <Propuesta n={3} /> <Propuesta n={4} /></h2>
            <p className="jt-gr-sub">Los de la trivia diaria del {fechaCorta(t.periodo.inicio)} al {fechaCorta(t.periodo.fin)}. Lo que ya jugaste en esas fechas también cuenta: es tu misma partida, no se juega de nuevo. Lo de antes del {fechaCorta(t.periodo.inicio)} no cuenta.</p>
            <ul className="jt-gr-desafios">
              {mias.map((x) => <li key={x.fecha}><span>{fechaCorta(x.fecha)}</span>{x.aciertos === null ? <em>No jugaste</em> : <b>{x.aciertos} aciertos · {tiempoMes(x.decimas ?? 0)}</b>}</li>)}
              <li className="jt-gr-hoy"><span>Hoy, {fechaCorta(HOY)}</span><em>Todavía no jugaste</em></li>
              <li><span>Del {fechaCorta(sumarDias(HOY, 1))} al {fechaCorta(t.periodo.fin)}</span><em>{restantes} desafíos más</em></li>
            </ul>
            <p className="jt-gr-sub"><b>Entrás con {aciertos} aciertos en {jugadas.length} partidas:</b> hoy quedarías {puestoAlEntrar}.º de {g.integrantes + 1}.</p>
          </section>
          <section className="jt-card jt-sec">
            <h2 className="jt-gr-h2">Reglas</h2>
            <ul className="jt-gr-reglas">
              <li>Tu trivia diaria cuenta en el ranking general y en este torneo. Una sola partida por día.</li>
              <li>Más aciertos y, a igualdad, menos tiempo total, incluidas incorrectas y agotadas.</li>
              <li>Las partidas de invitado y el archivo no suman.</li>
              <li>Quien gana recibe la medalla del torneo, distinta del Don Tito de Oro.</li>
            </ul>
          </section>
        </div>
        <section className="jt-card">
          <h2 className="jt-gr-h2">{t.nombre}</h2>
          <dl className="jt-gr-dl">
            <div><dt>Juego</dt><dd>{NOMBRE_JUEGO.trivia}</dd></div>
            <div><dt>Fechas</dt><dd>{textoPeriodo(t.periodo)}</dd></div>
            <div><dt>Campeón <Propuesta n={5} /></dt><dd>El {fechaCorta(definitivoDesde(t.periodo))} a las 00:00, después de 24 h de revisión.</dd></div>
            <div><dt>Qué ven los demás</dt><dd>Tu nombre y tu avatar del perfil, y tus aciertos, tiempo y partidas del torneo. Nunca tus respuestas ni tu correo.</dd></div>
            <div><dt>Tus grupos</dt><dd>Vas a estar en {pertenencia + 1} de {LIMITES.pertenencia}.</dd></div>
          </dl>
          <div className="jt-gr-pila">
            <button className="jt-btn jt-btn-yump jt-btn-full" onClick={onEntrar}>Entrar al torneo</button>
            <Link className="jt-btn jt-btn-sec jt-btn-full" href="/jugar/trivia">Ahora no</Link>
          </div>
        </section>
      </div>
    </Envoltura></>);
}

// ---------------------------------------------------------------- 7. Torneo
function Torneo({ t }: { t: TorneoProto }) {
  const g = grupoDe(t.grupo);
  const filas = clasificar(t.totales);
  const yo = filas.find((f) => f.yo);
  const dia = diaDelTorneo(t.periodo, HOY);
  const c = campeones(filas);
  return (<>
    <Cabecera migas={[`#grupo/${g.id}`, g.nombre]} kicker={`Torneo · ${NOMBRE_JUEGO.trivia}`} titulo={t.nombre} bajada={`${g.icono} ${g.nombre} · ${textoPeriodo(t.periodo)}`} ilus="ninguna" />
    <Envoltura ancho={1100}>
      <nav className="jt-gr-chips jt-sec" aria-label="Estados del torneo (prototipo)">
        {(["pendiente", "activo", "en_revision", "terminado"] as EstadoTorneo[]).map((e) => <a key={e} className="jt-pill" href={`#torneo/${e}`} aria-current={t.estado === e ? "true" : undefined}>{ESTADO_TXT[e]}</a>)}
      </nav>
      {t.estado === "pendiente" && (<section className="jt-card jt-sec jt-gr-estado-card">
        <div className="jt-gr-torneo-cab"><JuegoChip /><EstadoChip e="pendiente" /></div>
        <h2 className="jt-gr-h2">Empieza el {fechaCorta(t.periodo.inicio)} a las 00:00</h2>
        <p className="jt-gr-sub">Faltan {diasEntre(HOY, t.periodo.inicio)} días. Cuentan los desafíos de {nombreMes(t.periodo)}, del 1 al {t.periodo.dias}. Hasta entonces no hay tabla: lo que juegues antes no suma.</p>
        <div className="jt-fila-btn"><a className="jt-btn jt-btn-yump" href={`#compartir/${t.id}`}>Invitar a más gente</a></div>
      </section>)}
      {t.estado === "activo" && dia && (<section className="jt-card jt-sec jt-gr-estado-card">
        <div className="jt-gr-torneo-cab"><JuegoChip /><EstadoChip e="activo" /></div>
        <Progreso dia={dia} total={t.periodo.dias} />
        <p className="jt-gr-sub">Termina el {fechaCorta(t.periodo.fin)} a las 23:59. La trivia de hoy cuenta acá y en el ranking general: se juega una sola vez.</p>
        <div className="jt-fila-btn"><Link className="jt-btn jt-btn-yump" href="/jugar/trivia">Jugar el desafío de hoy</Link><a className="jt-btn jt-btn-sec" href={`#compartir/${t.id}`}>Invitar</a></div>
      </section>)}
      {t.estado === "en_revision" && <div className="jt-aviso jt-sec">En revisión hasta el {fechaCorta(definitivoDesde(t.periodo))} a las 00:00: terminan las partidas del último día y una pregunta todavía puede anularse y mover la tabla. El campeón se anuncia al cerrar. <Propuesta n={5} /></div>}
      {t.estado === "terminado" && <BannerCampeon t={t} c={c} />}

      {t.estado === "pendiente" ? (
        <section className="jt-card jt-sec"><h2 className="jt-gr-h2">Juegan {filas.length} integrantes</h2>
          <ul className="jt-gr-personas">{filas.map((f) => <li key={f.id}><img src={avatarSrc(f.avatar)} alt="" width={30} height={30} /><span>{f.nombre}{f.yo ? " (vos)" : ""}</span></li>)}</ul></section>
      ) : (<>
        <Dias t={t} />
        <div className="jt-rank-top jt-sec">
          <PodioTorneo filas={filas} terminado={t.estado === "terminado"} icono={g.icono} />
          <section className="jt-card jt-tabla-card"><table className="jt-tabla"><caption className="sr">Clasificación del torneo {t.nombre}</caption>
            <thead><tr><th>#</th><th>Jugador</th><th className="jt-num">Aciertos</th><th className="jt-num">Tiempo</th><th className="jt-num" title="Partidas jugadas">Part.</th></tr></thead>
            <tbody>{filas.map((f) => <Fila key={f.id} f={f} />)}</tbody></table></section>
        </div>
        <ReglasTorneo />
        {yo && (yo.pos
          ? <div className="jt-mi-pos" role="status"><img src={avatarSrc(yo.avatar)} alt="" /><span className="jt-t">Tu puesto<small>{yo.aciertos} aciertos · {tiempoMes(yo.decimas)}</small></span><b>#{yo.pos}</b></div>
          : <p className="jt-aviso jt-sec">Todavía no jugaste ningún desafío de este torneo.</p>)}
      </>)}
    </Envoltura></>);
}

function Fila({ f }: { f: FilaTorneo }) {
  const clase = f.yo ? "jt-yo" : f.pos && f.pos <= 3 ? `jt-o${f.pos}` : "";
  return (<tr className={f.yo ? "jt-yo" : f.pos === null ? "jt-gr-sinpuesto" : ""}>
    <td className="jt-pos">{f.pos ? <><PosC n={f.pos} clase={clase} />{f.empate && <abbr className="jt-empate-m" title="Empate exacto">=</abbr>}</> : <span className="jt-gr-guion" aria-label="Sin puesto">–</span>}</td>
    <td><span className="jt-quien"><img src={avatarSrc(f.avatar)} alt="" width={30} height={30} /><span>{f.nombre}{f.yo ? " (vos)" : ""}</span></span></td>
    <td className="jt-num">{f.pos ? f.aciertos : "–"}</td>
    <td className="jt-num">{f.pos ? tiempoMes(f.decimas) : "–"}</td>
    <td className="jt-num">{f.partidas}</td>
  </tr>);
}

/** Podio del torneo: la llamita del líder provisional mientras se juega o se revisa; al
 *  terminar, la MEDALLA plateada del torneo (nunca el trofeo dorado del Don Tito de Oro). */
function PodioTorneo({ filas, terminado, icono }: { filas: FilaTorneo[]; terminado: boolean; icono: string }) {
  const top = filas.filter((f) => f.pos !== null).slice(0, 3);
  const orden = [top[1], top[0], top[2]].filter(Boolean).map((f) => ({ f, lugar: top.indexOf(f) + 1 }));
  if (!orden.length) return null;
  return (<section className="jt-podio-card" aria-label="Podio">
    <span className="jt-kicker">{terminado ? "Podio final" : "Así va el torneo"}</span>
    <div className="jt-podio">{orden.map(({ f, lugar }) => (
      <div key={f.id} className={`jt-escalon jt-p${lugar}`}>
        <div className="jt-gr-av-medalla"><AvatarConTrofeo avatar={f.avatar} trofeo={false} lider={!terminado && f.pos === 1} />{terminado && f.pos === 1 && <Medalla icono={icono} enAvatar />}</div>
        <div className="jt-nom">{f.nombre}</div><div className="jt-pts">{f.aciertos} aciertos</div>
        {f.pos === 1 && <div className="jt-lider-txt">{terminado ? "Campeón del torneo" : "Líder provisional"}</div>}
        <div className="jt-bloque">{f.pos}</div></div>))}</div>
  </section>);
}

function Dias({ t }: { t: TorneoProto }) {
  const n = Math.min(t.periodo.dias, 15);
  const dias = Array.from({ length: n }, (_, i) => sumarDias(t.periodo.inicio, i));
  return (<section className="jt-sec" aria-label="Desafíos del torneo">
    <div className="jt-gr-dias">{dias.map((d) => <span key={d} className={d < HOY ? "jt-gr-d-pasado" : d === HOY ? "jt-gr-d-hoy" : ""} title={fechaCorta(d)}>{Number(d.slice(8))}</span>)}
      {t.periodo.dias > n && <span className="jt-gr-d-mas">+{t.periodo.dias - n}</span>}</div>
    <p className="jt-nota">Cuentan sólo estos desafíos (por su fecha), aunque la partida termine después de medianoche.</p>
  </section>);
}

function ReglasTorneo() {
  const [abierto, setAbierto] = useState(false);
  const panel = useId();
  return (<section className={`resenas jt-reglas${abierto ? " abierto" : ""}`}>
    <button type="button" className="resenas-cab" aria-expanded={abierto} aria-controls={panel} onClick={() => setAbierto((a) => !a)}>
      <span className="resenas-t">Cómo funciona el torneo</span>
      <svg className="resenas-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    {abierto && (<div id={panel} className="jt-reglas-cuerpo" role="region" aria-label="Cómo funciona el torneo"><ul>
      <li><b>Qué cuenta:</b> la trivia diaria de las fechas del torneo; la misma partida suma en el ranking general. Nada del acumulado del mes.</li>
      <li><b>Orden:</b> más aciertos; a igualdad, menos tiempo total (incluye incorrectas y agotadas).</li>
      <li><b>Empates:</b> «=» marca un empate exacto: comparten puesto y, si es el primero, la medalla.</li>
      <li><b>Sin puesto:</b> quien todavía no jugó ningún desafío del torneo aparece al final.</li>
      <li><b>Cierre:</b> 24 h de revisión después del último día; recién ahí hay campeón.</li>
      <li><b>No suman:</b> invitados y archivo.</li>
    </ul></div>)}
  </section>);
}

// ---------------------------------------------------------------- 8. Campeón e historial
function Medalla({ icono, chica = false, enAvatar = false }: { icono: string; chica?: boolean; enAvatar?: boolean }) {
  return <span className={`jt-gr-medalla${chica ? " jt-gr-medalla-ch" : ""}${enAvatar ? " jt-gr-medalla-av" : ""}`} role="img" aria-label="Medalla del torneo"><span aria-hidden="true">{icono}</span></span>;
}

function BannerCampeon({ t, c }: { t: TorneoProto; c: FilaTorneo[] }) {
  const g = grupoDe(t.grupo);
  if (!c.length) return <div className="jt-aviso jt-sec">«{t.nombre}» terminó sin campeón: hace falta que jueguen al menos dos integrantes. <Propuesta n={5} /></div>;
  return (<section className="jt-gr-campeon jt-sec">
    <Medalla icono={g.icono} />
    <div><span className="jt-kicker">Campeón del torneo</span>
      <h2>{c.map((x) => x.nombre).join(" y ")}</h2>
      <p>{c[0].aciertos} aciertos · {tiempoMes(c[0].decimas)} · {t.nombre}</p></div>
    <a className="jt-btn jt-btn-sec jt-btn-ch" href={`#campeon/${t.id}`}>Ver medalla e historial</a>
  </section>);
}

function Campeon({ t }: { t: TorneoProto }) {
  const g = grupoDe(t.grupo);
  const c = campeones(clasificar(t.totales));
  const mes = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][Number(t.periodo.fin.slice(5, 7)) - 1];
  const historial = torneosDe(g.id).filter((x) => x.estado === "terminado");
  return (<>
    <Cabecera migas={[`#grupo/${g.id}`, g.nombre]} kicker={`${g.icono} ${g.nombre}`} titulo="Campeones" bajada="La medalla del torneo es del grupo. El Don Tito de Oro es del ranking general del mes." ilus="ninguna" />
    <Envoltura ancho={1100}>
      <div className="jt-gr-dos jt-sec">
        <section className="jt-card jt-gr-celebra">
          <Medalla icono={g.icono} />
          <span className="jt-kicker">{t.nombre} · {fechaLarga(t.periodo.inicio)} al {fechaLarga(t.periodo.fin)}</span>
          {c.length ? <><h2>{c.map((x) => x.nombre).join(" y ")}</h2><p className="jt-gr-sub">{c[0].aciertos} aciertos · {tiempoMes(c[0].decimas)} · {c[0].partidas} partidas</p></>
            : <><h2>Sin campeón</h2><p className="jt-gr-sub">Jugó una sola persona: hacen falta al menos dos.</p></>}
          <div className="jt-gr-insignias">
            <span className="jt-gr-insignia"><span aria-hidden="true">{g.icono}</span>Campeón · {t.nombre} · {mes[0].toUpperCase()}{mes.slice(1)} {t.periodo.fin.slice(0, 4)}</span>
          </div>
          <p className="jt-nota">Así se vería en el perfil de quien ganó: plateada, con el ícono y el nombre del torneo. La insignia dorada sigue siendo sólo del Don Tito de Oro.</p>
        </section>
        <section>
          <h2 className="jt-gr-h2">Historial de «{g.nombre}»</h2>
          <Historial ts={historial} />
          <p className="jt-nota">Los torneos terminados conservan su tabla final aunque alguien salga del grupo. Una cuenta eliminada aparece como «Cuenta eliminada».</p>
        </section>
      </div>
    </Envoltura></>);
}

// ---------------------------------------------------------------- 9. Administración
function Admin({ g, avisar }: { g: GrupoProto; avisar: (s: string) => void }) {
  const [nombre, setNombre] = useState(g.nombre);
  const [abiertas, setAbiertas] = useState(g.inscripcionAbierta);
  const [renovar, setRenovar] = useState(false);
  const [quitar, setQuitar] = useState<string | null>(null);
  const [nuevoAdmin, setNuevoAdmin] = useState("");
  const [cancelar, setCancelar] = useState(false);
  const idNombre = useId();
  const otros = g.integrantes.filter((i) => !i.yo);
  const pendiente = torneosDe(g.id).find((x) => x.estado === "pendiente");
  return (<>
    <Cabecera migas={[`#grupo/${g.id}`, g.nombre]} kicker={`${g.icono} ${g.nombre}`} titulo="Administrar grupo" bajada="Sólo lo ve quien administra." ilus="ninguna" />
    <Envoltura ancho={1100}>
      <div className="jt-gr-dos jt-sec">
        <div>
          <section className="jt-card">
            <div className="jt-gr-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Nombre del grupo</label>
              <input id={idNombre} maxLength={LIMITES.nombre} value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
            <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => avisar("Nombre guardado (simulado)")}>Guardar nombre</button></div>
          </section>
          <section className="jt-card jt-sec">
            <h2 className="jt-gr-h2">Invitación</h2>
            <div className="jt-gr-enlace"><code>{urlInvitacion(g.token)}</code></div>
            <label className="jt-gr-switch"><input type="checkbox" checked={abiertas} onChange={(e) => setAbiertas(e.target.checked)} /><span>Inscripciones {abiertas ? "abiertas" : "cerradas"}</span></label>
            {renovar ? (<div className="jt-aviso jt-gr-confirma"><p><b>¿Renovar el enlace?</b> El actual deja de funcionar, también en los mensajes ya enviados. Quienes ya están en el grupo no se ven afectados.</p>
              <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => { setRenovar(false); avisar("Enlace renovado (simulado)"); }}>Renovar</button><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setRenovar(false)}>Cancelar</button></div></div>)
              : <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setRenovar(true)}>Renovar enlace</button></div>}
          </section>
          <section className="jt-card jt-sec">
            <h2 className="jt-gr-h2">Torneos <Propuesta n={7} /></h2>
            <p className="jt-gr-sub">Un torneo por vez: el próximo se puede programar para que empiece cuando termine el actual.</p>
            <div className="jt-fila-btn"><a className="jt-btn jt-btn-yump jt-btn-ch" href={`#crear-torneo/${g.id}`}>Programar el próximo</a></div>
            {pendiente && (cancelar ? (<div className="jt-aviso jt-gr-confirma"><p><b>¿Cancelar «{pendiente.nombre}»?</b> Todavía no empezó, así que no hay resultados.</p>
              <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => { setCancelar(false); avisar("Torneo cancelado (simulado)"); }}>Cancelar torneo</button><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setCancelar(false)}>Volver</button></div></div>)
              : <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setCancelar(true)}>Cancelar el torneo programado</button></div>)}
            <p className="jt-nota">Un torneo en juego no se cancela ni cambia de fechas.</p>
          </section>
        </div>
        <div>
          <section className="jt-card">
            <h2 className="jt-gr-h2">Integrantes · {g.integrantes.length} de {LIMITES.integrantes} <Propuesta n={6} /></h2>
            <ul className="jt-gr-personas">{g.integrantes.map((i) => (<li key={i.id}><img src={avatarSrc(i.avatar)} alt="" width={30} height={30} /><span>{i.nombre}{i.yo ? " (vos)" : ""}</span>
              {i.yo ? <span className="jt-pill">Administra</span> : <button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setQuitar(i.id)}>Quitar</button>}</li>))}</ul>
            {quitar && (() => { const q = g.integrantes.find((x) => x.id === quitar); return (<div className="jt-aviso jt-gr-confirma" role="alert"><p><b>¿Quitar a {q?.nombre}?</b> Sale de la clasificación del torneo en curso y no puede volver a entrar con el enlace hasta que lo desbloquees. Sus resultados siguen en el ranking general y en los torneos terminados.</p>
              <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => { setQuitar(null); avisar(`Quitaste a ${q?.nombre} (simulado)`); }}>Quitar</button><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setQuitar(null)}>Cancelar</button></div></div>); })()}
          </section>
          <section className="jt-card jt-sec">
            <h2 className="jt-gr-h2">No pueden volver a entrar</h2>
            {g.bloqueados.length ? <ul className="jt-gr-personas">{g.bloqueados.map((i) => <li key={i.id}><img src={avatarSrc(i.avatar)} alt="" width={30} height={30} /><span>{i.nombre}</span><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => avisar(`${i.nombre} puede volver a entrar (simulado)`)}>Desbloquear</button></li>)}</ul>
              : <p className="jt-gr-sub">Nadie.</p>}
          </section>
          <section className="jt-card jt-sec">
            <h2 className="jt-gr-h2">Transferir la administración</h2>
            <div className="jt-gr-campo" style={{ marginTop: 0 }}><select aria-label="Nuevo administrador" value={nuevoAdmin} onChange={(e) => setNuevoAdmin(e.target.value)}>
              <option value="">Elegí a alguien del grupo</option>{otros.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}</select></div>
            <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" disabled={!nuevoAdmin} onClick={() => avisar(`Ahora administra ${otros.find((i) => i.id === nuevoAdmin)?.nombre} (simulado)`)}>Transferir</button></div>
            <p className="jt-nota">Para salir del grupo, primero transferí la administración. Seguís como integrante.</p>
            <button className="jt-btn jt-btn-sec jt-btn-ch" disabled title="Primero transferí la administración">Salir del grupo</button>
          </section>
          <div className="jt-aviso jt-sec">Si quien administra elimina su cuenta, la administración pasa a quien esté hace más tiempo en el grupo. Un grupo sin integrantes se elimina.</div>
        </div>
      </div>
    </Envoltura></>);
}

