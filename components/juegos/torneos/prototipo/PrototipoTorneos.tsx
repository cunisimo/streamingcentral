"use client";
// «Yump Play» · etapa 3 · PROTOTIPO NAVEGABLE de torneos privados de Trivia Yump.
//
// Diseño vigente (dueño, 26/11 noche): se crea directamente un TORNEO y se invita a ESE
// torneo. No hay grupos. Simplificación de UX (dueño, 27/11): UNA pantalla principal por
// torneo con esta jerarquía —nombre y fechas, estado como etiqueta, acción principal,
// clasificación y tu puesto, reglas en un acordeón, acciones secundarias al final—; la
// invitación vive sólo ahí y es un botón; la administración, en «Opciones del torneo».
// El CAMPEÓN LO DETERMINA YUMP al cierre (confirmado el 27/11): no hay ninguna acción
// humana para elegirlo.
//
// 🔴 NO ES PRODUCTO. Datos ficticios (./datos.ts), nada se lee ni se escribe en la base,
// y las reglas de fechas, inscripción, cierre, administración y límites son las
// RECOMENDACIONES pendientes de docs/YUMP-PLAY-ETAPA3.md §3. Todo lo que es de REVISIÓN
// (elegir el torneo de ejemplo, el rol, el estado del enlace, simular el cierre, qué
// decisiones pendientes afectan la pantalla) vive SÓLO en la barra rayada de arriba,
// separada de la interfaz del producto. Lo monta `/revision-local/torneos`: 404 en un
// build de producción y fuera del artefacto Android.
//
// LO ÚNICO REAL: «Enviar por WhatsApp» abre de verdad `wa.me` con el mensaje (salvo que la
// barra simule un bloqueo), y el destino después de iniciar sesión se guarda en
// `sessionStorage` y se valida con la misma función que usaría `/cuenta`.
//
// Navegación por `#pantalla/argumento`: cada pantalla tiene su enlace y «Atrás» funciona.
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ES_NATIVO } from "@/lib/plataforma";
import { tiempoMes } from "@/lib/trivia/ranking-nucleo";
import { esCancelacion } from "@/lib/compartir-accion";
import {
  LIMITES, NOMBRE_JUEGO, abrirWhatsapp, campeones, clasificar, definitivoDesde, destinoTrasLogin, diaDelTorneo, diasEntre,
  fechaCorta, iniciosPosibles, medallasPendientes, mensajeComoTexto, mensajeInvitacionTorneo, nombreMes, periodoTorneo,
  puedeCrear, rutaInvitacion, textoPeriodo, urlInvitacion,
  type Duracion, type EstadoTorneo, type FilaTorneo, type MedallaTorneo, type Periodo, type ResultadoWhatsapp,
} from "@/lib/torneos/torneo-nucleo";
import type { MensajeCompartir } from "@/lib/compartir";
import { AvatarConTrofeo, PosC, avatarSrc } from "@/components/juegos/trivia/RankingPiezas";
import { HOY, ID_INVITACION, TORNEOS, YO, sinMi, type Persona, type TorneoProto } from "./datos";
import { MiCuenta, MiVitrina, PremioTexto, VitrinaJuego, type FuenteVitrina } from "./PrototipoVitrina";
import { TIPOS_PREMIO } from "@/lib/vitrina/vitrina-nucleo";
import {
  AVATAR_PERSONA, FICTICIAS_JUEGO_B, JUEGOS_VITRINA, JUEGO_FICTICIO, NOMBRE_PERSONA, TIPOS_FICTICIOS, VICTORIAS_POR_PERSONA,
  type PersonaVitrina,
} from "./vitrina-datos";

type Pantalla = "mis-torneos" | "crear" | "torneo" | "invitacion" | "login" | "confirmar" | "cuenta" | "vitrina" | "vitrina-juego" | "premio";
interface Ruta { p: Pantalla; arg: string }
type ModoWa = "real" | "bloqueado";
type Rol = "ejemplo" | "organizador" | "participante";

const VALIDAS: Pantalla[] = ["mis-torneos", "crear", "torneo", "invitacion", "login", "confirmar", "cuenta", "vitrina", "vitrina-juego", "premio"];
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

/** El estado se MUESTRA, nunca se elige. «en_revision» se presenta como «Finalizando». */
const ESTADO_TXT: Record<EstadoTorneo, string> = { pendiente: "Programado", activo: "En juego", en_revision: "Finalizando", terminado: "Terminado" };
const DURACION_TXT: Record<Duracion, string> = { semana: "Una semana", quincena: "Medio mes", mes: "Un mes completo" };

/** Decisiones pendientes (docs/YUMP-PLAY-ETAPA3.md §3.N) que afectan cada pantalla. Se
 *  muestran SÓLO en la barra de revisión, nunca en la interfaz del producto. */
const PROPUESTAS: Record<Pantalla, number[]> = {
  "mis-torneos": [6], crear: [1, 2, 6], torneo: [2, 4, 5], invitacion: [2, 6], login: [], confirmar: [6],
  cuenta: [], vitrina: [], "vitrina-juego": [], premio: [],
};
/** «Mi vitrina» (dueño, 27/11): pantallas de la colección personal de premios. */
const PANTALLAS_VITRINA: Pantalla[] = ["cuenta", "vitrina", "vitrina-juego", "premio"];

/** Torneos de ejemplo para la barra de revisión. */
const EJEMPLOS: [string, string][] = [
  ["diciembre-series", "Programado · Diciembre de series"],
  ["semana-cine", "En juego · Semana de cine"],
  ["maraton", "Programado · Maratón de series (la invitación)"],
  ["quincena-estrenos", "Finalizando · Quincena de estrenos"],
  ["semana-terror", "Terminado · Semana de terror"],
  ["octubre-fondo", "Terminado con empate · Octubre a fondo"],
  ["prueba-sept", "Terminado sin campeón · Prueba de septiembre"],
];

const soyOrganizador = (x: TorneoProto) => !!x.organizador.yo;
const participo = (x: TorneoProto) => x.totales.some((j) => j.yo);
const sinTerminar = (x: TorneoProto) => x.estado !== "terminado";
/** Regla del dueño (27/11): la inscripción cierra cuando empieza el torneo. */
const puedeInscribirse = (x: TorneoProto) => x.inscripcionAbierta && x.estado === "pendiente";

/** Ver el mismo torneo como organizador o como participante (sólo revisión). */
function conRol(x: TorneoProto, rol: Rol): TorneoProto {
  if (rol === "organizador" && !x.organizador.yo) return { ...x, organizador: YO };
  if (rol === "participante" && x.organizador.yo) {
    const otro = x.totales.find((j) => !j.yo);
    if (otro) return { ...x, organizador: { id: otro.id, nombre: otro.nombre ?? "Alguien", avatar: otro.avatar ?? "dontito" } };
  }
  return x;
}

export default function PrototipoTorneos() {
  const [ruta, setRuta] = useState<Ruta>({ p: "mis-torneos", arg: "" });
  const [sesion, setSesion] = useState(true);
  const [entre, setEntre] = useState(false);
  const [nuevo, setNuevo] = useState<TorneoProto | null>(null);
  const [modoWa, setModoWa] = useState<ModoWa>("real");
  const [rol, setRol] = useState<Rol>("ejemplo");
  const [estadoEnlace, setEstadoEnlace] = useState("ok");
  const [cerrados, setCerrados] = useState<string[]>([]);
  const [medallas, setMedallas] = useState<MedallaTorneo[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [persona, setPersona] = useState<PersonaVitrina>("muchas");
  const [conFicticio, setConFicticio] = useState(false);

  useEffect(() => {
    const leer = () => { setRuta(leerRuta()); window.scrollTo(0, 0); };
    leer();
    const n = leerSesion(CLAVE_NUEVO);
    if (n) { try { setNuevo(JSON.parse(n) as TorneoProto); } catch { /* ignorar */ } }
    window.addEventListener("hashchange", leer);
    return () => window.removeEventListener("hashchange", leer);
  }, []);
  // La invitación «sin sesión» empieza siempre como quien abre el enlace por primera vez.
  useEffect(() => { if (ruta.p === "invitacion" && ruta.arg === "sin-sesion") { setSesion(false); setEntre(false); setEstadoEnlace("ok"); } }, [ruta]);
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), 3600);
    return () => clearTimeout(id);
  }, [aviso]);

  // «Maratón de series» es el torneo de la invitación (programado): hasta confirmar, no participás.
  // Un torneo «cerrado» por la simulación de la barra pasa a terminado (cierre automático).
  const lista: TorneoProto[] = [...(nuevo ? [nuevo] : []), ...TORNEOS]
    .map((x) => (x.id === ID_INVITACION && !entre ? sinMi(x) : x))
    .map((x) => (cerrados.includes(x.id) ? { ...x, estado: "terminado" as EstadoTorneo } : x));
  const porId = (id: string) => lista.find((x) => x.id === id) ?? lista.find((x) => x.id === "semana-cine")!;
  const torneoActual = ruta.p === "torneo" ? conRol(porId(ruta.arg), rol) : null;

  /** Simulación del CIERRE AUTOMÁTICO: lo hace Yump, no el organizador. Idempotente. */
  const simularCierre = (x: TorneoProto) => {
    const nuevas = medallasPendientes(x.id, clasificar(x.totales), medallas);
    setMedallas((m) => [...m, ...nuevas]);
    setCerrados((c) => (c.includes(x.id) ? c : [...c, x.id]));
    setAviso(nuevas.length ? "Cierre automático: Yump asignó el campeón" : "Cierre automático: sin campeón");
  };

  // «Mi vitrina»: la persona de ejemplo y el juego ficticio salen de la barra de revisión.
  const fuente: FuenteVitrina = {
    nombre: NOMBRE_PERSONA[persona], avatar: AVATAR_PERSONA[persona],
    victorias: [...VICTORIAS_POR_PERSONA[persona], ...(conFicticio && persona !== "ninguna" ? FICTICIAS_JUEGO_B : [])],
    juegos: conFicticio ? [...JUEGOS_VITRINA, JUEGO_FICTICIO] : JUEGOS_VITRINA,
    tipos: conFicticio ? [...TIPOS_PREMIO, ...TIPOS_FICTICIOS] : [...TIPOS_PREMIO],
  };

  let cuerpo: React.ReactNode;
  switch (ruta.p) {
    case "crear": cuerpo = <CrearTorneo lista={lista} onCrear={(x) => { setNuevo(x); escribirSesion(CLAVE_NUEVO, JSON.stringify(x)); setAviso(`Creaste «${x.nombre}»`); ir(`torneo/${x.id}`); }} />; break;
    case "torneo": cuerpo = <Torneo key={`${torneoActual!.id}-${rol}-${torneoActual!.estado}`} t={torneoActual!} modoWa={modoWa} avisar={setAviso} />; break;
    case "invitacion": cuerpo = <Invitacion estado={estadoEnlace} sesion={sesion} t={porId(ID_INVITACION)} />; break;
    case "login": cuerpo = <LoginSimulado onEntrar={() => {
      setSesion(true);
      const destino = destinoTrasLogin(leerSesion(CLAVE_VOLVER));
      escribirSesion(CLAVE_VOLVER, null);
      // Simulación: la única ruta interna de invitación del prototipo es la confirmación.
      ir(destino ? "confirmar" : "mis-torneos");
    }} />; break;
    case "confirmar": cuerpo = !sesion ? <Invitacion estado="ok" sesion={false} t={porId(ID_INVITACION)} />
      : entre ? <Invitacion estado="ya-estas" sesion t={porId(ID_INVITACION)} />
      : <Confirmar t={porId(ID_INVITACION)} lista={lista} onEntrar={() => { setEntre(true); setAviso("Ya participás en «Maratón de series»"); ir(`torneo/${ID_INVITACION}`); }} />; break;
    case "cuenta": cuerpo = <MiCuenta f={fuente} />; break;
    case "vitrina": cuerpo = <MiVitrina f={fuente} />; break;
    case "vitrina-juego": cuerpo = <VitrinaJuego key={ruta.arg} f={fuente} id={ruta.arg} />; break;
    case "premio": cuerpo = <PremioTexto f={fuente} />; break;
    default: cuerpo = <MisTorneos sesion={sesion} lista={lista} />;
  }

  return (<div className="jt">
    <BarraRevision ruta={ruta} sesion={sesion} setSesion={setSesion} modoWa={modoWa} setModoWa={setModoWa}
      rol={rol} setRol={setRol} estadoEnlace={estadoEnlace} setEstadoEnlace={setEstadoEnlace} nuevo={nuevo}
      torneo={torneoActual} onCierre={simularCierre} persona={persona} setPersona={setPersona} conFicticio={conFicticio} setConFicticio={setConFicticio} />
    {cuerpo}
    {aviso && <div className="jt-to-toast" role="status">{aviso}</div>}
  </div>);
}

// ---------------------------------------------------------------- Barra de revisión (no es producto)
function BarraRevision(p: {
  ruta: Ruta; sesion: boolean; setSesion: (s: boolean) => void; modoWa: ModoWa; setModoWa: (m: ModoWa) => void;
  rol: Rol; setRol: (r: Rol) => void; estadoEnlace: string; setEstadoEnlace: (e: string) => void;
  nuevo: TorneoProto | null; torneo: TorneoProto | null; onCierre: (x: TorneoProto) => void;
  persona: PersonaVitrina; setPersona: (x: PersonaVitrina) => void; conFicticio: boolean; setConFicticio: (b: boolean) => void;
}) {
  const pantallas: [string, string][] = [["mis-torneos", "Mis torneos"], ["crear", "Crear torneo"], ["torneo/semana-cine", "Pantalla del torneo"], ["invitacion/sin-sesion", "Invitación sin sesión"], ["confirmar", "Confirmar participación"], ["cuenta", "Mi cuenta"], ["vitrina", "Mi vitrina"], ["vitrina-juego/trivia", "Mi vitrina · Trivia Yump"], ["premio", "Don Tito de Oro (texto nuevo)"]];
  const actualPantalla = p.ruta.p === "torneo" ? "torneo/semana-cine" : p.ruta.p === "invitacion" ? "invitacion/sin-sesion" : p.ruta.p === "vitrina-juego" ? "vitrina-juego/trivia" : p.ruta.p;
  const ejemplos: [string, string][] = p.nuevo ? [[p.nuevo.id, `Programado · ${p.nuevo.nombre} (recién creado)`], ...EJEMPLOS] : EJEMPLOS;
  const props = PROPUESTAS[p.ruta.p];
  return (<div className="jt-to-barra" role="region" aria-label="Revisión del prototipo (no es parte del producto)">
    <span className="jt-to-barra-t"><b>Revisión del prototipo</b> · datos ficticios · hoy es jue 26/11, 18:30</span>
    <label className="jt-to-barra-sel">Pantalla
      <select value={pantallas.some(([h]) => h === actualPantalla) ? actualPantalla : ""} onChange={(e) => ir(e.target.value)}>
        {!pantallas.some(([h]) => h === actualPantalla) && <option value="">Iniciar sesión</option>}
        {pantallas.map(([h, t]) => <option key={h} value={h}>{t}</option>)}
      </select></label>
    {p.ruta.p === "torneo" && (<>
      <label className="jt-to-barra-sel">Torneo
        <select value={p.torneo?.id ?? ""} onChange={(e) => ir(`torneo/${e.target.value}`)}>
          {ejemplos.map(([id, t]) => <option key={id} value={id}>{t}</option>)}
        </select></label>
      <label className="jt-to-barra-sel">Ver como
        <select value={p.rol} onChange={(e) => p.setRol(e.target.value as Rol)}>
          <option value="ejemplo">Como en el ejemplo</option><option value="organizador">Organizador</option><option value="participante">Participante</option>
        </select></label>
      {p.torneo?.estado === "en_revision" && <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => p.onCierre(p.torneo!)}>Simular el cierre automático</button>}
    </>)}
    {(p.ruta.p === "invitacion" || p.ruta.p === "confirmar") && (
      <label className="jt-to-barra-sel">Enlace
        <select value={p.estadoEnlace} onChange={(e) => { p.setEstadoEnlace(e.target.value); ir("invitacion/estado"); }}>
          {[["ok", "Vigente"], ["empezado", "Ya empezó"], ["renovado", "Renovado"], ["cerradas", "Inscripciones cerradas"], ["lleno", "Completo"], ["limite", "Límite de participaciones"], ["bloqueado", "Bloqueado"], ["terminado", "Torneo terminado"]].map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>)}
    {PANTALLAS_VITRINA.includes(p.ruta.p) && (<>
      <label className="jt-to-barra-sel">Persona
        <select value={p.persona} onChange={(e) => p.setPersona(e.target.value as PersonaVitrina)}>
          <option value="muchas">Con muchas victorias</option><option value="una">Con un solo premio</option><option value="ninguna">Sin premios</option>
        </select></label>
      <label className="jt-to-barra-chk"><input type="checkbox" checked={p.conFicticio} onChange={(e) => p.setConFicticio(e.target.checked)} />
        Sumar «Juego B»: juego y premio FICTICIOS, sólo para comprobar que entra otro juego (no es un juego ni un premio anunciado)</label>
    </>)}
    {!PANTALLAS_VITRINA.includes(p.ruta.p) && <label className="jt-to-barra-sel">WhatsApp
      <select value={p.modoWa} onChange={(e) => p.setModoWa(e.target.value as ModoWa)}>
        <option value="real">Abrir de verdad</option><option value="bloqueado">Simular bloqueo</option>
      </select></label>}
    <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" aria-pressed={p.sesion} onClick={() => p.setSesion(!p.sesion)}>{p.sesion ? "Con sesión" : "Sin sesión"}</button>
    {props.length > 0 && <span className="jt-to-barra-prop">Decisiones pendientes en esta pantalla: {props.map((n) => <span key={n} className="jt-to-prop">§3.{n}</span>)}</span>}
  </div>);
}

// ---------------------------------------------------------------- Piezas
export function Cabecera({ migas, kicker, titulo, bajada, meta, ilus = "telefono" }: { migas?: [string, string]; kicker?: string; titulo: string; bajada?: string; meta?: React.ReactNode; ilus?: "telefono" | "claqueta" | "ninguna" }) {
  return (<header className="jt-cab">
    <img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" srcSet="/juegos/trivia/fondo-760.webp 760w, /juegos/trivia/fondo-1400.webp 1400w" sizes="100vw" alt="" />
    <div className="jt-cab-in">
      <div className="jt-cab-txt">
        {migas && <nav className="jt-migas" aria-label="Volver"><a href={migas[0]}>‹ {migas[1]}</a></nav>}
        <div>{kicker && <span className="jt-kicker">{kicker}</span>}<h1 tabIndex={-1}>{titulo}</h1></div>
        {bajada && <p>{bajada}</p>}
        {meta && <div className="jt-to-cab-meta">{meta}</div>}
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

export function Envoltura({ children, ancho = 720 }: { children: React.ReactNode; ancho?: number }) {
  return <div className="jt-wrap jt-to-wrap" style={{ maxWidth: ancho }}>{children}</div>;
}
/** Etiqueta NO interactiva con el estado real del torneo. */
function EstadoChip({ e }: { e: EstadoTorneo }) {
  return <span className={`jt-pill jt-to-estado jt-to-e-${e}`}>{ESTADO_TXT[e]}</span>;
}
function quienOrganiza(x: TorneoProto) {
  return soyOrganizador(x) ? "Organizás vos" : `Organiza ${x.organizador.nombre}`;
}
const finalesEl = (x: TorneoProto) => `${fechaCorta(definitivoDesde(x.periodo))} a las 00:00`;

/** Diálogo modal nativo (`<dialog>`): foco atrapado, Escape cierra, el foco vuelve al botón. */
function Dialogo({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    const previo = document.activeElement as HTMLElement | null;
    if (d && !d.open) { d.showModal(); d.querySelector<HTMLElement>("[data-autofocus]")?.focus(); }
    // Sin `close()` en la limpieza: en desarrollo React monta los efectos dos veces y el
    // evento `close` desmontaba el diálogo recién abierto. Al desmontarse de verdad, el
    // foco vuelve a quien lo abrió (o al botón de opciones, si ese elemento ya no existe).
    return () => {
      setTimeout(() => {
        if (d?.isConnected) return;
        const destino = previo?.isConnected ? previo : document.querySelector<HTMLElement>('[aria-label="Opciones del torneo"], .jt-to-salir');
        destino?.focus();
      });
    };
  }, []);
  return (<dialog ref={ref} className="jt-to-dlg" aria-labelledby={id} onClose={onCerrar} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
    <h2 className="jt-to-h2" id={id}>{titulo}</h2>
    {children}
  </dialog>);
}

// ---------------------------------------------------------------- Mis torneos
function lineaTorneo(x: TorneoProto): string {
  const filas = clasificar(x.totales);
  const yo = filas.find((f) => f.yo);
  if (x.estado === "pendiente") return `Empieza el ${fechaCorta(x.periodo.inicio)}`;
  if (x.estado === "terminado") {
    const c = campeones(filas);
    return c.length === 0 ? "Terminó sin campeón" : `${c.length === 1 ? "Campeón" : "Campeones"}: ${c.map((f) => f.nombre).join(" y ")}`;
  }
  if (x.estado === "en_revision") return `Resultados finales el ${finalesEl(x)}`;
  return yo?.pos ? `Día ${diaDelTorneo(x.periodo, HOY)} de ${x.periodo.dias}` : `Día ${diaDelTorneo(x.periodo, HOY)} de ${x.periodo.dias} · todavía no jugaste`;
}

function FilaMisTorneos({ x }: { x: TorneoProto }) {
  const yo = clasificar(x.totales).find((f) => f.yo);
  return (<a className="jt-to-fila" href={`#torneo/${x.id}`}>
    <span className="jt-to-info">
      <span className="jt-to-torneo-cab"><EstadoChip e={x.estado} /></span>
      <b>{x.nombre}</b>
      <small>{NOMBRE_JUEGO.trivia} · {textoPeriodo(x.periodo)}</small>
      <small className="jt-to-linea">{lineaTorneo(x)}</small>
    </span>
    {yo?.pos && x.estado !== "pendiente" && <span className={`jt-to-lugar${yo.pos === 1 && x.estado === "terminado" ? " jt-to-oro" : ""}`}><b>{yo.pos}.º</b><small>{x.estado === "terminado" ? "puesto final" : "tu puesto"}</small></span>}
  </a>);
}

function MisTorneos({ sesion, lista }: { sesion: boolean; lista: TorneoProto[] }) {
  const mios = lista.filter((x) => participo(x));
  const organizo = mios.filter(soyOrganizador);
  const participoEn = mios.filter((x) => !soyOrganizador(x));
  const puede = puedeCrear(organizo.filter(sinTerminar).length, mios.filter(sinTerminar).length);
  const orden = (a: TorneoProto, b: TorneoProto) => Number(a.estado === "terminado") - Number(b.estado === "terminado") || (a.periodo.inicio < b.periodo.inicio ? 1 : -1);
  return (<>
    <Cabecera migas={["/jugar/trivia", "Trivia Yump"]} kicker={NOMBRE_JUEGO.trivia} titulo="Mis torneos" bajada="Competí con tu gente usando la trivia de cada día." />
    <Subnav />
    <Envoltura>
      {!sesion ? (
        <section className="jt-card jt-to-vacio jt-sec">
          <img src="/juegos/trivia/tito-telefono.webp" alt="" />
          <h2>Para competir necesitás una cuenta</h2>
          <div className="jt-fila-btn" style={{ justifyContent: "center" }}><a className="jt-btn jt-btn-yump" href="#login">Iniciar sesión</a></div>
        </section>
      ) : (<>
        <div className="jt-fila-btn jt-sec">
          {puede ? <a className="jt-btn jt-btn-yump" href="#crear">+ Crear torneo</a> : <button className="jt-btn jt-btn-yump" disabled aria-describedby="limite-crear">+ Crear torneo</button>}
        </div>
        {!puede && <p className="jt-nota" id="limite-crear">Ya organizás {LIMITES.organizados} torneos sin terminar.</p>}
        <section className="jt-sec" aria-labelledby="h-org">
          <h2 className="jt-to-h2" id="h-org">Organizás</h2>
          {organizo.length ? <div className="jt-to-lista">{organizo.sort(orden).map((x) => <FilaMisTorneos key={x.id} x={x} />)}</div> : <p className="jt-to-sub">Todavía no armaste ninguno.</p>}
        </section>
        <section className="jt-sec" aria-labelledby="h-part">
          <h2 className="jt-to-h2" id="h-part">Participás</h2>
          {participoEn.length ? <div className="jt-to-lista">{participoEn.sort(orden).map((x) => <FilaMisTorneos key={x.id} x={x} />)}</div> : <p className="jt-to-sub">Cuando aceptes una invitación, el torneo aparece acá.</p>}
        </section>
      </>)}
    </Envoltura></>);
}

// ---------------------------------------------------------------- Crear torneo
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
  const mios = lista.filter(participo);
  const puede = puedeCrear(mios.filter((x) => soyOrganizador(x) && sinTerminar(x)).length, mios.filter(sinTerminar).length);
  const crear = () => onCrear({
    id: "nuevo", juego: "trivia", nombre: limpio, duracion, periodo: p, estado: "pendiente", organizador: YO,
    token: "Nw4kR8sT1vYb", inscripcionAbierta: true, totales: [{ id: "yo", nombre: YO.nombre, avatar: YO.avatar, aciertos: 0, decimas: 0, partidas: 0, yo: true }], bloqueados: [],
  });
  return (<>
    <Cabecera migas={["#mis-torneos", "Mis torneos"]} kicker={NOMBRE_JUEGO.trivia} titulo="Crear torneo" ilus="claqueta" />
    <Envoltura>
      <form className="jt-card jt-sec" onSubmit={(e) => { e.preventDefault(); if (limpio && puede) crear(); }}>
        <div className="jt-to-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Nombre</label>
          <input id={idNombre} maxLength={LIMITES.nombre} value={nombre} placeholder="Ej.: Semana de cine" onChange={(e) => setNombre(e.target.value)} required /></div>
        <fieldset className="jt-to-campo"><legend>Duración</legend>
          <div className="jt-to-opciones">
            {(["semana", "quincena", "mes"] as Duracion[]).map((d) => (
              <label key={d} className="jt-to-opcion"><input type="radio" name="duracion" checked={duracion === d} onChange={() => setDuracion(d)} />
                <span><b>{DURACION_TXT[d]}</b><small>{d === "semana" ? "7 días" : d === "quincena" ? "15 días" : nombreMes(mes)}</small></span></label>))}
          </div></fieldset>
        {duracion !== "mes" && (
          <div className="jt-to-campo"><label htmlFor={idInicio}>Empieza</label>
            <select id={idInicio} value={inicio} onChange={(e) => setInicio(e.target.value)}>
              {opciones.map((o, i) => <option key={o} value={o}>{fechaCorta(o)}{i === 0 ? " (mañana)" : ""}</option>)}
            </select></div>)}
        <p className="jt-to-resumen-linea" aria-live="polite">{textoPeriodo(p)}</p>
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" type="submit" disabled={!limpio || !puede}>Crear torneo</button><a className="jt-btn jt-btn-sec" href="#mis-torneos">Cancelar</a></div>
        {!puede && <p className="jt-nota">Ya organizás {LIMITES.organizados} torneos sin terminar.</p>}
      </form>
    </Envoltura></>);
}

// ---------------------------------------------------------------- Invitar (sólo en la pantalla del torneo)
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

/** «Invitá a alguien» + «Enviar por WhatsApp». El mensaje completo aprobado viaja en el
 *  botón; no se muestra. Las alternativas aparecen SÓLO si falla la apertura. */
function Invitar({ t, modoWa, avisar }: { t: TorneoProto; modoWa: ModoWa; avisar: (s: string) => void }) {
  const m = mensajeInvitacionTorneo(t.nombre, t.periodo.dias, urlInvitacion(t.token));
  const [resultado, setResultado] = useState<ResultadoWhatsapp | null>(null);
  const [otras, setOtras] = useState(false);
  const [copiaFallo, setCopiaFallo] = useState(false);
  useEffect(() => { setOtras(hayHojaDeCompartir()); }, []);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(mensajeComoTexto(m)); avisar("Mensaje copiado"); } catch { setCopiaFallo(true); }
  };
  const otraApp = async () => {
    const r = await compartirConOtraApp(m);
    if (r === "no-disponible" || r === "error") avisar("No hay otra app disponible: copiá el mensaje");
  };
  const enviar = () => setResultado(modoWa === "bloqueado" ? "bloqueado" : abrirWhatsapp(m, { esNativo: ES_NATIVO }));
  return (<section className="jt-to-invitar jt-sec" aria-label="Invitar">
    <div className="jt-to-invitar-fila">
      <span className="jt-to-invitar-t">Invitá a alguien</span>
      <button type="button" className="jt-btn jt-to-btn-wa jt-btn-ch" onClick={enviar} data-mensaje={mensajeComoTexto(m)}><IconoWa />Enviar por WhatsApp</button>
    </div>
    {resultado === "bloqueado" && (<div className="jt-aviso jt-to-alt" role="alert">
      <p><b>No se pudo abrir WhatsApp.</b> Compartilo de otra forma:</p>
      <div className="jt-fila-btn">
        {otras && <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => void otraApp()}>Otra app</button>}
        <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => void copiar()}>Copiar mensaje</button>
        <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={enviar}>Reintentar</button>
      </div>
      {copiaFallo && <label className="jt-to-campo"><span>No se pudo copiar. Seleccioná el mensaje:</span><textarea readOnly rows={5} value={mensajeComoTexto(m)} onFocus={(e) => e.currentTarget.select()} /></label>}
    </div>)}
  </section>);
}

// ---------------------------------------------------------------- Invitación
const ERRORES: Record<string, [string, string]> = {
  renovado: ["Este enlace ya no funciona", "Pedile el enlace nuevo a quien organiza el torneo."],
  cerradas: ["Las inscripciones están cerradas", "Quien organiza no está sumando gente por ahora."],
  empezado: ["El torneo ya empezó", "Las inscripciones cerraron cuando empezó."],
  lleno: ["El torneo está completo", `Ya tiene ${LIMITES.participantes} participantes.`],
  limite: ["Ya participás en muchos torneos", `Podés estar en ${LIMITES.participaciones} a la vez. Cuando termine alguno, vas a poder entrar.`],
  bloqueado: ["No podés entrar a este torneo", "Quien lo organiza no permite que vuelvas a entrar."],
  terminado: ["El torneo ya terminó", "Ya no suma participantes."],
  "ya-estas": ["Ya participás en este torneo", ""],
};

function Invitacion({ estado, sesion, t }: { estado: string; sesion: boolean; t: TorneoProto }) {
  const err = ERRORES[estado];
  const irALogin = () => { escribirSesion(CLAVE_VOLVER, rutaInvitacion(t.token)); ir("login"); };
  return (<Envoltura>
    <nav className="jt-migas jt-to-migas-sueltas" aria-label="Volver"><Link href="/jugar/trivia">‹ Trivia Yump</Link></nav>
    <section className="jt-to-invitacion">
      <img className="jt-to-inv-fondo" src="/juegos/trivia/fondo-760.webp" alt="" />
      <div className="jt-to-inv-in">
        <div className="jt-to-inv-txt">
          <span className="jt-kicker">{t.organizador.nombre} te invita a un torneo</span>
          <h1 tabIndex={-1}>{t.nombre}</h1>
          <p>{textoPeriodo(t.periodo)}</p>
        </div>
        <img className="jt-to-inv-tito" src="/juegos/trivia/tito-telefono.webp" alt="" />
      </div>
    </section>
    {err ? (
      <section className="jt-card jt-sec" role="alert"><h2 className="jt-to-h2">{err[0]}</h2>{err[1] && <p className="jt-to-sub">{err[1]}</p>}
        <div className="jt-fila-btn">{estado === "ya-estas" ? <a className="jt-btn jt-btn-yump" href={`#torneo/${t.id}`}>Ver el torneo</a> : <Link className="jt-btn jt-btn-sec" href="/jugar/trivia">Ir a Trivia Yump</Link>}</div></section>
    ) : (<>
      <p className="jt-to-sub jt-sec">{NOMBRE_JUEGO.trivia} · empieza el {fechaCorta(t.periodo.inicio)} · {t.totales.length} anotados. Una trivia de cine y series por día, y cada segundo cuenta.</p>
      {sesion ? (
        <div className="jt-fila-btn"><a className="jt-btn jt-btn-yump jt-btn-full" href="#confirmar">Participar</a></div>
      ) : (<>
        <p className="jt-nota">Para competir necesitás una cuenta. Después de entrar volvés acá.</p>
        <div className="jt-to-pila">
          <button type="button" className="jt-btn jt-btn-yump jt-btn-full" onClick={irALogin}>Iniciar sesión para participar</button>
          <button type="button" className="jt-btn jt-btn-sec jt-btn-full" onClick={irALogin}>Crear una cuenta</button>
        </div>
      </>)}
    </>)}
  </Envoltura>);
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
      {destino && <p className="jt-to-sub" data-destino={destino}>Después de entrar volvés a la invitación.</p>}
      <div className="jt-to-campo"><label>Correo</label><input disabled placeholder="Sin datos reales en el prototipo" /></div>
      <div className="jt-to-campo"><label>Contraseña</label><input disabled type="password" placeholder="••••••••" /></div>
      <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" onClick={onEntrar}>Entrar (simulado)</button></div>
    </section>
  </Envoltura>);
}

// ---------------------------------------------------------------- Confirmar participación
function Confirmar({ t, lista, onEntrar }: { t: TorneoProto; lista: TorneoProto[]; onEntrar: () => void }) {
  const lleno = lista.filter((x) => participo(x) && sinTerminar(x)).length >= LIMITES.participaciones;
  return (<>
    <Cabecera migas={["#invitacion/ok", "Invitación"]} kicker={`Torneo · ${NOMBRE_JUEGO.trivia}`} titulo={t.nombre} bajada={`${textoPeriodo(t.periodo)} · organiza ${t.organizador.nombre}`} />
    <Envoltura>
      <section className="jt-card jt-sec">
        <p className="jt-to-sub" style={{ marginTop: 0 }}>Empieza el {fechaCorta(t.periodo.inicio)} a las 00:00. Ya hay {t.totales.length} anotados.</p>
        <p className="jt-to-sub">Sólo te anota en este torneo. Los demás ven tu nombre, tu avatar y tus resultados del torneo.</p>
        <div className="jt-to-pila">
          <button className="jt-btn jt-btn-yump jt-btn-full" onClick={onEntrar} disabled={lleno}>Participar en este torneo</button>
          <Link className="jt-btn jt-btn-sec jt-btn-full" href="/jugar/trivia">Ahora no</Link>
        </div>
      </section>
    </Envoltura></>);
}

// ---------------------------------------------------------------- Pantalla principal del torneo
type Accion = "nombre" | "renovar" | "participantes" | "organizacion" | "cancelar" | "salir";

function Torneo({ t: inicial, modoWa, avisar }: { t: TorneoProto; modoWa: ModoWa; avisar: (s: string) => void }) {
  const [t, setT] = useState(inicial);
  const [dlg, setDlg] = useState<Accion | null>(null);
  const filas = clasificar(t.totales);
  const yo = filas.find((f) => f.yo);
  const org = soyOrganizador(t);
  const conResultados = t.estado !== "pendiente";
  const provisional = t.estado === "activo" || t.estado === "en_revision";
  const c = t.estado === "terminado" ? campeones(filas) : [];
  return (<>
    <Cabecera migas={["#mis-torneos", "Mis torneos"]} kicker={`Torneo · ${NOMBRE_JUEGO.trivia}`} titulo={t.nombre}
      bajada={`${textoPeriodo(t.periodo)} · ${quienOrganiza(t)}`} ilus="ninguna"
      meta={<><EstadoChip e={t.estado} />{org && <OpcionesTorneo t={t} abrir={setDlg} onInscripciones={() => { setT({ ...t, inscripcionAbierta: !t.inscripcionAbierta }); avisar(t.inscripcionAbierta ? "Inscripciones cerradas" : "Inscripciones abiertas"); }} />}</>} />
    <Envoltura>
      <AccionPrincipal t={t} c={c} participa={!!yo} />
      {org && puedeInscribirse(t) && <Invitar key={t.token} t={t} modoWa={modoWa} avisar={avisar} />}

      {conResultados ? (<>
        <div className="jt-rank-top jt-sec">
          <PodioTorneo filas={filas} terminado={t.estado === "terminado"} conCampeon={c.length > 0} />
          <section className="jt-card jt-tabla-card">
            <h2 className="jt-to-h2 jt-to-tabla-t">{provisional ? "Clasificación provisional" : "Clasificación final"}</h2>
            <table className="jt-tabla"><caption className="sr">{provisional ? "Clasificación provisional" : "Clasificación final"} de {t.nombre}</caption>
              <thead><tr><th>#</th><th>Jugador</th><th className="jt-num">Aciertos</th><th className="jt-num">Tiempo</th><th className="jt-num" title="Partidas jugadas">Part.</th></tr></thead>
              <tbody>{filas.map((f) => <Fila key={f.id} f={f} />)}</tbody></table></section>
        </div>
        {yo && (yo.pos
          ? <div className="jt-mi-pos" role="status"><img src={avatarSrc(yo.avatar)} alt="" /><span className="jt-t">{provisional ? "Tu puesto provisional" : "Tu puesto final"}<small>{yo.aciertos} aciertos · {tiempoMes(yo.decimas)}</small></span><b>#{yo.pos}</b></div>
          : <p className="jt-to-sub jt-sec">Todavía no jugaste ningún desafío de este torneo.</p>)}
      </>) : (
        <section className="jt-card jt-sec"><h2 className="jt-to-h2">{filas.length === 1 ? "Por ahora estás vos" : `${filas.length} participantes`}</h2>
          <ul className="jt-to-personas">{filas.map((f) => <li key={f.id}><img src={avatarSrc(f.avatar)} alt="" width={30} height={30} /><span>{f.nombre}{f.yo ? " (vos)" : ""}</span>{f.id === t.organizador.id && <span className="jt-pill">Organiza</span>}</li>)}</ul></section>
      )}

      <ReglasTorneo t={t} />
      {yo && sinTerminar(t) && t.estado !== "en_revision" && (
        <div className="jt-to-pie"><button type="button" className="jt-to-link jt-to-salir" onClick={() => setDlg("salir")}>Salir del torneo</button></div>)}
    </Envoltura>
    {dlg && <DialogoAccion accion={dlg} t={t} setT={setT} cerrar={() => setDlg(null)} abrir={setDlg} avisar={avisar} />}
  </>);
}

/** Lo que se puede hacer ahora: jugar, esperar el inicio o ver los resultados. */
function AccionPrincipal({ t, c, participa }: { t: TorneoProto; c: FilaTorneo[]; participa: boolean }) {
  if (t.estado === "pendiente") {
    const faltan = diasEntre(HOY, t.periodo.inicio);
    return <section className="jt-card jt-sec jt-to-accion"><h2 className="jt-to-h2">Empieza el {fechaCorta(t.periodo.inicio)} a las 00:00</h2><p className="jt-to-sub">{faltan === 1 ? "Falta 1 día." : `Faltan ${faltan} días.`}</p></section>;
  }
  if (t.estado === "activo") {
    const dia = diaDelTorneo(t.periodo, HOY) ?? 1;
    return (<section className="jt-card jt-sec jt-to-accion">
      <div className="jt-to-prog" role="progressbar" aria-label="Avance del torneo" aria-valuemin={1} aria-valuemax={t.periodo.dias} aria-valuenow={dia}><span style={{ width: `${(dia / t.periodo.dias) * 100}%` }} /><b>Día {dia} de {t.periodo.dias}</b></div>
      {participa && <div className="jt-fila-btn"><Link className="jt-btn jt-btn-yump" href="/jugar/trivia">Jugar el desafío de hoy</Link></div>}
    </section>);
  }
  if (t.estado === "en_revision") return <p className="jt-aviso jt-sec" role="status">Resultados finales el {finalesEl(t)}.</p>;
  return <BannerCampeon t={t} c={c} />;
}

/** El campeón lo determina Yump al cierre: no hay ninguna acción humana acá. */
function BannerCampeon({ t, c }: { t: TorneoProto; c: FilaTorneo[] }) {
  if (!c.length) return <p className="jt-aviso jt-sec">Este torneo terminó sin campeón.</p>;
  return (<section className="jt-to-campeon jt-sec">
    <Medalla />
    <div><span className="jt-kicker">{c.length > 1 ? "Campeones del torneo" : "Campeón del torneo"}</span>
      <h2>{c.map((x) => x.nombre).join(" y ")}</h2>
      <p>{c[0].aciertos} aciertos · {tiempoMes(c[0].decimas)}{c.length > 1 ? " · empate exacto" : ""} · {t.nombre}</p></div>
  </section>);
}

function Medalla({ enAvatar = false }: { enAvatar?: boolean }) {
  return <span className={`jt-to-medalla${enAvatar ? " jt-to-medalla-av" : ""}`} role="img" aria-label="Medalla del torneo"><span aria-hidden="true">🎬</span></span>;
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

/** Podio: llamita del líder provisional mientras se juega o finaliza; al terminar, la
 *  MEDALLA plateada (nunca el trofeo dorado del Don Tito de Oro), sólo si hay campeón. */
function PodioTorneo({ filas, terminado, conCampeon }: { filas: FilaTorneo[]; terminado: boolean; conCampeon: boolean }) {
  const top = filas.filter((f) => f.pos !== null).slice(0, 3);
  const orden = [top[1], top[0], top[2]].filter(Boolean).map((f) => ({ f, lugar: top.indexOf(f) + 1 }));
  if (!orden.length) return null;
  return (<section className="jt-podio-card" aria-label="Podio">
    <span className="jt-kicker">{terminado ? "Podio final" : "Así va el torneo"}</span>
    <div className="jt-podio">{orden.map(({ f, lugar }) => (
      <div key={f.id} className={`jt-escalon jt-p${lugar}`}>
        <div className="jt-to-av-medalla"><AvatarConTrofeo avatar={f.avatar} trofeo={false} lider={!terminado && f.pos === 1} />{terminado && conCampeon && f.pos === 1 && <Medalla enAvatar />}</div>
        <div className="jt-nom">{f.nombre}</div><div className="jt-pts">{f.aciertos} aciertos</div>
        {f.pos === 1 && <div className="jt-lider-txt">{terminado ? (conCampeon ? "Campeón" : "1.º") : "Líder provisional"}</div>}
        <div className="jt-bloque">{f.pos}</div></div>))}</div>
  </section>);
}

/** ÚNICO lugar con la explicación del torneo, cerrado por defecto. */
function ReglasTorneo({ t }: { t: TorneoProto }) {
  const [abierto, setAbierto] = useState(false);
  const panel = useId();
  return (<section className={`resenas jt-reglas jt-sec${abierto ? " abierto" : ""}`}>
    <button type="button" className="resenas-cab" aria-expanded={abierto} aria-controls={panel} onClick={() => setAbierto((a) => !a)}>
      <span className="resenas-t">Cómo funciona el torneo</span>
      <svg className="resenas-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    {abierto && (<div id={panel} className="jt-reglas-cuerpo" role="region" aria-label="Cómo funciona el torneo"><ul>
      <li>Sumate antes del inicio. Las inscripciones cierran cuando empieza el torneo.</li>
      <li>Del {fechaCorta(t.periodo.inicio)} al {fechaCorta(t.periodo.fin)}, jugá la trivia diaria con tu cuenta. No tenés que jugar otra partida: tu resultado suma en este torneo y en el ranking general de la trivia.</li>
      <li>Gana quien acumule más respuestas correctas. Si hay empate, gana quien haya tardado menos en total, incluyendo las respuestas incorrectas y las preguntas sin responder.</li>
      <li>Si también empatan en tiempo, comparten el puesto. Si quedan primeros, comparten la medalla.</li>
      <li>Cuando se confirman los resultados finales, Yump anuncia automáticamente al campeón.</li>
      <li>Jugar sin iniciar sesión y las partidas del archivo no suman.</li>
    </ul></div>)}
  </section>);
}

// ---------------------------------------------------------------- Opciones del torneo (sólo quien organiza)
function OpcionesTorneo({ t, abrir, onInscripciones }: { t: TorneoProto; abrir: (a: Accion) => void; onInscripciones: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const idMenu = useId();
  const items: [string, () => void][] = [];
  if (t.estado === "pendiente") items.push(["Cambiar el nombre", () => abrir("nombre")]);
  // La inscripción cierra al empezar (27/11): inscripciones y enlace sólo antes del inicio.
  if (t.estado === "pendiente") {
    items.push([t.inscripcionAbierta ? "Cerrar inscripciones" : "Abrir inscripciones", onInscripciones]);
    items.push(["Renovar el enlace", () => abrir("renovar")]);
  }
  if (t.estado === "pendiente" || t.estado === "activo") items.push(["Participantes", () => abrir("participantes")]);
  if (sinTerminar(t)) items.push(["Pasar la organización", () => abrir("organizacion")]);
  if (t.estado === "pendiente") items.push(["Cancelar el torneo", () => abrir("cancelar")]);
  useEffect(() => {
    if (!abierto) return;
    menu.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const fuera = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node) && !boton.current?.contains(e.target as Node)) setAbierto(false); };
    const mover = () => setAbierto(false);
    document.addEventListener("mousedown", fuera);
    window.addEventListener("scroll", mover, { passive: true });
    window.addEventListener("resize", mover);
    return () => { document.removeEventListener("mousedown", fuera); window.removeEventListener("scroll", mover); window.removeEventListener("resize", mover); };
  }, [abierto]);
  if (!items.length) return null;
  const cerrar = () => { setAbierto(false); boton.current?.focus(); };
  const activar = (i: number) => { setAbierto(false); items[i]?.[1](); };
  const teclas = (e: React.KeyboardEvent) => {
    const bs = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = bs.indexOf(document.activeElement as HTMLButtonElement);
    // Enter se resuelve acá y en keydown (preventDefault evita el click nativo): si no, el
    // mismo Enter activaba también el botón que recibe el foco en el diálogo recién abierto.
    if (e.key === "Enter" && i >= 0) { e.preventDefault(); activar(i); }
    else if (e.key === " ") e.preventDefault();
    else if (e.key === "Escape") { e.preventDefault(); cerrar(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); bs[(i + 1) % bs.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length]?.focus(); }
  };
  return (<div className="jt-to-opc">
    <button ref={boton} type="button" className="jt-to-opc-btn" aria-label="Opciones del torneo" aria-haspopup="menu" aria-expanded={abierto} aria-controls={idMenu} onClick={() => {
      // Posición fija calculada desde el botón: la cabecera recorta lo que sobresale (overflow).
      const r = boton.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 236)) });
      setAbierto((a) => !a);
    }}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="5" cy="12" r="2" fill="currentColor" /><circle cx="12" cy="12" r="2" fill="currentColor" /><circle cx="19" cy="12" r="2" fill="currentColor" /></svg>
    </button>
    {abierto && (<div ref={menu} id={idMenu} className="jt-to-menu" role="menu" aria-label="Opciones del torneo" style={pos ?? undefined} onKeyDown={teclas}
      onKeyUp={(e) => { if (e.key === " ") { const bs = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])]; const i = bs.indexOf(document.activeElement as HTMLButtonElement); if (i >= 0) { e.preventDefault(); activar(i); } } }}>
      {items.map(([txt, fn]) => <button key={txt} type="button" role="menuitem" onClick={() => { setAbierto(false); fn(); }}>{txt}</button>)}
    </div>)}
  </div>);
}

function DialogoAccion({ accion, t, setT, cerrar, abrir, avisar }: { accion: Accion; t: TorneoProto; setT: (x: TorneoProto) => void; cerrar: () => void; abrir: (a: Accion) => void; avisar: (s: string) => void }) {
  const [nombre, setNombre] = useState(t.nombre);
  const [quitar, setQuitar] = useState<string | null>(null);
  const [nuevoOrg, setNuevoOrg] = useState("");
  const idNombre = useId();
  const otros = t.totales.filter((j) => !j.yo);
  // En las confirmaciones, el foco inicial va a «Volver» (la opción que no cambia nada):
  // así un Enter de más nunca ejecuta la acción peligrosa.
  const confirmacion = accion === "renovar" || accion === "cancelar" || accion === "salir";
  const pie = (ok: string, fn: () => void, deshabilitado = false) => (<div className="jt-fila-btn">
    <button type="button" className="jt-btn jt-btn-yump jt-btn-ch" onClick={fn} disabled={deshabilitado}>{ok}</button>
    <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={cerrar} data-autofocus={confirmacion || undefined}>Volver</button></div>);
  const hecho = (txt: string, x?: TorneoProto) => { if (x) setT(x); avisar(txt); cerrar(); };
  switch (accion) {
    case "nombre": return (<Dialogo titulo="Cambiar el nombre" onCerrar={cerrar}>
      <div className="jt-to-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Nombre</label><input id={idNombre} maxLength={LIMITES.nombre} value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
      {pie("Guardar", () => hecho("Nombre guardado", { ...t, nombre: nombre.trim() }), !nombre.trim())}</Dialogo>);
    case "renovar": return (<Dialogo titulo="¿Renovar el enlace?" onCerrar={cerrar}>
      <p className="jt-to-sub">El enlace actual deja de funcionar. Quienes ya entraron siguen en el torneo.</p>
      {pie("Renovar", () => hecho("Enlace renovado", { ...t, token: "Rn7pQ2xW9cLd" }))}</Dialogo>);
    case "cancelar": return (<Dialogo titulo="¿Cancelar el torneo?" onCerrar={cerrar}>
      <p className="jt-to-sub">Todavía no empezó, así que no hay resultados. El enlace deja de funcionar.</p>
      {pie("Cancelar el torneo", () => hecho("Torneo cancelado (simulado)"))}</Dialogo>);
    case "organizacion": return (<Dialogo titulo="Pasar la organización" onCerrar={cerrar}>
      <div className="jt-to-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Quién organiza ahora</label>
        <select id={idNombre} value={nuevoOrg} onChange={(e) => setNuevoOrg(e.target.value)}><option value="">Elegí a alguien</option>{otros.map((j) => <option key={j.id} value={j.id}>{j.nombre}</option>)}</select></div>
      <p className="jt-to-sub">Seguís participando.</p>
      {pie("Pasar la organización", () => { const j = otros.find((x) => x.id === nuevoOrg)!; hecho(`Ahora organiza ${j.nombre}`, { ...t, organizador: { id: j.id, nombre: j.nombre ?? "", avatar: j.avatar ?? "dontito" } as Persona }); }, !nuevoOrg)}</Dialogo>);
    case "participantes": return (<Dialogo titulo={`Participantes · ${t.totales.length}`} onCerrar={cerrar}>
      <ul className="jt-to-personas">{t.totales.map((j) => (<li key={j.id}><img src={avatarSrc(j.avatar)} alt="" width={30} height={30} /><span>{j.nombre}{j.yo ? " (vos)" : ""}</span>
        {!j.yo && (quitar === j.id
          ? <span className="jt-to-quitar"><button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => { setQuitar(null); hecho(`Quitaste a ${j.nombre}. No puede volver a entrar.`, { ...t, totales: t.totales.filter((x) => x.id !== j.id), bloqueados: [...t.bloqueados, { id: j.id, nombre: j.nombre ?? "", avatar: j.avatar ?? "dontito" }] }); }}>Confirmar</button><button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setQuitar(null)}>No</button></span>
          : <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" aria-label={`Quitar a ${j.nombre}`} onClick={() => setQuitar(j.id)}>Quitar</button>)}</li>))}</ul>
      {quitar && <p className="jt-to-sub" role="status">Sale de la tabla y no puede volver a entrar hasta que lo desbloquees.</p>}
      {t.bloqueados.length > 0 && (<><h3 className="jt-to-h3">No pueden volver a entrar</h3>
        <ul className="jt-to-personas">{t.bloqueados.map((i) => <li key={i.id}><img src={avatarSrc(i.avatar)} alt="" width={30} height={30} /><span>{i.nombre}</span><button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => hecho(`${i.nombre} puede volver a entrar`, { ...t, bloqueados: t.bloqueados.filter((x) => x.id !== i.id) })}>Desbloquear</button></li>)}</ul></>)}
      <div className="jt-fila-btn"><button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={cerrar}>Cerrar</button></div></Dialogo>);
    case "salir": return soyOrganizador(t)
      ? (<Dialogo titulo="Antes de salir" onCerrar={cerrar}>
        <p className="jt-to-sub">Organizás este torneo. Para salir, primero pasá la organización a otra persona.</p>
        {pie("Pasar la organización", () => abrir("organizacion"), otros.length === 0)}</Dialogo>)
      : (<Dialogo titulo="¿Salir del torneo?" onCerrar={cerrar}>
        <p className="jt-to-sub">Dejás de aparecer en la tabla. Tus partidas siguen contando en el ranking general. Podés volver con el enlace mientras el torneo siga.</p>
        {pie("Salir", () => { hecho(`Saliste de «${t.nombre}» (simulado)`); ir("mis-torneos"); })}</Dialogo>);
  }
}
