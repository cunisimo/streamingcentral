"use client";
// «Yump Play» · etapa 3: la pantalla principal de UN torneo (`/jugar/torneos/torneo/?id=`).
// Jerarquía (27/11, ajustada el 05/12): bienvenida (programado o en juego) · fechas y estado
// como datos secundarios · la acción de la trivia diaria · clasificación y tu puesto ·
// «Cómo funciona el torneo» · «Salir del torneo» al final. Finalizando: resultados
// provisionales y cuándo son definitivos. Terminado: campeón y clasificación final, sin
// invitación a jugar. Dentro del torneo se juega LA MISMA trivia diaria: nunca se promete que
// sume a un torneo que no empezó o que ya terminó. La
// invitación es UN botón en la cabecera («Invitar a alguien», junto a las opciones) mientras el
// torneo admita inscripciones (también en juego, 05/12) y la administración, en «Opciones del torneo». El campeón lo
// determina Yump al cierre: no hay ninguna acción para elegirlo. Se lee al abrir y
// después de cada acción; nunca en segundo plano.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useId, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { ES_NATIVO } from "@/lib/plataforma";
import { LIMITES, NOMBRE_JUEGO, abrirWhatsapp, diaDelTorneo, diasEntre, fechaCorta, textoPeriodo } from "@/lib/torneos/torneo-nucleo";
import type { TorneoDetalle } from "@/lib/torneos/tipos";
import { mensajeTorneo } from "@/lib/torneos/mensajes";
import { tiempoMes } from "@/lib/trivia/ranking-nucleo";
import { pasoAlReanudar } from "@/lib/trivia/juego-nucleo";
import { avatarSrc, useClienteTrivia } from "@/components/juegos/trivia/RankingPiezas";
import NavYump from "@/components/juegos/NavYump";
import {
  Cabecera, Cargando, Dialogo, Envoltura, EstadoChip, FilaTabla, InvitarAlternativas, InvitarBoton, Medalla, OpcionesTorneo,
  PodioTorneo, ReglasTorneo, Toast, finalesEl, mensajeInvitar, nombreDe, useAviso,
} from "./TorneoPiezas";

type Accion = "nombre" | "renovar" | "participantes" | "organizacion" | "cancelar" | "salir";
type Api = ReturnType<typeof useClienteTrivia>;

function TorneoDesdeQuery() {
  const id = useSearchParams().get("id") ?? "";
  return /^[0-9a-f-]{36}$/i.test(id) ? <Torneo id={id.toLowerCase()} /> : <SinTorneo texto="Este torneo no existe o fue cancelado." />;
}

export default function TorneoPantalla() {
  // `useSearchParams` exige <Suspense> bajo `output: "export"`.
  return <Suspense fallback={<div className="jt"><Envoltura><Cargando /></Envoltura></div>}><TorneoDesdeQuery /></Suspense>;
}

function SinTorneo({ texto }: { texto: string }) {
  return (<div className="jt"><NavYump volver="/jugar/torneos" /><Cabecera kicker={NOMBRE_JUEGO.trivia} titulo="Torneo" ilus="ninguna" />
    <Envoltura><div className="jt-aviso jt-sec" role="alert">{texto}</div>
      <div className="jt-fila-btn"><Link className="jt-btn jt-btn-sec" href="/jugar/torneos">Ir a Mis torneos</Link></div></Envoltura></div>);
}

function Torneo({ id }: { id: string }) {
  const api = useClienteTrivia();
  const { user, ready } = useAuth();
  const [t, setT] = useState<TorneoDetalle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Accion | null>(null);
  const [aviso, avisar] = useAviso();
  const [waFallo, setWaFallo] = useState(false);
  const cargar = useCallback(() => api.torneo(id).then((x) => { setT(x); setError(null); }).catch((e) => setError(mensajeTorneo(e))), [api, id]);
  useEffect(() => { if (ready && user) void cargar(); }, [ready, user, cargar]);

  if (ready && !user) return <SinTorneo texto="Para ver el torneo necesitás iniciar sesión." />;
  if (error && !t) return <SinTorneo texto={error} />;
  if (!t) return <div className="jt"><NavYump volver="/jugar/torneos" /><Envoltura><Cargando /></Envoltura></div>;

  const org = t.soy_organizador;
  const conResultados = t.estado !== "pendiente";
  const provisional = t.estado === "activo" || t.estado === "en_revision";
  const terminado = t.estado === "terminado";
  const yo = t.filas.find((f) => f.yo);
  const quienOrganiza = org ? "Organizás vos" : `Organiza ${nombreDe(t.organizador)}`;

  /** Ejecuta una acción de la base y vuelve a leer el torneo; los rechazos se explican. */
  const hacer = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); avisar(ok); setDlg(null); await cargar(); }
    catch (e) { avisar(mensajeTorneo(e)); }
  };
  const items: [string, () => void][] = [];
  // Inscripciones y enlace: hasta el final del último día (programado o en juego).
  const admite = t.estado === "pendiente" || t.estado === "activo";
  if (org && t.estado === "pendiente") items.push(["Cambiar el nombre", () => setDlg("nombre")]);
  if (org && admite) {
    items.push([t.inscripcion_abierta ? "Cerrar inscripciones" : "Abrir inscripciones",
      () => void hacer(() => api.torneoInscripciones(t.id, !t.inscripcion_abierta), t.inscripcion_abierta ? "Inscripciones cerradas" : "Inscripciones abiertas")]);
    items.push(["Renovar el enlace", () => setDlg("renovar")]);
  }
  if (org && t.estado === "pendiente") items.push(["Participantes", () => setDlg("participantes")]);
  if (org && !terminado) items.push(["Pasar la organización", () => setDlg("organizacion")]);
  if (org && t.estado === "pendiente") items.push(["Cancelar el torneo", () => setDlg("cancelar")]);

  const bienvenida = t.estado === "pendiente" || t.estado === "activo";
  // La invitación (mensaje aprobado + enlace existente) sólo mientras admita incorporaciones.
  const invitacion = org && t.inscripcion_efectiva && t.token ? mensajeInvitar(t.nombre, t.dias, t.token) : null;
  return (<div className="jt"><NavYump volver="/jugar/torneos" />
    <Cabecera kicker={`Torneo · ${NOMBRE_JUEGO[t.juego]}`}
      titulo={bienvenida ? `Bienvenido al torneo “${t.nombre}”` : t.nombre}
      bajada={bienvenida ? "Poné a prueba tu lado cinéfilo. Cada acierto suma y cada segundo cuenta." : undefined} ilus="ninguna"
      meta={<><EstadoChip e={t.estado} /><span className="jt-to-cab-dato">{textoPeriodo(t)} · {quienOrganiza}</span>
        {(invitacion || (org && items.length > 0)) && <div className="jt-to-cab-acc">
          {invitacion && <InvitarBoton m={invitacion} onBloqueado={() => setWaFallo(true)} />}
          {org && <OpcionesTorneo items={items} />}</div>}</>} />
    <Envoltura>
      {invitacion && waFallo && <InvitarAlternativas m={invitacion} avisar={avisar} reintentar={() => { if (abrirWhatsapp(invitacion, { esNativo: ES_NATIVO }) === "abierto") setWaFallo(false); }} />}
      <AccionPrincipal t={t} participa={t.participo} />

      {conResultados ? (<>
        <div className="jt-rank-top jt-sec">
          <PodioTorneo filas={t.filas} terminado={terminado} conCampeon={t.campeones.length > 0} />
          <section className="jt-card jt-tabla-card">
            <h2 className="jt-to-h2 jt-to-tabla-t">{provisional ? "Clasificación provisional" : "Clasificación final"}</h2>
            <table className="jt-tabla"><caption className="sr">{provisional ? "Clasificación provisional" : "Clasificación final"} de {t.nombre}</caption>
              <thead><tr><th>#</th><th>Jugador</th><th className="jt-num">Aciertos</th><th className="jt-num">Tiempo</th><th className="jt-num" title="Partidas jugadas">Part.</th></tr></thead>
              <tbody>{t.filas.map((f, i) => <FilaTabla key={`${i}-${f.nombre}`} f={f} />)}</tbody></table></section>
        </div>
        {yo && (yo.pos
          ? <div className="jt-mi-pos" role="status"><img src={avatarSrc(yo.avatar)} alt="" /><span className="jt-t">{provisional ? "Tu puesto provisional" : "Tu puesto final"}<small>{yo.aciertos} aciertos · {tiempoMes(yo.decimas)}</small></span><b>#{yo.pos}</b></div>
          : <p className="jt-to-sub jt-sec">Todavía no jugaste ningún desafío de este torneo.</p>)}
      </>) : (
        <section className="jt-card jt-sec"><h2 className="jt-to-h2">{t.filas.length === 1 ? "Por ahora estás vos" : `${t.filas.length} participantes`}</h2>
          <ul className="jt-to-personas">{t.filas.map((f, i) => <li key={`${i}-${f.nombre}`}><img src={avatarSrc(f.avatar, f.eliminada)} alt="" width={30} height={30} /><span>{nombreDe(f)}{f.yo ? " (vos)" : ""}</span>{f.organiza && <span className="jt-pill">Organiza</span>}</li>)}</ul></section>
      )}

      <ReglasTorneo t={t} />
      {t.participo && !terminado && (
        <div className="jt-to-pie"><button type="button" className="jt-to-link jt-to-salir" onClick={() => setDlg("salir")}>Salir del torneo</button></div>)}
    </Envoltura>
    {dlg && <DialogoAccion accion={dlg} t={t} api={api} hacer={hacer} avisar={avisar} cerrar={() => setDlg(null)} abrir={setDlg} />}
    <Toast texto={aviso} />
  </div>);
}

/** Lo que se puede hacer ahora: esperar el inicio, jugar o ver los resultados. */
function AccionPrincipal({ t, participa }: { t: TorneoDetalle; participa: boolean }) {
  if (t.estado === "pendiente") {
    const faltan = diasEntre(t.hoy, t.inicio);
    return <section className="jt-card jt-sec jt-to-accion"><h2 className="jt-to-h2">Empieza el {fechaCorta(t.inicio)} a las 00:00</h2><p className="jt-to-sub">{faltan === 1 ? "Falta 1 día." : `Faltan ${faltan} días.`} Hasta entonces, la trivia diaria no suma a este torneo.</p></section>;
  }
  if (t.estado === "activo") {
    const dia = diaDelTorneo(t, t.hoy) ?? 1;
    return (<section className="jt-card jt-sec jt-to-accion">
      <div className="jt-to-prog" role="progressbar" aria-label="Avance del torneo" aria-valuemin={1} aria-valuemax={t.dias} aria-valuenow={dia}><span style={{ width: `${(dia / t.dias) * 100}%` }} /><b>Día {dia} de {t.dias}</b></div>
      {participa && <TriviaDeHoy />}
    </section>);
  }
  if (t.estado === "en_revision") return <p className="jt-aviso jt-sec" role="status">Finalizando: la clasificación es provisional. Resultados finales el {finalesEl(t)}.</p>;
  if (!t.campeones.length) return <p className="jt-aviso jt-sec">Este torneo terminó sin campeón.</p>;
  const c = t.campeones;
  return (<section className="jt-to-campeon jt-sec">
    <Medalla />
    <div><span className="jt-kicker">{c.length > 1 ? "Campeones del torneo" : "Campeón del torneo"}</span>
      <h2>{c.map(nombreDe).join(" y ")}</h2>
      <p>{c[0].aciertos} aciertos · {tiempoMes(c[0].decimas)}{c.length > 1 ? " · empate exacto" : ""} · {t.nombre}</p></div>
  </section>);
}

function DialogoAccion({ accion, t, api, hacer, avisar, cerrar, abrir }: {
  accion: Accion; t: TorneoDetalle; api: Api; hacer: (fn: () => Promise<unknown>, ok: string) => Promise<void>; avisar: (s: string) => void;
  cerrar: () => void; abrir: (a: Accion) => void;
}) {
  const router = useRouter();
  const [nombre, setNombre] = useState(t.nombre);
  const [quitar, setQuitar] = useState<string | null>(null);
  const [nuevoOrg, setNuevoOrg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const idNombre = useId();
  const otros = t.filas.filter((f) => !f.yo && f.id);
  // En las confirmaciones, el foco inicial va a «Volver» (la opción que no cambia nada).
  const confirmacion = accion === "renovar" || accion === "cancelar" || accion === "salir";
  const correr = async (fn: () => Promise<unknown>, ok: string) => { setOcupado(true); await hacer(fn, ok); setOcupado(false); };
  const pie = (ok: string, fn: () => void, deshabilitado = false) => (<div className="jt-fila-btn">
    <button type="button" className="jt-btn jt-btn-yump jt-btn-ch" onClick={fn} disabled={deshabilitado || ocupado}>{ok}</button>
    <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={cerrar} data-autofocus={confirmacion || undefined}>Volver</button></div>);
  switch (accion) {
    case "nombre": return (<Dialogo titulo="Cambiar el nombre" onCerrar={cerrar}>
      <div className="jt-to-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Nombre</label><input id={idNombre} maxLength={LIMITES.nombre} value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
      {pie("Guardar", () => void correr(() => api.torneoRenombrar(t.id, nombre.trim()), "Nombre guardado"), !nombre.trim())}</Dialogo>);
    case "renovar": return (<Dialogo titulo="¿Renovar el enlace?" onCerrar={cerrar}>
      <p className="jt-to-sub">El enlace actual deja de funcionar. Quienes ya entraron siguen en el torneo.</p>
      {pie("Renovar", () => void correr(() => api.torneoRenovarEnlace(t.id), "Enlace renovado"))}</Dialogo>);
    case "cancelar": return (<Dialogo titulo="¿Cancelar el torneo?" onCerrar={cerrar}>
      <p className="jt-to-sub">Todavía no empezó, así que no hay resultados. El enlace deja de funcionar.</p>
      {pie("Cancelar el torneo", () => { setOcupado(true); api.torneoCancelar(t.id).then(() => router.push("/jugar/torneos")).catch((e) => { setOcupado(false); avisar(mensajeTorneo(e)); }); })}</Dialogo>);
    case "organizacion": return (<Dialogo titulo="Pasar la organización" onCerrar={cerrar}>
      <div className="jt-to-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Quién organiza ahora</label>
        <select id={idNombre} value={nuevoOrg} onChange={(e) => setNuevoOrg(e.target.value)}><option value="">Elegí a alguien</option>{otros.map((j) => <option key={j.id!} value={j.id!}>{nombreDe(j)}</option>)}</select></div>
      <p className="jt-to-sub">{otros.length ? "Seguís participando." : "Todavía no hay otra persona en el torneo."}</p>
      {pie("Pasar la organización", () => { const j = otros.find((x) => x.id === nuevoOrg); if (j) void correr(() => api.torneoTransferir(t.id, nuevoOrg), `Ahora organiza ${nombreDe(j)}`); }, !nuevoOrg)}</Dialogo>);
    case "participantes": return (<Dialogo titulo={`Participantes · ${t.participantes} de ${t.max_participantes}`} onCerrar={cerrar}>
      <ul className="jt-to-personas">{t.filas.map((j, i) => (<li key={`${i}-${j.nombre}`}><img src={avatarSrc(j.avatar, j.eliminada)} alt="" width={30} height={30} /><span>{nombreDe(j)}{j.yo ? " (vos)" : ""}</span>
        {!j.yo && j.id && (quitar === j.id
          ? <span className="jt-to-quitar"><button type="button" className="jt-btn jt-btn-sec jt-btn-ch" disabled={ocupado} onClick={() => { setQuitar(null); void correr(() => api.torneoQuitar(t.id, j.id!), `Quitaste a ${nombreDe(j)}. No puede volver a entrar.`); }}>Confirmar</button><button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={() => setQuitar(null)}>No</button></span>
          : <button type="button" className="jt-btn jt-btn-sec jt-btn-ch" aria-label={`Quitar a ${nombreDe(j)}`} onClick={() => setQuitar(j.id)}>Quitar</button>)}</li>))}</ul>
      {quitar && <p className="jt-to-sub" role="status">Sale del torneo y no puede volver a entrar hasta que lo desbloquees.</p>}
      {(t.bloqueados?.length ?? 0) > 0 && (<><h3 className="jt-to-h3">No pueden volver a entrar</h3>
        <ul className="jt-to-personas">{t.bloqueados!.map((b) => <li key={b.id}><img src={avatarSrc(b.avatar, b.eliminada)} alt="" width={30} height={30} /><span>{nombreDe(b)}</span><button type="button" className="jt-btn jt-btn-sec jt-btn-ch" disabled={ocupado} onClick={() => void correr(() => api.torneoDesbloquear(t.id, b.id), `${nombreDe(b)} puede volver a entrar`)}>Desbloquear</button></li>)}</ul></>)}
      <div className="jt-fila-btn"><button type="button" className="jt-btn jt-btn-sec jt-btn-ch" onClick={cerrar}>Cerrar</button></div></Dialogo>);
    case "salir": {
      if (t.soy_organizador) return (<Dialogo titulo="Antes de salir" onCerrar={cerrar}>
        <p className="jt-to-sub">Organizás este torneo. Para salir, primero pasá la organización a otra persona.</p>
        {pie("Pasar la organización", () => abrir("organizacion"), otros.length === 0)}</Dialogo>);
      const antes = t.estado === "pendiente";
      return (<Dialogo titulo="¿Salir del torneo?" onCerrar={cerrar}>
        <p className="jt-to-sub">{antes
          ? "Dejás de participar. Podés volver con el enlace mientras las inscripciones sigan abiertas."
          : "Salir es definitivo: dejás de aparecer en la clasificación de este torneo y no podés volver a entrar, aunque las inscripciones sigan abiertas. Tus resultados en el ranking general no cambian."}</p>
        {pie("Salir", () => { setOcupado(true); api.torneoSalir(t.id).then(() => router.push("/jugar/torneos")).catch((e) => { setOcupado(false); avisar(mensajeTorneo(e)); }); })}</Dialogo>);
    }
  }
}

/** La trivia diaria dentro de un torneo en juego: la MISMA de la portada, con el botón según
 *  tu estado real de hoy (una lectura al abrir el torneo; nada en segundo plano). */
function TriviaDeHoy() {
  const api = useClienteTrivia();
  const [e, setE] = useState<"libre" | "empezada" | "terminada" | "sin-desafio" | null>(null);
  useEffect(() => {
    let vivo = true;
    api.hoy().then(async (h) => {
      if (!h.hay_desafio || !h.activa) return "sin-desafio" as const;
      if (!h.partida) return "libre" as const;
      // El mismo criterio que la portada (lib/trivia/juego-nucleo.ts): `cerrada` es el cierre del
      // desafío (00:30), no el fin de la partida.
      return pasoAlReanudar(await api.estado(h.partida)).tipo === "resultado" ? "terminada" as const : "empezada" as const;
    }).then((x) => { if (vivo) setE(x); }).catch(() => { if (vivo) setE("libre"); });
    return () => { vivo = false; };
  }, [api]);
  if (!e) return null;
  if (e === "sin-desafio") return <p className="jt-to-sub">Hoy no hay trivia nueva: este día no suma a nadie.</p>;
  const [texto, href] = e === "libre" ? ["Jugar la trivia de hoy", "/jugar/trivia"] : e === "empezada" ? ["Continuar trivia", "/jugar/trivia?vista=partida&seguir=1"] : ["Ver mi resultado", "/jugar/trivia?vista=resultado"];
  return (<>
    <p className="jt-to-sub">{e === "terminada" ? "Ya completaste la trivia de hoy: tu resultado ya suma en este torneo." : "Tu resultado de la trivia de hoy suma en este torneo y en el ranking del mes."}</p>
    <div className="jt-fila-btn"><Link className="jt-btn jt-btn-yump" href={href}>{texto}</Link></div>
  </>);
}
