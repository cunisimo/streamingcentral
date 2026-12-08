"use client";
// «Yump Play» · Trivia Yump: PORTADA, PARTIDA y RESULTADO separados (05/12/2026).
//   - /jugar/trivia                 → portada: encabezado, el desafío de hoy con su acción,
//                                     «Cómo se juega», Mis torneos y el ranking corto;
//   - /jugar/trivia?vista=partida   → la partida (sólo si ya está empezada: nunca arranca sola);
//   - /jugar/trivia?vista=resultado → el resultado completo (sólo si la partida terminó).
// Todo enlace «Trivia Yump» lleva a la portada; la portada NUNCA muestra sola el resumen de las
// cinco respuestas. Volver del resultado deja la portada en el estado «completado».
//
// Lo que NO cambió (conectado como antes):
//   - cuenta: partida competitiva en la base (migración 026, directo por Supabase);
//   - invitado (P-10): servicio real sin escribir en la base (token firmado) y bloqueo diario
//     LOCAL (lib/trivia/intentos-nucleo.ts), que no se borra al cerrar sesión;
//   - desafío de ayer hasta las 00:30 (P-04), interruptor del área (E-07), archivo (E-05);
//   - precedencia (P-10): 1) la competitiva de la cuenta; 2) el intento de invitado de este
//     dispositivo; 3) sin sesión, si el dispositivo ya compitió, no hay intento de invitado;
//     4) libre;
//   - enlace compartido (`?desafio=<id>`): si es el vigente, se decide como siempre (nunca da un
//     segundo intento); si ya cerró, sólo práctica en el archivo; si no está, se ofrece el de hoy.
// Salir durante una partida NO la reinicia ni la duplica: el reloj y las respuestas viven en el
// servidor (o en el token del invitado). Al volver, la portada ofrece «Continuar trivia».
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { supabaseBrowser } from "@/lib/supabase";
import { clienteTrivia, type Hoy, type ResultadoListo } from "@/lib/trivia/cliente";
import { decidirIntento, leerIntentos, marcarInicioCuenta, registrarInicioInvitado, type Store } from "@/lib/trivia/intentos-nucleo";
import { PREGUNTAS, desafioPedido, msHastaReintentar, pasoAlReanudar, type Paso } from "@/lib/trivia/juego-nucleo";
import { juegoDeCuenta, juegoDeInvitado, pasoInvitado, type Juego } from "@/lib/trivia/juegos-motor";
import { formatearDecimas } from "@/lib/trivia/tiempo-nucleo";
import Recorrido, { Boleto, ResultadoTrivia, fechaCorta, mensajeDe } from "./Recorrido";
import CompetenciaTrivia, { AccesosTrivia, PresentacionPremio, Racha } from "./CompetenciaTrivia";
import NavYump, { Acordeon } from "../NavYump";

const almacen = (): Store | null => { try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; } };
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Nota = React.ReactNode;
/** Estado del desafío para ESTA persona en este dispositivo (lo que decide la portada). */
type Estado =
  | { tipo: "cargando" }
  | { tipo: "error"; mensaje: string }
  | { tipo: "apagada" }
  | { tipo: "sin-desafio" }
  | { tipo: "anterior"; partida: string; desafio: number; fecha: string }
  | { tipo: "compartido-cerrado"; desafio: number; fecha: string }
  | { tipo: "compartido-no-disponible" }
  | { tipo: "usado-por-cuenta" }
  | { tipo: "libre"; hoy: Hoy; conSesion: boolean }
  /** Empezada: `orden` es la pregunta por la que va (dato real del servidor o del token). */
  | { tipo: "empezada"; fecha: string; juego: Juego; paso: Paso; orden: number; invitadoConSesion?: boolean; kicker?: string }
  | { tipo: "terminada"; fecha: string; juego: Juego; r: ResultadoListo | null; invitadoConSesion?: boolean };

type VistaUrl = "partida" | "resultado" | null;

export default function TriviaPantalla() {
  // `useSearchParams` exige <Suspense> bajo `output: "export"`.
  return <Suspense fallback={<div className="jt"><NavYump volver="/jugar" /><div className="jt-wrap"><p className="jt-nota" role="status" style={{ marginTop: 16 }}>Cargando…</p></div></div>}><Trivia /></Suspense>;
}

/** El resultado puede tardar unos segundos en estar listo tras la última pregunta. */
async function resultadoListo(juego: Juego): Promise<ResultadoListo | null> {
  for (let i = 0; i < 8; i++) {
    const r = await juego.resultado();
    if ("jugada" in r) return null;
    if (r.listo) return r;
    await esperar(msHastaReintentar(r) ?? 1000);
  }
  return null;
}

function Trivia() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const vistaUrl: VistaUrl = params.get("vista") === "partida" ? "partida" : params.get("vista") === "resultado" ? "resultado" : null;
  const seguirUrl = params.get("seguir") === "1";
  // El cliente de Supabase se crea en la primera llamada, nunca al renderizar (export estático).
  const api = useMemo(() => clienteTrivia({ rpc: (fn, args) => supabaseBrowser().rpc(fn, args) }), []);
  const [estado, setEstado] = useState<Estado>({ tipo: "cargando" });
  // Durante la partida la navegación avisa que el reloj sigue (sin impedir salir).
  const [enCurso, setEnCurso] = useState(false);
  // `desdePortada`: la vista actual (partida o resultado) se abrió con un push desde la portada
  // en este montaje Y esa entrada del historial es de Next (`__NA`). Entonces la flecha «Volver»
  // hace un back real (sin duplicar la portada). Si no —enlace directo, recarga, o una entrada que
  // reescribió otro código, como la limpieza del `#access_token` del inicio de sesión—, reemplaza
  // la URL por la portada: con `history.state` nulo el router de Next ignora el popstate, la URL
  // cambiaba y la partida seguía montada (medido el 05/12).
  const desdePortada = useRef(false);
  const ir = useCallback((v: VistaUrl) => {
    desdePortada.current = v !== null && !!(window.history.state as { __NA?: boolean } | null)?.__NA;
    router.push(v ? `${ruta}?vista=${v}` : ruta);
  }, [router, ruta]);
  const aPortada = useCallback(() => {
    if (desdePortada.current) { desdePortada.current = false; router.back(); } else router.replace(ruta);
  }, [router, ruta]);

  const deCuenta = useCallback(async (partida: string, desafio: number | null, kicker?: string): Promise<Estado> => {
    const e = await api.estado(partida);
    const paso = pasoAlReanudar(e);
    const juego = juegoDeCuenta(api, partida, desafio);
    if (paso.tipo === "resultado") return { tipo: "terminada", fecha: e.fecha, juego, r: await resultadoListo(juego) };
    return { tipo: "empezada", fecha: e.fecha, juego, paso, orden: paso.orden, kicker };
  }, [api]);

  const deInvitado = useCallback(async (hoy: Hoy, conSesion: boolean): Promise<Estado> => {
    const id = String(hoy.desafio);
    const paso = pasoInvitado(leerIntentos(almacen())[id]?.token);
    const juego = juegoDeInvitado(api, almacen(), id);
    if (paso.tipo === "resultado") return { tipo: "terminada", fecha: hoy.fecha, juego, r: await resultadoListo(juego), invitadoConSesion: conSesion };
    return { tipo: "empezada", fecha: hoy.fecha, juego, paso, orden: paso.orden, invitadoConSesion: conSesion };
  }, [api]);

  const decidir = useCallback(async () => {
    try {
      const hoy = await api.hoy();
      // P-04: la partida empezada ayer se ofrece primero, hasta las 00:30.
      if (user && hoy.anterior) return setEstado({ tipo: "anterior", partida: hoy.anterior.partida, desafio: hoy.anterior.desafio, fecha: hoy.anterior.fecha });
      // Enlace compartido a OTRO desafío que el vigente: nunca se compite en él.
      const pedido = desafioPedido(location.search);
      if (pedido && pedido !== hoy.desafio && hoy.activa) {
        const cerrado = (await api.archivoLista()).find((t) => t.desafio === pedido);
        return setEstado(cerrado ? { tipo: "compartido-cerrado", desafio: cerrado.desafio, fecha: cerrado.fecha } : { tipo: "compartido-no-disponible" });
      }
      if (!hoy.hay_desafio) return setEstado(hoy.activa ? { tipo: "sin-desafio" } : { tipo: "apagada" });
      const local = leerIntentos(almacen())[String(hoy.desafio)] ?? null;
      const d = decidirIntento({ conSesion: !!user, competitiva: hoy.partida ? { terminada: false } : null, local });
      if (d === "retomar-competitiva" || d === "ver-competitiva") return setEstado(await deCuenta(hoy.partida!, hoy.desafio ?? null));
      if (d === "seguir-invitado" || d === "ver-invitado") return setEstado(await deInvitado(hoy, !!user));
      if (d === "usado-por-cuenta") return setEstado({ tipo: "usado-por-cuenta" });
      // Libre. E-07: con el área apagada no empieza ningún intento nuevo.
      if (!hoy.activa) return setEstado({ tipo: "apagada" });
      setEstado({ tipo: "libre", hoy, conSesion: !!user });
    } catch (e) { setEstado({ tipo: "error", mensaje: mensajeDe(e) }); }
  }, [api, user, deCuenta, deInvitado]);

  useEffect(() => { if (ready) void decidir(); }, [ready, decidir]);

  // Al dejar la vista de la partida (por la flecha «Volver» o el «atrás» del navegador),
  // se vuelve a leer el estado: la portada muestra «Continuar trivia» o el resultado corto.
  const vistaPrevia = useRef<VistaUrl>(vistaUrl);
  useEffect(() => {
    if (vistaPrevia.current === "partida" && vistaUrl !== "partida") { setEnCurso(false); setEstado({ tipo: "cargando" }); void decidir(); }
    vistaPrevia.current = vistaUrl;
  }, [vistaUrl, decidir]);

  // Quita `seguir=1` en cuanto la partida está en pantalla (ver «Partida» abajo).
  const enPartida = vistaUrl === "partida" && estado.tipo === "empezada";
  useEffect(() => { if (seguirUrl && enPartida) router.replace(`${ruta}?vista=partida`); }, [seguirUrl, enPartida, router, ruta]);

  const empezarCompetitiva = useCallback(async (hoy: Hoy) => {
    try {
      const { partida } = await api.empezar(hoy.desafio!);
      // P-10: este dispositivo ya usó el desafío con una cuenta (sin guardar cuál).
      marcarInicioCuenta(almacen(), String(hoy.desafio), hoy.fecha, hoy.fecha);
      setEstado({ tipo: "empezada", fecha: hoy.fecha, juego: juegoDeCuenta(api, partida, hoy.desafio ?? null), paso: { tipo: "entregar", orden: 1, reanuda: false }, orden: 1 });
      ir("partida");
    } catch (e) { setEstado({ tipo: "error", mensaje: mensajeDe(e) }); }
  }, [api, ir]);

  const empezarInvitado = useCallback((hoy: Hoy) => {
    // P-10: el bloqueo se registra ANTES de pedir la pregunta 1.
    if (!registrarInicioInvitado(almacen(), String(hoy.desafio), hoy.fecha, hoy.fecha)) return void decidir();
    setEstado({ tipo: "empezada", fecha: hoy.fecha, juego: juegoDeInvitado(api, almacen(), String(hoy.desafio)), paso: { tipo: "entregar", orden: 1, reanuda: false }, orden: 1 });
    ir("partida");
  }, [api, decidir, ir]);

  const continuarAnterior = useCallback(async (partida: string, desafio: number, fecha: string) => {
    try { setEstado(await deCuenta(partida, desafio, `Desafío del ${fechaCorta(fecha)} · Competitiva`)); ir("partida"); }
    catch (e) { setEstado({ tipo: "error", mensaje: mensajeDe(e) }); }
  }, [deCuenta, ir]);

  // Sale del enlace compartido sin recargar: la misma ruta, sin `?desafio=`.
  const irAHoy = useCallback(() => { history.replaceState(history.state, "", location.pathname); setEstado({ tipo: "cargando" }); void decidir(); }, [decidir]);

  const notaInvitadoConSesion: Nota = <p className="jt-nota" style={{ marginTop: 8, color: "var(--jt-on-dim)" }}>Jugaste este desafío como invitado: no suma al ranking. Podés competir con tu cuenta en el próximo desafío.</p>;

  // ---- Partida ----
  if (vistaUrl === "partida" && estado.tipo === "empezada") {
    // `&seguir=1` viene de un «Continuar trivia» (p. ej. el del torneo): ese toque pide la
    // siguiente pregunta (P-03). Se consume al montar y se quita de la URL: recargar vuelve a
    // ofrecerla, nunca la entrega sola.
    const inicio: Paso = seguirUrl && estado.paso.tipo === "ofrecer-seguir" ? { tipo: "entregar", orden: estado.paso.orden, reanuda: false } : estado.paso;
    const aviso = enCurso ? "La partida sigue en curso: si salís, el reloj no se detiene. Podés volver y continuar." : undefined;
    return (<><div className="jt"><NavYump volver={aPortada} aviso={aviso} /></div>
      <Recorrido juego={estado.juego} inicio={inicio} alCambiarFase={setEnCurso}
        extra={{ kicker: estado.kicker, nota: estado.invitadoConSesion ? notaInvitadoConSesion : undefined }} /></>);
  }
  // ---- Resultado completo (sólo a pedido) ----
  if (vistaUrl === "resultado" && estado.tipo === "terminada" && estado.r) {
    return (<><div className="jt"><NavYump volver={aPortada} /></div>
      <ResultadoTrivia r={estado.r} modo={estado.juego.modo} desafio={estado.juego.desafio}
        extra={{ nota: estado.invitadoConSesion ? notaInvitadoConSesion : undefined }} /></>);
  }
  // «Continuar trivia» ES el toque que pide la siguiente pregunta (P-03): no se agrega otro paso.
  // Al recargar con `?vista=partida`, en cambio, se vuelve a ofrecer (nunca se entrega sola).
  const continuar = () => {
    if (estado.tipo !== "empezada") return;
    if (estado.paso.tipo === "ofrecer-seguir") setEstado({ ...estado, paso: { tipo: "entregar", orden: estado.paso.orden, reanuda: false } });
    ir("partida");
  };
  return <Portada estado={estado} acciones={{ empezarCompetitiva, empezarInvitado, continuarAnterior, irAHoy, continuar, ver: () => ir("resultado") }} />;
}

// ------------------------------------------------------------------ Portada
type Acciones = {
  empezarCompetitiva: (h: Hoy) => Promise<void>; empezarInvitado: (h: Hoy) => void;
  continuarAnterior: (p: string, d: number, f: string) => Promise<void>; irAHoy: () => void; continuar: () => void; ver?: () => void;
};

function Portada({ estado, acciones }: { estado: Estado; acciones: Acciones }) {
  const desafio = estadoDesafio(estado, acciones);
  const conCompetencia = estado.tipo !== "cargando" && estado.tipo !== "error" && estado.tipo !== "apagada";
  const plazoMs = estado.tipo === "libre" ? estado.hoy.plazo_ms : undefined;
  return (<div className="jt"><NavYump volver="/jugar" />
    <div className="jt-wrap" style={{ paddingTop: 16, paddingBottom: 24, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14 }}>
      {desafio}
      {conCompetencia && <>
        <div className="jt-motiva"><Racha /></div>
        <PresentacionPremio />
        <AccesosTrivia />
        <CompetenciaTrivia />
        <ComoSeJuega plazoMs={plazoMs} />
      </>}
    </div></div>);
}

/** Una línea compacta antes de empezar: los valores salen del desafío (plazo) y de la regla
 *  del juego (cantidad de preguntas, la misma constante que usa el motor). */
function LineaReglas({ plazoMs, invitado }: { plazoMs?: number; invitado: boolean }) {
  const seg = Math.round((plazoMs ?? 20000) / 1000);
  return <p className="jt-reglas-linea">{PREGUNTAS} preguntas · {seg} segundos por pregunta · un solo intento{invitado ? " · sin sesión no suma al ranking" : ""}</p>;
}

function BotonEmpezar({ texto, alEmpezar, clase = "jt-btn-yump" }: { texto: string; alEmpezar: () => unknown; clase?: string }) {
  const [yendo, setYendo] = useState(false);
  return <button type="button" className={`jt-btn ${clase} jt-btn-full`} disabled={yendo} onClick={() => { setYendo(true); void Promise.resolve(alEmpezar()).finally(() => setYendo(false)); }}>{yendo ? "Un momento…" : texto}</button>;
}

/** El bloque del desafío de hoy según el estado. Siempre una sola acción principal. */
function estadoDesafio(estado: Estado, a: Acciones): React.ReactNode {
  switch (estado.tipo) {
    case "cargando": return <p className="jt-nota" role="status">Cargando…</p>;
    case "error": return <><div className="jt-aviso" role="alert">{estado.mensaje}</div><button className="jt-btn jt-btn-sec" onClick={() => location.reload()}>Reintentar</button></>;
    case "apagada": return <Boleto kicker="Yump Play"><h1>Yump Play no está disponible</h1><p className="jt-nota">Volvé más tarde.</p></Boleto>;
    case "sin-desafio": return (
      <Boleto kicker="Trivia Yump"><h1>Hoy no hay trivia nueva</h1>
        <p className="jt-nota">No reciclamos preguntas como si fueran nuevas. Mientras tanto, podés jugar desafíos anteriores en el archivo.</p>
        <div className="jt-fila-btn"><Link className="jt-btn jt-btn-sec" href="/jugar/trivia/archivo">Jugar el archivo</Link></div></Boleto>);
    case "anterior": return (
      <Boleto kicker={`Desafío del ${fechaCorta(estado.fecha)}`}><h1>Tenés la trivia de ayer sin terminar</h1>
        <p className="jt-nota">Podés terminarla hasta las 00:30; después, lo que falte cuenta como sin responder.</p>
        <div className="jt-fila-btn"><BotonEmpezar texto="Continuar trivia" alEmpezar={() => a.continuarAnterior(estado.partida, estado.desafio, estado.fecha)} /></div></Boleto>);
    case "compartido-cerrado": return (
      <Boleto kicker={`Desafío del ${fechaCorta(estado.fecha)}`}><h1>Este desafío ya cerró</h1>
        <p className="jt-nota">Podés jugarlo como práctica: no suma al ranking, a los torneos ni a la racha.</p>
        <div className="jt-fila-btn"><Link className="jt-btn jt-btn-yump" href={`/jugar/trivia/archivo?desafio=${estado.desafio}`}>Jugar como práctica</Link>
          <button className="jt-btn jt-btn-vidrio" onClick={a.irAHoy}>Ir a la trivia de hoy</button></div></Boleto>);
    case "compartido-no-disponible": return (
      <Boleto kicker="Trivia Yump"><h1>Ese desafío no está disponible</h1>
        <p className="jt-nota">El enlace es de un desafío que ya no admite partidas nuevas o que todavía no se puede jugar.</p>
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" onClick={a.irAHoy}>Ir a la trivia de hoy</button></div></Boleto>);
    case "usado-por-cuenta": return (
      <Boleto kicker="Trivia Yump"><h1>La trivia de hoy ya se jugó acá</h1>
        <p className="jt-nota">En este dispositivo ya se empezó el desafío de hoy con una cuenta. Iniciá sesión para ver tu resultado, o jugá el archivo sin competir.</p>
        <div className="jt-fila-btn"><Link className="jt-btn jt-btn-yump" href="/cuenta">Iniciar sesión</Link><Link className="jt-btn jt-btn-vidrio" href="/jugar/trivia/archivo">Archivo</Link></div></Boleto>);
    case "libre": {
      const h = estado.hoy;
      if (estado.conSesion) return (
        <Boleto kicker={`Desafío del ${fechaCorta(h.fecha)}`}><h1>La trivia de hoy te espera</h1>
          <LineaReglas plazoMs={h.plazo_ms} invitado={false} />
          <div className="jt-fila-btn"><BotonEmpezar texto="Jugar la trivia de hoy" alEmpezar={() => a.empezarCompetitiva(h)} /></div></Boleto>);
      return (
        <Boleto kicker={`Desafío del ${fechaCorta(h.fecha)}`}><h1>La trivia de hoy te espera</h1>
          <LineaReglas plazoMs={h.plazo_ms} invitado />
          <p className="jt-nota" style={{ color: "var(--jt-on-dim)" }}>Para sumar al ranking, iniciá sesión antes de empezar. Si empezás como invitado, este desafío no suma aunque después inicies sesión.</p>
          <div className="jt-to-pila">
            <Link className="jt-btn jt-btn-yump jt-btn-full" href="/cuenta">Iniciar sesión y competir</Link>
            <BotonEmpezar texto="Jugar la trivia de hoy como invitado" clase="jt-btn-sec" alEmpezar={() => a.empezarInvitado(h)} />
          </div></Boleto>);
    }
    case "empezada": return (
      <Boleto kicker={estado.kicker ?? `Desafío del ${fechaCorta(estado.fecha)}`}><h1>Tenés la trivia de hoy en curso</h1>
        <div className="jt-portada-res"><span className="jt-pill">Pregunta {estado.orden} de {PREGUNTAS}</span></div>
        <p className="jt-nota" style={{ color: "var(--jt-on-dim)" }}>{estado.paso.tipo === "entregar" && estado.paso.reanuda
          ? "La pregunta que dejaste abierta sigue corriendo: su reloj no se detiene."
          : "La siguiente pregunta sale cuando la pedís. El reloj de cada pregunta no se pausa."}</p>
        {estado.invitadoConSesion && <p className="jt-nota" style={{ color: "var(--jt-on-dim)" }}>La empezaste como invitado: no suma al ranking aunque ahora tengas la sesión iniciada.</p>}
        <div className="jt-fila-btn"><button type="button" className="jt-btn jt-btn-yump jt-btn-full" onClick={a.continuar}>Continuar trivia</button></div></Boleto>);
    case "terminada": {
      const r = estado.r;
      return (
        <Boleto kicker={`Desafío del ${fechaCorta(estado.fecha)}`}><h1>Ya completaste la trivia de hoy</h1>
          {r && <div className="jt-portada-res"><span className="jt-pill">{r.aciertos} de {PREGUNTAS - r.anuladas} aciertos</span><span className="jt-pill">{formatearDecimas(r.total_decimas)}</span></div>}
          {estado.invitadoConSesion && <p className="jt-nota" style={{ color: "var(--jt-on-dim)" }}>La jugaste como invitado: no suma al ranking.</p>}
          {r ? <div className="jt-fila-btn"><button type="button" className="jt-btn jt-btn-yump" onClick={a.ver}>Ver mi resultado</button></div>
            : <p className="jt-nota">Tu resultado todavía se está confirmando. Volvé a entrar en unos segundos.</p>}
        </Boleto>);
    }
  }
}

/** «Cómo se juega»: cerrado y al final de la portada. Reglas de tiempo, puntuación,
 *  abandono, invitados y privacidad, tal como funcionan. */
function ComoSeJuega({ plazoMs }: { plazoMs?: number }) {
  const seg = plazoMs ? Math.round(plazoMs / 1000) : null;
  return (<Acordeon titulo="Cómo se juega"><ul>
    <li><b>La partida:</b> {PREGUNTAS} preguntas de cine y series{seg ? `, ${seg} segundos para cada una` : ", con tiempo para cada una"}, sin volver atrás. La pausa entre preguntas no corre el reloj.</li>
    <li><b>Con tu cuenta:</b> cuenta para el ranking del mes y para los torneos en juego en los que participás. Tu correo nunca se muestra. Tus respuestas y tus tiempos se guardan en tu cuenta.</li>
    <li><b>Un solo intento</b> por desafío, en cualquier dispositivo. Si salís o cerrás la app, el reloj de la pregunta abierta sigue: podés volver y continuar donde quedaste. Lo que no respondas antes del cierre (00:30 del día siguiente) cuenta como sin responder, con el tiempo completo.</li>
    <li><b>El tiempo</b> lo mide Yump desde que te envía la pregunta hasta que recibe tu respuesta, con la conexión incluida. El reloj de la pantalla es una estimación: si tocás muy cerca del final, tu respuesta puede llegar tarde.</li>
    <li><b>Ranking:</b> gana quien suma más aciertos en el mes; a igualdad, quien tardó menos en total, incluidas las incorrectas y las sin responder.</li>
    <li>Tu nombre de perfil, avatar y resultados serán visibles en el ranking público de Trivia Yump.</li>
    <li><b>Sin iniciar sesión</b> jugás como invitado: el resultado queda sólo en este dispositivo y no suma al ranking ni a los torneos, aunque después inicies sesión.</li>
    <li><b>El archivo</b> es práctica: no suma al ranking, a los torneos ni a la racha.</li>
  </ul></Acordeon>);
}
