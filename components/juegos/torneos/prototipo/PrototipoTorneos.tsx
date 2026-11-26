"use client";
// «Yump Play» · etapa 3 · PROTOTIPO NAVEGABLE de torneos privados de Trivia Yump.
//
// Diseño vigente (dueño, 26/11 noche): se crea directamente un TORNEO y se invita a
// ESE torneo. No hay grupos, ni como paso implícito. Entrar a un torneo no inscribe
// en ningún otro.
//
// 🔴 NO ES PRODUCTO. Datos ficticios (./datos.ts), nada se lee ni se escribe en la
// base, y las reglas de fechas, inscripción, cierre, administración y límites son
// las RECOMENDACIONES pendientes de docs/YUMP-PLAY-ETAPA3.md §3 (marcadas con
// «Propuesta N» en pantalla). Lo monta `/revision-local/torneos`, que responde 404
// en un build de producción y no viaja en el artefacto Android.
//
// LO ÚNICO REAL: «Enviar por WhatsApp» abre de verdad `wa.me` con el mensaje (salvo
// que la barra simule un bloqueo), y el destino después de iniciar sesión se guarda
// en `sessionStorage` y se valida con la misma función que usaría `/cuenta`.
//
// Reutiliza el diseño aprobado de la trivia: cabecera con fondo, subnavegación,
// tarjetas oscuras, tabla y posiciones circulares, podio con la llamita del líder
// provisional y la barra «Tu puesto». El reconocimiento del torneo es una MEDALLA
// PLATEADA: nunca el trofeo dorado, que es del Don Tito de Oro (campeonato general).
//
// Navegación por `#pantalla/argumento`: cada pantalla tiene su enlace y «Atrás» funciona.
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { ES_NATIVO } from "@/lib/plataforma";
import { tiempoMes } from "@/lib/trivia/ranking-nucleo";
import { esCancelacion } from "@/lib/compartir-accion";
import {
  LIMITES, NOMBRE_JUEGO, abrirWhatsapp, campeones, clasificar, definitivoDesde, destinoTrasLogin, diaDelTorneo, diasEntre,
  fechaCorta, fechaLarga, iniciosPosibles, mensajeComoTexto, mensajeInvitacionTorneo, nombreMes, periodoTorneo, puedeCrear,
  rutaInvitacion, sumarDias, textoPeriodo, urlInvitacion,
  type Duracion, type EstadoTorneo, type FilaTorneo, type Periodo, type ResultadoWhatsapp,
} from "@/lib/torneos/torneo-nucleo";
import type { MensajeCompartir } from "@/lib/compartir";
import { AvatarConTrofeo, PosC, avatarSrc } from "@/components/juegos/trivia/RankingPiezas";
import { HOY, ID_INVITACION, MIAS_INVITACION, TORNEOS, TORNEO_POR_ESTADO, YO, sinMi, torneo, type TorneoProto } from "./datos";

type Pantalla = "mis-torneos" | "crear" | "torneo" | "invitacion" | "login" | "confirmar" | "campeon" | "admin";
interface Ruta { p: Pantalla; arg: string }
type ModoWa = "real" | "bloqueado";

const INDICE: [string, string][] = [
  ["mis-torneos", "1. Mis torneos"],
  ["crear", "2-3. Crear torneo: nombre, duración e inicio"],
  ["torneo/semana-cine", "4-5. Torneo que organizás → Enviar por WhatsApp"],
  ["invitacion/sin-sesion", "6. Abrir la invitación sin sesión → iniciar sesión"],
  ["confirmar", "6b. Confirmar participación en ese torneo"],
  ["torneo/pendiente", "Torneo programado"],
  ["torneo/maraton", "Torneo en juego (participás) · tu puesto"],
  ["torneo/en_revision", "Torneo en revisión"],
  ["torneo/terminado", "Torneo terminado"],
  ["campeon/semana-terror", "Campeón y tus torneos terminados"],
  ["admin/semana-cine", "Administrar el torneo"],
  ["invitacion/renovado", "Invitación: estados del enlace"],
];
const VALIDAS: Pantalla[] = ["mis-torneos", "crear", "torneo", "invitacion", "login", "confirmar", "campeon", "admin"];

function leerRuta(): Ruta {
  const h = typeof location === "undefined" ? "" : decodeURIComponent(location.hash.replace(/^#/, ""));
  const [p, ...resto] = h.split("/");
  return { p: (VALIDAS as string[]).includes(p) ? (p as Pantalla) : "mis-torneos", arg: resto.join("/") };
}
const ir = (destino: string) => { location.hash = destino; };

// Lo que `/cuenta?volver=` guardaría en la sesión del navegador (simulado con la misma clave
// y la misma validación que tendría el producto).
const CLAVE_VOLVER = "yump:volver-invitacion";
const CLAVE_NUEVO = "yump:proto-torneo-nuevo";
const leerSesion = (k: string): string | null => { try { return sessionStorage.getItem(k); } catch { return null; } };
const escribirSesion = (k: string, v: string | null) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

const ESTADO_TXT: Record<EstadoTorneo, string> = { pendiente: "Programado", activo: "En juego", en_revision: "En revisión", terminado: "Terminado" };
const DURACION_TXT: Record<Duracion, string> = { semana: "Una semana", quincena: "Medio mes", mes: "Un mes completo" };

/** Marca de lo que depende de una decisión pendiente (docs/YUMP-PLAY-ETAPA3.md §3). */
function Propuesta({ n }: { n: number }) {
  return <span className="jt-to-prop" title={`Recomendación pendiente de aprobación: decisión ${n}`}>Propuesta {n}</span>;
}

const soyOrganizador = (x: TorneoProto) => !!x.organizador.yo;
const participo = (x: TorneoProto) => x.totales.some((j) => j.yo);
const sinTerminar = (x: TorneoProto) => x.estado !== "terminado";

export default function PrototipoTorneos() {
  const [ruta, setRuta] = useState<Ruta>({ p: "mis-torneos", arg: "" });
  const [sesion, setSesion] = useState(true);
  const [entre, setEntre] = useState(false);
  const [nuevo, setNuevo] = useState<TorneoProto | null>(null);
  const [modoWa, setModoWa] = useState<ModoWa>("real");
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    const leer = () => { setRuta(leerRuta()); window.scrollTo(0, 0); };
    leer();
    const n = leerSesion(CLAVE_NUEVO);
    if (n) { try { setNuevo(JSON.parse(n) as TorneoProto); } catch { /* ignorar */ } }
    window.addEventListener("hashchange", leer);
    return () => window.removeEventListener("hashchange", leer);
  }, []);
  // El recorrido 6 empieza siempre sin sesión, como quien abre el enlace por primera vez.
  useEffect(() => { if (ruta.p === "invitacion" && ruta.arg === "sin-sesion") { setSesion(false); setEntre(false); } }, [ruta]);
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), 3600);
    return () => clearTimeout(id);
  }, [aviso]);

  // «Maratón de noviembre» es el torneo de la invitación: hasta confirmar, no participás.
  const lista: TorneoProto[] = [...(nuevo ? [nuevo] : []), ...TORNEOS.map((x) => (x.id === ID_INVITACION && !entre ? sinMi(x) : x))];
  const porId = (id: string) => lista.find((x) => x.id === id) ?? lista.find((x) => x.id === TORNEO_POR_ESTADO[id as EstadoTorneo]) ?? lista[0];

  let cuerpo: React.ReactNode;
  switch (ruta.p) {
    case "crear": cuerpo = <CrearTorneo lista={lista} onCrear={(x) => { setNuevo(x); escribirSesion(CLAVE_NUEVO, JSON.stringify(x)); setAviso(`Creaste «${x.nombre}»`); ir(`torneo/${x.id}`); }} />; break;
    case "torneo": cuerpo = <Torneo t={porId(ruta.arg)} recien={ruta.arg === "nuevo"} modoWa={modoWa} avisar={setAviso} />; break;
    case "invitacion": cuerpo = <Invitacion estado={!ruta.arg || ruta.arg === "sin-sesion" ? "ok" : ruta.arg} sesion={sesion} t={porId(ID_INVITACION)} />; break;
    case "login": cuerpo = <LoginSimulado onEntrar={() => {
      setSesion(true);
      const destino = destinoTrasLogin(leerSesion(CLAVE_VOLVER));
      escribirSesion(CLAVE_VOLVER, null);
      // Simulación: la única ruta interna de invitación del prototipo es la confirmación.
      ir(destino ? "confirmar" : "mis-torneos");
    }} />; break;
    case "confirmar": cuerpo = !sesion ? <Invitacion estado="ok" sesion={false} t={porId(ID_INVITACION)} />
      : entre ? <Invitacion estado="ya-estas" sesion t={porId(ID_INVITACION)} />
      : <Confirmar t={porId(ID_INVITACION)} lista={lista} onEntrar={() => { setEntre(true); setAviso("Entraste a «Maratón de noviembre»"); ir(`torneo/${ID_INVITACION}`); }} />; break;
    case "campeon": cuerpo = <Campeon t={porId(ruta.arg || "semana-terror")} lista={lista} />; break;
    case "admin": cuerpo = <Admin t={porId(ruta.arg)} modoWa={modoWa} avisar={setAviso} />; break;
    default: cuerpo = <MisTorneos sesion={sesion} lista={lista} />;
  }

  return (<div className="jt">
    <BarraPrototipo ruta={ruta} sesion={sesion} setSesion={setSesion} modoWa={modoWa} setModoWa={setModoWa} />
    {cuerpo}
    {aviso && <div className="jt-to-toast" role="status">{aviso}</div>}
  </div>);
}

// ---------------------------------------------------------------- Marco
function BarraPrototipo({ ruta, sesion, setSesion, modoWa, setModoWa }: { ruta: Ruta; sesion: boolean; setSesion: (s: boolean) => void; modoWa: ModoWa; setModoWa: (m: ModoWa) => void }) {
  const actual = `${ruta.p}${ruta.arg ? `/${ruta.arg}` : ""}`;
  return (<div className="jt-to-barra" role="region" aria-label="Controles del prototipo">
    <span className="jt-to-barra-t"><b>Prototipo</b> · datos ficticios · nada se guarda · hoy es jue 26/11</span>
    <label className="jt-to-barra-sel">Pantalla
      <select value={INDICE.some(([h]) => h === actual) ? actual : ""} onChange={(e) => ir(e.target.value)}>
        {!INDICE.some(([h]) => h === actual) && <option value="">—</option>}
        {INDICE.map(([h, t]) => <option key={h} value={h}>{t}</option>)}
      </select></label>
    <label className="jt-to-barra-sel">WhatsApp
      <select value={modoWa} onChange={(e) => setModoWa(e.target.value as ModoWa)}>
        <option value="real">Abrir de verdad (wa.me)</option>
        <option value="bloqueado">Simular bloqueo</option>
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
      {ilus !== "ninguna" && <img className="jt-cab-ilus jt-to-cab-tito" src={ilus === "telefono" ? "/juegos/trivia/tito-telefono.webp" : "/juegos/trivia/tito-claqueta.webp"} alt="" />}
    </div></header>);
}

/** La subnavegación de Trivia Yump con la sección nueva «Mis torneos» (sólo en el prototipo). */
function Subnav() {
  const items: [string, string][] = [["/jugar/trivia", "Desafío de hoy"], ["/jugar/trivia/ranking", "Ranking del mes"], ["/jugar/trivia/premio", "Don Tito de Oro"], ["/jugar/trivia/vitrina", "Vitrina"], ["/jugar/trivia/archivo", "Archivo"]];
  return (<nav className="jt-subnav" aria-label="Secciones de Trivia Yump">
    {items.slice(0, 2).map(([h, t]) => <Link key={h} href={h}>{t}</Link>)}
    <a href="#mis-torneos" aria-current="page">Mis torneos</a>
    {items.slice(2).map(([h, t]) => <Link key={h} href={h}>{t}</Link>)}
  </nav>);
}

function Envoltura({ children, ancho = 720 }: { children: React.ReactNode; ancho?: number }) {
  return <div className="jt-wrap jt-to-wrap" style={{ maxWidth: ancho }}>{children}</div>;
}

function JuegoChip() {
  return <span className="jt-pill jt-to-juego">🎬 {NOMBRE_JUEGO.trivia}</span>;
}
function EstadoChip({ e }: { e: EstadoTorneo }) {
  return <span className={`jt-pill jt-to-estado jt-to-e-${e}`}>{ESTADO_TXT[e]}</span>;
}
function Progreso({ dia, total }: { dia: number; total: number }) {
  return (<div className="jt-to-prog" role="progressbar" aria-label="Avance del torneo" aria-valuemin={1} aria-valuemax={total} aria-valuenow={dia}>
    <span style={{ width: `${(dia / total) * 100}%` }} /><b>Día {dia} de {total}</b></div>);
}
function quienOrganiza(x: TorneoProto) {
  return soyOrganizador(x) ? "Organizás vos" : `Organiza ${x.organizador.nombre}`;
}

// ---------------------------------------------------------------- 1. Mis torneos
function lineaTorneo(x: TorneoProto): string {
  const filas = clasificar(x.totales);
  const yo = filas.find((f) => f.yo);
  if (x.estado === "pendiente") return `Empieza el ${fechaCorta(x.periodo.inicio)} · ${x.totales.length} anotados`;
  if (x.estado === "terminado") {
    const c = campeones(filas);
    return c.length === 0 ? "Terminó sin campeón" : `${c.length === 1 ? "Campeón" : "Campeones"}: ${c.map((f) => f.nombre).join(" y ")}`;
  }
  const base = x.estado === "en_revision" ? `En revisión · campeón el ${fechaCorta(definitivoDesde(x.periodo))}` : `Día ${diaDelTorneo(x.periodo, HOY)} de ${x.periodo.dias}`;
  return yo?.pos ? `${base} · vas ${yo.pos}.º de ${filas.length}` : `${base} · todavía no jugaste`;
}

function FilaMisTorneos({ x }: { x: TorneoProto }) {
  const yo = clasificar(x.totales).find((f) => f.yo);
  return (<a className="jt-to-fila" href={`#torneo/${x.id}`}>
    <span className="jt-to-info">
      <span className="jt-to-torneo-cab"><JuegoChip /><EstadoChip e={x.estado} /></span>
      <b>{x.nombre}</b>
      <small>{DURACION_TXT[x.duracion]} · {textoPeriodo(x.periodo)}</small>
      <small className="jt-to-linea">{lineaTorneo(x)}</small>
      <span className="jt-to-ver">{x.estado === "pendiente" ? "Ver torneo ›" : "Ver clasificación ›"}</span>
    </span>
    {yo?.pos && x.estado !== "pendiente" && <span className={`jt-to-lugar${yo.pos === 1 ? " jt-to-oro" : ""}`}><b>{yo.pos}.º</b><small>tu puesto</small></span>}
  </a>);
}

function MisTorneos({ sesion, lista }: { sesion: boolean; lista: TorneoProto[] }) {
  const mios = lista.filter((x) => participo(x));
  const organizo = mios.filter(soyOrganizador);
  const participoEn = mios.filter((x) => !soyOrganizador(x));
  const orgSinTerminar = organizo.filter(sinTerminar).length;
  const partSinTerminar = mios.filter(sinTerminar).length;
  const puede = puedeCrear(orgSinTerminar, partSinTerminar);
  const orden = (a: TorneoProto, b: TorneoProto) => Number(a.estado === "terminado") - Number(b.estado === "terminado") || (a.periodo.inicio < b.periodo.inicio ? 1 : -1);
  return (<>
    <Cabecera migas={["/jugar/trivia", "Trivia Yump"]} kicker="Trivia Yump" titulo="Mis torneos" bajada="Torneos privados con la misma trivia diaria: armá uno e invitá por WhatsApp." />
    <Subnav />
    <Envoltura ancho={1100}>
      {!sesion ? (
        <section className="jt-card jt-to-vacio jt-sec">
          <img src="/juegos/trivia/tito-telefono.webp" alt="" />
          <h2>Para competir necesitás una cuenta</h2>
          <p>Armá un torneo e invitá a quien quieras. Tu trivia diaria cuenta en el ranking general y en tus torneos, sin jugar de nuevo.</p>
          <div className="jt-fila-btn" style={{ justifyContent: "center" }}><a className="jt-btn jt-btn-yump" href="#login">Iniciar sesión</a></div>
        </section>
      ) : (
        <div className="jt-to-dos jt-sec">
          <div>
            <div className="jt-fila-btn" style={{ marginTop: 0 }}>
              {puede ? <a className="jt-btn jt-btn-yump" href="#crear">+ Crear torneo</a>
                : <button className="jt-btn jt-btn-yump" disabled>+ Crear torneo</button>}
            </div>
            {!puede && <p className="jt-nota">Ya organizás {LIMITES.organizados} torneos sin terminar. Vas a poder crear otro cuando termine alguno. <Propuesta n={6} /></p>}
            <section className="jt-sec" aria-labelledby="h-org">
              <h2 className="jt-to-h2" id="h-org">Organizás</h2>
              {organizo.length ? <div className="jt-to-lista">{organizo.sort(orden).map((x) => <FilaMisTorneos key={x.id} x={x} />)}</div>
                : <p className="jt-to-sub">Todavía no armaste ninguno.</p>}
            </section>
            <section className="jt-sec" aria-labelledby="h-part">
              <h2 className="jt-to-h2" id="h-part">Participás</h2>
              {participoEn.length ? <div className="jt-to-lista">{participoEn.sort(orden).map((x) => <FilaMisTorneos key={x.id} x={x} />)}</div>
                : <p className="jt-to-sub">Cuando aceptes una invitación, el torneo aparece acá.</p>}
            </section>
            <div className="jt-to-limites"><span className="jt-pill">Organizás {orgSinTerminar} de {LIMITES.organizados} sin terminar</span><span className="jt-pill">Participás en {partSinTerminar} de {LIMITES.participaciones} sin terminar</span><Propuesta n={6} /></div>
            <div className="jt-fila-btn"><a className="jt-btn jt-btn-sec jt-btn-ch" href="#invitacion/ok">Simular una invitación recibida</a></div>
          </div>
          <section className="jt-card">
            <h2 className="jt-to-h2">¿Cómo funcionan?</h2>
            <ul className="jt-to-reglas">
              <li>Creás un <b>torneo</b> de una semana, medio mes o un mes completo y lo mandás por WhatsApp.</li>
              <li>Quien abre el enlace entra a <b>ese torneo</b>. No queda anotado en otros.</li>
              <li>Jugás <b>una sola trivia por día</b>: el mismo resultado cuenta en el ranking general y en tus torneos.</li>
              <li>Gana quien tiene más aciertos y, a igualdad, menos tiempo total, incluidas incorrectas y agotadas.</li>
              <li>Hace falta una cuenta. Las partidas de invitado y el archivo no suman.</li>
              <li>Se ven tu nombre y tu avatar del perfil.</li>
              <li>Quien gana recibe la <b>medalla del torneo</b>. El Don Tito de Oro es sólo del ranking general del mes.</li>
              <li>Sin chat ni imágenes subidas.</li>
            </ul>
          </section>
        </div>)}
    </Envoltura></>);
}

// ---------------------------------------------------------------- 2-3. Crear torneo
function CrearTorneo({ lista, onCrear }: { lista: TorneoProto[]; onCrear: (x: TorneoProto) => void }) {
  const opciones = iniciosPosibles(HOY);
  const [nombre, setNombre] = useState("");
  const [duracion, setDuracion] = useState<Duracion>("semana");
  const [inicio, setInicio] = useState(opciones[0]);
  const idNombre = useId();
  const idInicio = useId();
  const p: Periodo = periodoTorneo(duracion, HOY, inicio);
  const mes = periodoTorneo("mes", HOY);
  const limpio = nombre.trim();
  const orgSinTerminar = lista.filter((x) => soyOrganizador(x) && sinTerminar(x)).length;
  const crear = () => onCrear({
    id: "nuevo", juego: "trivia", nombre: limpio, duracion, periodo: p, estado: "pendiente", organizador: YO,
    token: "Nw4kR8sT1vYb", inscripcionAbierta: true, totales: [{ id: "yo", nombre: YO.nombre, avatar: YO.avatar, aciertos: 0, decimas: 0, partidas: 0, yo: true }], bloqueados: [],
  });
  return (<>
    <Cabecera migas={["#mis-torneos", "Mis torneos"]} kicker={NOMBRE_JUEGO.trivia} titulo="Crear torneo" bajada="Nombre, duración y fecha de inicio. Las preguntas son las de la trivia diaria." ilus="claqueta" />
    <Envoltura ancho={1100}>
      <div className="jt-to-dos jt-sec">
        <form className="jt-card" onSubmit={(e) => { e.preventDefault(); if (limpio) crear(); }}>
          <div className="jt-to-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Nombre del torneo</label>
            <input id={idNombre} maxLength={LIMITES.nombre} value={nombre} placeholder="Ej.: Semana de cine" onChange={(e) => setNombre(e.target.value)} required />
            <small>{nombre.length} de {LIMITES.nombre} caracteres. Va en el mensaje de invitación.</small></div>
          <fieldset className="jt-to-campo"><legend>Duración</legend>
            <div className="jt-to-opciones">
              {(["semana", "quincena", "mes"] as Duracion[]).map((d) => (
                <label key={d} className="jt-to-opcion"><input type="radio" name="duracion" checked={duracion === d} onChange={() => setDuracion(d)} />
                  <span><b>{DURACION_TXT[d]}</b><small>{d === "semana" ? "7 días seguidos" : d === "quincena" ? "15 días seguidos" : `${nombreMes(mes)} · del 1 al ${mes.dias}`}</small></span></label>))}
            </div></fieldset>
          {duracion !== "mes" ? (
            <div className="jt-to-campo"><label htmlFor={idInicio}>Empieza <Propuesta n={2} /></label>
              <select id={idInicio} value={inicio} onChange={(e) => setInicio(e.target.value)}>
                {opciones.map((o, i) => <option key={o} value={o}>{fechaCorta(o)}{i === 0 ? " (mañana)" : ""}</option>)}
              </select>
              <small>A las 00:00 de un día siguiente, hasta 14 días adelante. Nunca el mismo día en que lo creás.</small></div>
          ) : <p className="jt-nota">Un mes completo va del 1 al último día del mes que viene. <Propuesta n={1} /></p>}
          <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" type="submit" disabled={!limpio}>Crear torneo</button><a className="jt-btn jt-btn-sec" href="#mis-torneos">Cancelar</a></div>
          <p className="jt-nota">Después de crearlo lo mandás por WhatsApp. Organizás {orgSinTerminar} de {LIMITES.organizados} torneos sin terminar. <Propuesta n={6} /></p>
        </form>
        <section className="jt-card jt-to-resumen" aria-live="polite">
          <span className="jt-kicker">Así queda</span>
          <h2 className="jt-to-h2">{limpio || "Tu torneo"}</h2>
          <JuegoChip />
          <dl className="jt-to-dl">
            <div><dt>Fechas</dt><dd>{textoPeriodo(p)}</dd></div>
            <div><dt>Qué cuenta</dt><dd>La trivia diaria del {fechaCorta(p.inicio)} al {fechaCorta(p.fin)}: {p.dias} desafíos como máximo. Lo jugado antes no suma, tampoco el acumulado del mes.</dd></div>
            <div><dt>Quién juega <Propuesta n={2} /></dt><dd>Vos y quienes entren con tu enlace, desde hoy hasta el {fechaCorta(p.fin)}. Hasta {LIMITES.participantes} participantes.</dd></div>
            <div><dt>Clasificación</dt><dd>Más aciertos y, a igualdad, menos tiempo total, incluidas incorrectas y agotadas.</dd></div>
            <div><dt>Campeón <Propuesta n={4} /></dt><dd>El {fechaCorta(definitivoDesde(p))} a las 00:00, después de 24 h de revisión. Recibe la medalla del torneo.</dd></div>
          </dl>
        </section>
      </div>
    </Envoltura></>);
}

// ---------------------------------------------------------------- 4-5. Invitar por WhatsApp
const IconoWa = () => (<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z" /></svg>);

async function compartirConOtraApp(m: MensajeCompartir): Promise<"ok" | "cancelado" | "no-disponible" | "error"> {
  const datos = { title: m.titulo, text: m.texto, url: m.url };
  try {
    if (ES_NATIVO) { const { Share } = await import("@capacitor/share"); await Share.share(datos); return "ok"; }
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") { await navigator.share(datos); return "ok"; }
    return "no-disponible";
  } catch (e) {
    return esCancelacion(e) ? "cancelado" : "error";
  }
}
const hayHojaDeCompartir = () => ES_NATIVO || (typeof navigator !== "undefined" && typeof navigator.share === "function");

function Invitar({ t, token, modoWa, avisar, titulo = "Invitá a tu gente" }: { t: TorneoProto; token?: string; modoWa: ModoWa; avisar: (s: string) => void; titulo?: string }) {
  const m = mensajeInvitacionTorneo(t.nombre, t.periodo.dias, urlInvitacion(token ?? t.token));
  const [resultado, setResultado] = useState<ResultadoWhatsapp | null>(null);
  const [otras, setOtras] = useState(false);
  useEffect(() => { setOtras(hayHojaDeCompartir()); }, []);
  const copiar = async (texto: string, ok: string) => {
    try { await navigator.clipboard.writeText(texto); avisar(ok); } catch { avisar("No se pudo copiar: seleccioná el texto del mensaje y copialo a mano"); }
  };
  const otraApp = async () => {
    const r = await compartirConOtraApp(m);
    if (r === "no-disponible" || r === "error") avisar("Este navegador no ofrece otras apps: copiá el mensaje");
  };
  const enviar = () => setResultado(modoWa === "bloqueado" ? "bloqueado" : abrirWhatsapp(m, { esNativo: ES_NATIVO }));
  return (<section className="jt-card jt-sec jt-to-invitar" aria-labelledby="h-invitar">
    <h2 className="jt-to-h2" id="h-invitar">{titulo}</h2>
    <span className="jt-kicker">Así llega el mensaje</span>
    <div className="jt-to-burbuja" data-mensaje><p>{m.texto}</p><p className="jt-to-burbuja-url">{m.url}</p></div>
    <div className="jt-fila-btn">
      <button type="button" className="jt-btn jt-to-btn-wa" onClick={enviar}><IconoWa />Enviar por WhatsApp</button>
    </div>
    {resultado === "abierto" && <p className="jt-to-sub" role="status">Abrimos WhatsApp con el mensaje listo. Elegí a quién mandárselo y confirmá el envío allá. Yump no se entera de a quién se lo mandaste.</p>}
    {resultado === "bloqueado" && (<div className="jt-aviso jt-to-alt" role="alert">
      <p><b>No se pudo abrir WhatsApp.</b> Puede que el navegador haya bloqueado la ventana o que WhatsApp no esté disponible acá. Compartilo de otra forma:</p>
      <div className="jt-fila-btn">
        {otras && <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => void otraApp()}>Compartir con otra app</button>}
        <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => void copiar(mensajeComoTexto(m), "Mensaje copiado")}>Copiar mensaje</button>
        <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={enviar}>Probar WhatsApp de nuevo</button>
      </div>
      <label className="jt-to-campo"><span>El mensaje, para copiarlo a mano</span><textarea readOnly rows={5} value={mensajeComoTexto(m)} onFocus={(e) => e.currentTarget.select()} /></label>
    </div>)}
    {resultado !== "bloqueado" && (<p className="jt-to-otras">¿No usás WhatsApp?{" "}
      {otras && <><button type="button" className="jt-to-link" onClick={() => void otraApp()}>Compartir con otra app</button> · </>}
      <button type="button" className="jt-to-link" onClick={() => void copiar(mensajeComoTexto(m), "Mensaje copiado")}>Copiar mensaje</button></p>)}
    <p className="jt-nota">El enlace es de este torneo. Quien lo abra sin sesión inicia sesión y vuelve acá para confirmar. Si circula de más, renovalo desde Administrar.</p>
  </section>);
}

// ---------------------------------------------------------------- 6. Invitación
const ERRORES: Record<string, [string, string]> = {
  renovado: ["Este enlace ya no funciona", "Quien organiza el torneo lo renovó. Pedile el enlace nuevo."],
  cerradas: ["Las inscripciones están cerradas", "Quien organiza «Maratón de noviembre» no está sumando gente por ahora."],
  lleno: ["El torneo está completo", "«Maratón de noviembre» ya tiene 50 participantes, el máximo."],
  limite: ["Ya participás en 10 torneos sin terminar", "Es el máximo. Vas a poder entrar a otro cuando termine alguno."],
  bloqueado: ["No podés entrar a este torneo", "Quien lo organiza no permite que vuelvas a entrar."],
  terminado: ["El torneo ya terminó", "«Maratón de noviembre» terminó el vie 4/12. Ya no suma participantes."],
  "ya-estas": ["Ya participás en este torneo", "No hace falta confirmar de nuevo."],
};

function Invitacion({ estado, sesion, t }: { estado: string; sesion: boolean; t: TorneoProto }) {
  const err = ERRORES[estado];
  const dia = diaDelTorneo(t.periodo, HOY);
  const irALogin = () => { escribirSesion(CLAVE_VOLVER, rutaInvitacion(t.token)); ir("login"); };
  return (<>
    <Envoltura>
      <nav className="jt-migas jt-to-migas-sueltas" aria-label="Volver"><Link href="/jugar/trivia">‹ Trivia Yump</Link></nav>
      <section className="jt-to-invitacion">
        <img className="jt-to-inv-fondo" src="/juegos/trivia/fondo-760.webp" alt="" />
        <div className="jt-to-inv-in">
          <div className="jt-to-inv-txt">
            <span className="jt-kicker">Te invitaron a un torneo de {NOMBRE_JUEGO.trivia}</span>
            <h1 tabIndex={-1}>{t.nombre}</h1>
            <p>Lo organiza {t.organizador.nombre}</p>
          </div>
          <img className="jt-to-inv-tito" src="/juegos/trivia/tito-telefono.webp" alt="" />
        </div>
      </section>
      {err ? (
        <section className="jt-card jt-sec" role="alert"><h2 className="jt-to-h2">{err[0]}</h2><p className="jt-to-sub">{err[1]}</p>
          <div className="jt-fila-btn">{estado === "ya-estas" ? <a className="jt-btn jt-btn-yump" href={`#torneo/${t.id}`}>Ver el torneo</a> : <Link className="jt-btn jt-btn-sec" href="/jugar/trivia">Ir a Trivia Yump</Link>}</div></section>
      ) : (<>
        <section className="jt-card jt-sec">
          <div className="jt-to-torneo-cab"><JuegoChip /><EstadoChip e={t.estado} /></div>
          <dl className="jt-to-dl">
            <div><dt>Duración</dt><dd>{DURACION_TXT[t.duracion]} · {textoPeriodo(t.periodo)}</dd></div>
            <div><dt>Hoy</dt><dd>{dia ? `Día ${dia} de ${t.periodo.dias}` : "Todavía no empezó"} · {t.totales.length} participantes</dd></div>
            <div><dt>Cómo se juega</dt><dd>Una trivia de cine y series por día, y cada segundo cuenta. Es la misma trivia diaria del ranking general.</dd></div>
            <div><dt>Qué aceptás</dt><dd>Entrar a este torneo y sólo a este. No te anota en otros torneos de {t.organizador.nombre}.</dd></div>
          </dl>
        </section>
        {sesion ? (
          <div className="jt-fila-btn"><a className="jt-btn jt-btn-yump jt-btn-full" href="#confirmar">Ver detalles y participar</a></div>
        ) : (<>
          <div className="jt-aviso jt-sec">Para competir necesitás una cuenta de Yump. Después de iniciar sesión volvés a esta invitación para confirmar.</div>
          <div className="jt-to-pila">
            <button type="button" className="jt-btn jt-btn-yump jt-btn-full" onClick={irALogin}>Iniciar sesión para participar</button>
            <button type="button" className="jt-btn jt-btn-sec jt-btn-full" onClick={irALogin}>Crear una cuenta</button>
          </div>
        </>)}
      </>)}
      <section className="jt-card jt-sec jt-to-revision" aria-label="Estados del enlace">
        <span className="jt-kicker">Para revisar · estados del enlace</span>
        <div className="jt-to-chips">
          {[["ok", "Vigente"], ["renovado", "Renovado"], ["cerradas", "Inscripciones cerradas"], ["lleno", "Completo"], ["limite", "Límite de participaciones"], ["bloqueado", "Bloqueado"], ["terminado", "Torneo terminado"], ["ya-estas", "Ya participás"]].map(([k, v]) =>
            <a key={k} className="jt-pill" href={`#invitacion/${k}`} aria-current={estado === k ? "true" : undefined}>{v}</a>)}
        </div>
        <p className="jt-nota">Usá «Con sesión / Sin sesión» arriba para ver los dos recorridos del enlace vigente.</p>
      </section>
    </Envoltura></>);
}

// ---------------------------------------------------------------- Iniciar sesión (simulado)
function LoginSimulado({ onEntrar }: { onEntrar: () => void }) {
  const [volver, setVolver] = useState<string | null>(null);
  useEffect(() => { setVolver(leerSesion(CLAVE_VOLVER)); }, []);
  const destino = destinoTrasLogin(volver);
  return (<Envoltura>
    <section className="jt-card jt-sec">
      <span className="jt-kicker">Mi cuenta · simulado</span>
      <h1 className="jt-to-h1">Iniciar sesión</h1>
      {destino ? <div className="jt-aviso" data-destino={destino}>Después de entrar volvés a la invitación de «Maratón de noviembre».</div>
        : <p className="jt-to-sub">Sin invitación pendiente: después de entrar vas a Mis torneos.</p>}
      <div className="jt-to-campo"><label>Correo</label><input disabled placeholder="Sin datos reales en el prototipo" /></div>
      <div className="jt-to-campo"><label>Contraseña</label><input disabled type="password" placeholder="••••••••" /></div>
      <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" onClick={onEntrar}>Entrar (simulado)</button></div>
      <p className="jt-nota">En el producto sería <code>/cuenta?volver={destino ?? "…"}</code>. El destino se guarda en la sesión del navegador, así que también sobrevive a recargar esta pantalla, y sólo se aceptan rutas de invitación a torneo. Si la cuenta es nueva y el correo se confirma después, el enlace del correo vuelve al mismo lugar.</p>
    </section>
  </Envoltura>);
}

// ---------------------------------------------------------------- 6b. Confirmar participación
function Confirmar({ t, lista, onEntrar }: { t: TorneoProto; lista: TorneoProto[]; onEntrar: () => void }) {
  const jugadas = MIAS_INVITACION.filter((x) => x.aciertos !== null);
  const aciertos = jugadas.reduce((a, x) => a + (x.aciertos ?? 0), 0);
  const restantes = diasEntre(HOY, t.periodo.fin);
  const conmigo = TORNEOS.find((x) => x.id === t.id) ?? t;
  const puesto = clasificar(conmigo.totales).find((f) => f.yo)?.pos;
  const partSinTerminar = lista.filter((x) => participo(x) && sinTerminar(x)).length;
  return (<>
    <Cabecera migas={["#invitacion/ok", "Invitación"]} kicker={`Torneo · ${NOMBRE_JUEGO.trivia}`} titulo="Confirmá tu participación" bajada={`«${t.nombre}» · lo organiza ${t.organizador.nombre}`} />
    <Envoltura ancho={1100}>
      <div className="jt-to-dos jt-sec">
        <div>
          <section className="jt-card">
            <h2 className="jt-to-h2">Qué resultados cuentan <Propuesta n={3} /></h2>
            <p className="jt-to-sub">Los de la trivia diaria del {fechaCorta(t.periodo.inicio)} al {fechaCorta(t.periodo.fin)}. Lo que ya jugaste en esas fechas también cuenta: es tu misma partida, no se juega de nuevo. Lo de antes del {fechaCorta(t.periodo.inicio)} no cuenta.</p>
            <ul className="jt-to-desafios">
              {MIAS_INVITACION.map((x) => <li key={x.fecha}><span>{fechaCorta(x.fecha)}</span>{x.aciertos === null ? <em>No jugaste</em> : <b>{x.aciertos} aciertos · {tiempoMes(x.decimas ?? 0)}</b>}</li>)}
              <li className="jt-to-hoy"><span>Hoy, {fechaCorta(HOY)}</span><em>Todavía no jugaste</em></li>
              <li><span>Del {fechaCorta(sumarDias(HOY, 1))} al {fechaCorta(t.periodo.fin)}</span><em>{restantes} desafíos más</em></li>
            </ul>
            <p className="jt-to-sub"><b>Entrás con {aciertos} aciertos en {jugadas.length} partidas:</b> hoy quedarías {puesto}.º de {t.totales.length + 1}.</p>
          </section>
          <section className="jt-card jt-sec">
            <h2 className="jt-to-h2">Reglas</h2>
            <ul className="jt-to-reglas">
              <li>Tu trivia diaria cuenta en el ranking general y en este torneo. Una sola partida por día.</li>
              <li>Más aciertos y, a igualdad, menos tiempo total, incluidas incorrectas y agotadas.</li>
              <li>Las partidas de invitado y el archivo no suman.</li>
              <li>Quien gana recibe la medalla del torneo, distinta del Don Tito de Oro.</li>
            </ul>
          </section>
        </div>
        <section className="jt-card">
          <h2 className="jt-to-h2">{t.nombre}</h2>
          <dl className="jt-to-dl">
            <div><dt>Juego</dt><dd>{NOMBRE_JUEGO.trivia}</dd></div>
            <div><dt>Fechas</dt><dd>{textoPeriodo(t.periodo)}</dd></div>
            <div><dt>Campeón <Propuesta n={4} /></dt><dd>El {fechaCorta(definitivoDesde(t.periodo))} a las 00:00, después de 24 h de revisión.</dd></div>
            <div><dt>Qué ven los demás</dt><dd>Tu nombre y tu avatar del perfil, y tus aciertos, tiempo y partidas del torneo. Nunca tus respuestas ni tu correo.</dd></div>
            <div><dt>Sólo este torneo</dt><dd>Participar no te anota en otros torneos de {t.organizador.nombre} ni en los que arme después.</dd></div>
            <div><dt>Tus torneos <Propuesta n={6} /></dt><dd>Vas a participar en {partSinTerminar + 1} de {LIMITES.participaciones} sin terminar.</dd></div>
          </dl>
          <div className="jt-to-pila">
            <button className="jt-btn jt-btn-yump jt-btn-full" onClick={onEntrar}>Participar en este torneo</button>
            <Link className="jt-btn jt-btn-sec jt-btn-full" href="/jugar/trivia">Ahora no</Link>
          </div>
        </section>
      </div>
    </Envoltura></>);
}

// ---------------------------------------------------------------- Torneo: competir
function Torneo({ t, recien, modoWa, avisar }: { t: TorneoProto; recien: boolean; modoWa: ModoWa; avisar: (s: string) => void }) {
  const filas = clasificar(t.totales);
  const yo = filas.find((f) => f.yo);
  const dia = diaDelTorneo(t.periodo, HOY);
  const c = campeones(filas);
  const org = soyOrganizador(t);
  const [salir, setSalir] = useState(false);
  const invitable = org && sinTerminar(t) && t.estado !== "en_revision";
  return (<>
    <Cabecera migas={["#mis-torneos", "Mis torneos"]} kicker={`Torneo · ${NOMBRE_JUEGO.trivia}`} titulo={t.nombre} bajada={`${quienOrganiza(t)} · ${textoPeriodo(t.periodo)}`} ilus="ninguna" />
    <Envoltura ancho={1100}>
      <nav className="jt-to-chips jt-sec" aria-label="Estados del torneo (prototipo)">
        {(["pendiente", "activo", "en_revision", "terminado"] as EstadoTorneo[]).map((e) => <a key={e} className="jt-pill" href={`#torneo/${e}`} aria-current={t.estado === e && t.id === TORNEO_POR_ESTADO[e] ? "true" : undefined}>{ESTADO_TXT[e]}</a>)}
      </nav>
      {recien && <div className="jt-aviso jt-sec" role="status"><b>¡Listo, creaste «{t.nombre}»!</b> Ahora mandalo por WhatsApp a quien quieras invitar.</div>}
      {org && <div className="jt-to-acciones jt-sec"><a className="jt-btn jt-btn-sec jt-btn-ch" href={`#admin/${t.id}`}>Administrar</a></div>}

      {t.estado === "pendiente" && (<section className="jt-card jt-sec jt-to-estado-card">
        <div className="jt-to-torneo-cab"><JuegoChip /><EstadoChip e="pendiente" /></div>
        <h2 className="jt-to-h2">Empieza el {fechaCorta(t.periodo.inicio)} a las 00:00</h2>
        <p className="jt-to-sub">{diasEntre(HOY, t.periodo.inicio) === 1 ? "Falta 1 día" : `Faltan ${diasEntre(HOY, t.periodo.inicio)} días`}. Cuentan los desafíos del {fechaCorta(t.periodo.inicio)} al {fechaCorta(t.periodo.fin)}. Hasta entonces no hay tabla: lo que juegues antes no suma.</p>
      </section>)}
      {t.estado === "activo" && dia && (<section className="jt-card jt-sec jt-to-estado-card">
        <div className="jt-to-torneo-cab"><JuegoChip /><EstadoChip e="activo" /></div>
        <Progreso dia={dia} total={t.periodo.dias} />
        <p className="jt-to-sub">Termina el {fechaCorta(t.periodo.fin)} a las 23:59. La trivia de hoy cuenta acá y en el ranking general: se juega una sola vez.</p>
        <div className="jt-fila-btn"><Link className="jt-btn jt-btn-yump" href="/jugar/trivia">Jugar el desafío de hoy</Link></div>
      </section>)}
      {t.estado === "en_revision" && <div className="jt-aviso jt-sec">En revisión hasta el {fechaCorta(definitivoDesde(t.periodo))} a las 00:00: terminan las partidas del último día y una pregunta todavía puede anularse y mover la tabla. El campeón se anuncia al cerrar. <Propuesta n={4} /></div>}
      {t.estado === "terminado" && <BannerCampeon t={t} c={c} />}

      {invitable && <Invitar t={t} modoWa={modoWa} avisar={avisar} titulo={recien ? "Mandá la invitación" : "Invitá a más gente"} />}

      {t.estado === "pendiente" ? (
        <section className="jt-card jt-sec"><h2 className="jt-to-h2">{filas.length === 1 ? "Por ahora estás vos" : `Anotados · ${filas.length} de ${LIMITES.participantes}`}</h2>
          <ul className="jt-to-personas">{filas.map((f) => <li key={f.id}><img src={avatarSrc(f.avatar)} alt="" width={30} height={30} /><span>{f.nombre}{f.yo ? " (vos)" : ""}</span>{f.id === t.organizador.id && <span className="jt-pill">Organiza</span>}</li>)}</ul>
          {filas.length === 1 && <p className="jt-nota">Cuando alguien acepte tu invitación, aparece acá.</p>}</section>
      ) : (<>
        <Dias t={t} />
        <div className="jt-rank-top jt-sec">
          <PodioTorneo filas={filas} terminado={t.estado === "terminado"} />
          <section className="jt-card jt-tabla-card"><table className="jt-tabla"><caption className="sr">Clasificación del torneo {t.nombre}</caption>
            <thead><tr><th>#</th><th>Jugador</th><th className="jt-num">Aciertos</th><th className="jt-num">Tiempo</th><th className="jt-num" title="Partidas jugadas">Part.</th></tr></thead>
            <tbody>{filas.map((f) => <Fila key={f.id} f={f} />)}</tbody></table></section>
        </div>
        <ReglasTorneo />
        {yo && (yo.pos
          ? <div className="jt-mi-pos" role="status"><img src={avatarSrc(yo.avatar)} alt="" /><span className="jt-t">Tu puesto<small>{yo.aciertos} aciertos · {tiempoMes(yo.decimas)}</small></span><b>#{yo.pos}</b></div>
          : <p className="jt-aviso jt-sec">Todavía no jugaste ningún desafío de este torneo.</p>)}
      </>)}

      {!org && participo(t) && sinTerminar(t) && (<section className="jt-card jt-sec">
        <h2 className="jt-to-h2">Tu participación <Propuesta n={5} /></h2>
        {salir ? (<div className="jt-aviso jt-to-confirma"><p><b>¿Salir de «{t.nombre}»?</b> Dejás de aparecer en su clasificación. Tus partidas siguen en el ranking general. Podés volver con un enlace vigente mientras el torneo no termine.</p>
          <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => { setSalir(false); avisar(`Saliste de «${t.nombre}» (simulado)`); }}>Salir del torneo</button><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setSalir(false)}>Cancelar</button></div></div>)
          : <button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setSalir(true)}>Salir del torneo</button>}
      </section>)}
    </Envoltura></>);
}

function Fila({ f }: { f: FilaTorneo }) {
  const clase = f.yo ? "jt-yo" : f.pos && f.pos <= 3 ? `jt-o${f.pos}` : "";
  return (<tr className={f.yo ? "jt-yo" : f.pos === null ? "jt-to-sinpuesto" : ""}>
    <td className="jt-pos">{f.pos ? <><PosC n={f.pos} clase={clase} />{f.empate && <abbr className="jt-empate-m" title="Empate exacto">=</abbr>}</> : <span className="jt-to-guion" aria-label="Sin puesto">–</span>}</td>
    <td><span className="jt-quien"><img src={avatarSrc(f.avatar)} alt="" width={30} height={30} /><span>{f.nombre}{f.yo ? " (vos)" : ""}</span></span></td>
    <td className="jt-num">{f.pos ? f.aciertos : "–"}</td>
    <td className="jt-num">{f.pos ? tiempoMes(f.decimas) : "–"}</td>
    <td className="jt-num">{f.partidas}</td>
  </tr>);
}

/** Podio del torneo: la llamita del líder provisional mientras se juega o se revisa; al
 *  terminar, la MEDALLA plateada del torneo (nunca el trofeo dorado del Don Tito de Oro). */
function PodioTorneo({ filas, terminado }: { filas: FilaTorneo[]; terminado: boolean }) {
  const top = filas.filter((f) => f.pos !== null).slice(0, 3);
  const orden = [top[1], top[0], top[2]].filter(Boolean).map((f) => ({ f, lugar: top.indexOf(f) + 1 }));
  if (!orden.length) return null;
  return (<section className="jt-podio-card" aria-label="Podio">
    <span className="jt-kicker">{terminado ? "Podio final" : "Así va el torneo"}</span>
    <div className="jt-podio">{orden.map(({ f, lugar }) => (
      <div key={f.id} className={`jt-escalon jt-p${lugar}`}>
        <div className="jt-to-av-medalla"><AvatarConTrofeo avatar={f.avatar} trofeo={false} lider={!terminado && f.pos === 1} />{terminado && f.pos === 1 && <Medalla enAvatar />}</div>
        <div className="jt-nom">{f.nombre}</div><div className="jt-pts">{f.aciertos} aciertos</div>
        {f.pos === 1 && <div className="jt-lider-txt">{terminado ? "Campeón del torneo" : "Líder provisional"}</div>}
        <div className="jt-bloque">{f.pos}</div></div>))}</div>
  </section>);
}

function Dias({ t }: { t: TorneoProto }) {
  const n = Math.min(t.periodo.dias, 15);
  const dias = Array.from({ length: n }, (_, i) => sumarDias(t.periodo.inicio, i));
  return (<section className="jt-sec" aria-label="Desafíos del torneo">
    <div className="jt-to-dias">{dias.map((d) => <span key={d} className={d < HOY ? "jt-to-d-pasado" : d === HOY ? "jt-to-d-hoy" : ""} title={fechaCorta(d)}>{Number(d.slice(8))}</span>)}
      {t.periodo.dias > n && <span className="jt-to-d-mas">+{t.periodo.dias - n}</span>}</div>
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

// ---------------------------------------------------------------- Campeón
function Medalla({ chica = false, enAvatar = false }: { chica?: boolean; enAvatar?: boolean }) {
  return <span className={`jt-to-medalla${chica ? " jt-to-medalla-ch" : ""}${enAvatar ? " jt-to-medalla-av" : ""}`} role="img" aria-label="Medalla del torneo"><span aria-hidden="true">🎬</span></span>;
}

function BannerCampeon({ t, c }: { t: TorneoProto; c: FilaTorneo[] }) {
  if (!c.length) return <div className="jt-aviso jt-sec">«{t.nombre}» terminó sin campeón: hace falta que jueguen al menos dos participantes. <Propuesta n={4} /></div>;
  return (<section className="jt-to-campeon jt-sec">
    <Medalla />
    <div><span className="jt-kicker">Campeón del torneo</span>
      <h2>{c.map((x) => x.nombre).join(" y ")}</h2>
      <p>{c[0].aciertos} aciertos · {tiempoMes(c[0].decimas)} · {t.nombre}</p></div>
    <a className="jt-btn jt-btn-sec jt-btn-ch" href={`#campeon/${t.id}`}>Ver medalla</a>
  </section>);
}

function Historial({ ts }: { ts: TorneoProto[] }) {
  return (<ul className="jt-to-historial">{ts.map((x) => {
    const c = campeones(clasificar(x.totales));
    return (<li key={x.id}><a href={`#campeon/${x.id}`}>
      <Medalla chica />
      <span className="jt-to-info"><b>{x.nombre}</b><small>{quienOrganiza(x)} · {textoPeriodo(x.periodo)}</small>
        <small className="jt-to-linea">{c.length === 0 ? "Terminó sin campeón" : c.length === 1 ? `Campeón: ${c[0].nombre}` : `Campeones: ${c.map((y) => y.nombre).join(" y ")} (empate exacto)`}</small></span>
      <span className="jt-to-ver">›</span></a></li>);
  })}</ul>);
}

function Campeon({ t, lista }: { t: TorneoProto; lista: TorneoProto[] }) {
  const c = campeones(clasificar(t.totales));
  const mes = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][Number(t.periodo.fin.slice(5, 7)) - 1];
  const terminados = lista.filter((x) => x.estado === "terminado" && participo(x));
  return (<>
    <Cabecera migas={[`#torneo/${t.id}`, t.nombre]} kicker={`Torneo · ${NOMBRE_JUEGO.trivia}`} titulo="Campeón del torneo" bajada="La medalla es de este torneo. El Don Tito de Oro es del ranking general del mes." ilus="ninguna" />
    <Envoltura ancho={1100}>
      <div className="jt-to-dos jt-sec">
        <section className="jt-card jt-to-celebra">
          <Medalla />
          <span className="jt-kicker">{t.nombre} · {fechaLarga(t.periodo.inicio)} al {fechaLarga(t.periodo.fin)}</span>
          {c.length ? <><h2>{c.map((x) => x.nombre).join(" y ")}</h2><p className="jt-to-sub">{c[0].aciertos} aciertos · {tiempoMes(c[0].decimas)} · {c[0].partidas} partidas · {t.totales.length} participantes</p></>
            : <><h2>Sin campeón</h2><p className="jt-to-sub">Jugó una sola persona: hacen falta al menos dos.</p></>}
          <div className="jt-to-insignias">
            <span className="jt-to-insignia"><span aria-hidden="true">🎬</span>Campeón · {t.nombre} · {mes[0].toUpperCase()}{mes.slice(1)} {t.periodo.fin.slice(0, 4)}</span>
          </div>
          <p className="jt-nota">Así se vería en el perfil de quien ganó: plateada, con el nombre del torneo. La insignia dorada sigue siendo sólo del Don Tito de Oro.</p>
        </section>
        <section>
          <h2 className="jt-to-h2">Tus torneos terminados</h2>
          <Historial ts={terminados} />
          <p className="jt-nota">Cada torneo terminado conserva su tabla final aunque alguien haya salido. Una cuenta eliminada aparece como «Cuenta eliminada». <Propuesta n={5} /></p>
        </section>
      </div>
    </Envoltura></>);
}

// ---------------------------------------------------------------- Administración
function Admin({ t, modoWa, avisar }: { t: TorneoProto; modoWa: ModoWa; avisar: (s: string) => void }) {
  const [nombre, setNombre] = useState(t.nombre);
  const [abiertas, setAbiertas] = useState(t.inscripcionAbierta);
  const [renovar, setRenovar] = useState(false);
  const [token, setToken] = useState(t.token);
  const [quitar, setQuitar] = useState<string | null>(null);
  const [nuevoOrg, setNuevoOrg] = useState("");
  const [cancelar, setCancelar] = useState(false);
  const idNombre = useId();
  const otros = t.totales.filter((j) => !j.yo);
  const editable = t.estado === "pendiente";
  if (!soyOrganizador(t)) return (<Envoltura><section className="jt-card jt-sec"><h1 className="jt-to-h1">Sólo para quien organiza</h1><p className="jt-to-sub">«{t.nombre}» lo organiza {t.organizador.nombre}.</p><div className="jt-fila-btn"><a className="jt-btn jt-btn-sec" href={`#torneo/${t.id}`}>Volver al torneo</a></div></section></Envoltura>);
  return (<>
    <Cabecera migas={[`#torneo/${t.id}`, t.nombre]} kicker={`Torneo · ${NOMBRE_JUEGO.trivia}`} titulo="Administrar torneo" bajada="Sólo lo ve quien organiza." ilus="ninguna" />
    <Envoltura ancho={1100}>
      <div className="jt-to-dos jt-sec">
        <div>
          <section className="jt-card">
            <div className="jt-to-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Nombre del torneo</label>
              <input id={idNombre} maxLength={LIMITES.nombre} value={nombre} disabled={!editable} onChange={(e) => setNombre(e.target.value)} />
              <small>{editable ? "Se puede cambiar hasta que empiece." : "Ya empezó: el nombre y las fechas no cambian."}</small></div>
            {editable && <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => avisar("Nombre guardado (simulado)")}>Guardar nombre</button></div>}
          </section>
          <section className="jt-card jt-sec">
            <h2 className="jt-to-h2">Invitación <Propuesta n={2} /></h2>
            <div className="jt-to-enlace"><code>{urlInvitacion(token)}</code></div>
            <label className="jt-to-switch"><input type="checkbox" checked={abiertas} onChange={(e) => setAbiertas(e.target.checked)} /><span>Inscripciones {abiertas ? "abiertas" : "cerradas"}</span></label>
            <p className="jt-nota">Abiertas desde que lo creás hasta el último día, salvo que las cierres. Cerrarlas no saca a nadie.</p>
            {renovar ? (<div className="jt-aviso jt-to-confirma"><p><b>¿Renovar el enlace?</b> El actual deja de funcionar, también en los mensajes ya enviados. Quienes ya entraron siguen en el torneo.</p>
              <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => { setRenovar(false); setToken("Rn7pQ2xW9cLd"); avisar("Enlace renovado: el anterior ya no funciona (simulado)"); }}>Renovar</button><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setRenovar(false)}>Cancelar</button></div></div>)
              : <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setRenovar(true)}>Renovar enlace</button></div>}
          </section>
          {token !== t.token && <Invitar t={t} token={token} modoWa={modoWa} avisar={avisar} titulo="Mandá el enlace nuevo" />}
          {t.estado === "pendiente" && (<section className="jt-card jt-sec">
            <h2 className="jt-to-h2">Cancelar el torneo</h2>
            {cancelar ? (<div className="jt-aviso jt-to-confirma"><p><b>¿Cancelar «{t.nombre}»?</b> Todavía no empezó, así que no hay resultados. El enlace deja de funcionar.</p>
              <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => { setCancelar(false); avisar("Torneo cancelado (simulado)"); }}>Cancelar torneo</button><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setCancelar(false)}>Volver</button></div></div>)
              : <button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setCancelar(true)}>Cancelar el torneo</button>}
          </section>)}
          {t.estado !== "pendiente" && <p className="jt-nota jt-sec">Un torneo en juego no se cancela ni cambia de fechas. <Propuesta n={5} /></p>}
        </div>
        <div>
          <section className="jt-card">
            <h2 className="jt-to-h2">Participantes · {t.totales.length} de {LIMITES.participantes} <Propuesta n={5} /></h2>
            <ul className="jt-to-personas">{t.totales.map((j) => (<li key={j.id}><img src={avatarSrc(j.avatar)} alt="" width={30} height={30} /><span>{j.nombre}{j.yo ? " (vos)" : ""}</span>
              {j.yo ? <span className="jt-pill">Organiza</span> : <button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setQuitar(j.id)}>Quitar</button>}</li>))}</ul>
            {quitar && (() => { const q = t.totales.find((x) => x.id === quitar); return (<div className="jt-aviso jt-to-confirma" role="alert"><p><b>¿Quitar a {q?.nombre}?</b> Sale de la clasificación de este torneo y no puede volver a entrar con el enlace hasta que lo desbloquees. Sus partidas siguen en el ranking general.</p>
              <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => { setQuitar(null); avisar(`Quitaste a ${q?.nombre} (simulado)`); }}>Quitar</button><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setQuitar(null)}>Cancelar</button></div></div>); })()}
          </section>
          <section className="jt-card jt-sec">
            <h2 className="jt-to-h2">No pueden volver a entrar</h2>
            {t.bloqueados.length ? <ul className="jt-to-personas">{t.bloqueados.map((i) => <li key={i.id}><img src={avatarSrc(i.avatar)} alt="" width={30} height={30} /><span>{i.nombre}</span><button className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => avisar(`${i.nombre} puede volver a entrar (simulado)`)}>Desbloquear</button></li>)}</ul>
              : <p className="jt-to-sub">Nadie.</p>}
          </section>
          <section className="jt-card jt-sec">
            <h2 className="jt-to-h2">Pasar la organización <Propuesta n={5} /></h2>
            <div className="jt-to-campo" style={{ marginTop: 0 }}><select aria-label="Quién organiza ahora" value={nuevoOrg} onChange={(e) => setNuevoOrg(e.target.value)}>
              <option value="">Elegí a alguien del torneo</option>{otros.map((j) => <option key={j.id} value={j.id}>{j.nombre}</option>)}</select></div>
            <div className="jt-fila-btn"><button className="jt-btn jt-btn-sec jt-btn-ch" disabled={!nuevoOrg} onClick={() => avisar(`Ahora organiza ${otros.find((j) => j.id === nuevoOrg)?.nombre} (simulado)`)}>Pasar la organización</button></div>
            <p className="jt-nota">Seguís participando. Para salir del torneo, primero pasá la organización.</p>
          </section>
          <div className="jt-aviso jt-sec">Si quien organiza elimina su cuenta, la organización pasa a quien entró primero al torneo. Si no queda nadie, el torneo se cancela. <Propuesta n={5} /></div>
        </div>
      </div>
    </Envoltura></>);
}
