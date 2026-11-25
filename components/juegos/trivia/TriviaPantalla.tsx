"use client";
// «Yump Play» · pantalla REAL de la trivia diaria. TODO CONECTADO:
//   - cuenta: partida competitiva en la base (migración 026, directo por Supabase);
//   - invitado (P-10): servicio real sin escribir en la base (token firmado) y
//     bloqueo diario LOCAL (lib/trivia/intentos-nucleo.ts), que no se borra al
//     cerrar sesión ni al cambiar de cuenta;
//   - desafío de ayer hasta las 00:30 (P-04), interruptor del área (E-07) y
//     archivo (/jugar/trivia/archivo, E-05).
// Precedencia (P-10): 1) la competitiva de la cuenta; 2) el intento de invitado de
// este dispositivo; 3) sin sesión, si el dispositivo ya compitió, no hay intento de
// invitado; 4) libre. El recorrido de la partida vive en Recorrido.tsx.
// Enlace compartido (`?desafio=<id>`, 23/11/2026): si es el desafío vigente, se
// decide como siempre (nunca da un segundo intento); si ya cerró, sólo se ofrece
// jugarlo como práctica en el archivo; si no está disponible, se dice y se ofrece
// el de hoy.
// Portada de Trivia Yump (25/11/2026): cada juego contiene su propia competencia.
// Arriba, la celebración del Don Tito de Oro (una sola vez); el inicio de la
// partida conserva el protagonismo, y DEBAJO van el ranking del mes con el podio y
// tu puesto, la racha, los campeones, el Don Tito de Oro y la vitrina.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { supabaseBrowser } from "@/lib/supabase";
import { clienteTrivia, type Hoy } from "@/lib/trivia/cliente";
import { decidirIntento, leerIntentos, marcarInicioCuenta, registrarInicioInvitado, type Store } from "@/lib/trivia/intentos-nucleo";
import { desafioPedido, pasoAlReanudar, type Paso } from "@/lib/trivia/juego-nucleo";
import { juegoDeCuenta, juegoDeInvitado, pasoInvitado, type Juego } from "@/lib/trivia/juegos-motor";
import Recorrido, { Boleto, DonTito, Marco, fechaCorta, mensajeDe } from "./Recorrido";
import CompetenciaTrivia, { PresentacionPremio } from "./CompetenciaTrivia";

const almacen = (): Store | null => { try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; } };

type Extra = { kicker?: string; nota?: React.ReactNode; acciones?: React.ReactNode };
type Vista =
  | { tipo: "cargando" }
  | { tipo: "error"; mensaje: string }
  | { tipo: "apagada" }
  | { tipo: "sin-desafio" }
  | { tipo: "aviso-anterior"; partida: string; desafio: number; fecha: string }
  | { tipo: "compartido-cerrado"; desafio: number; fecha: string }
  | { tipo: "compartido-no-disponible" }
  | { tipo: "previa-invitado"; hoy: Hoy }
  | { tipo: "previa"; hoy: Hoy }
  | { tipo: "invitado-con-sesion"; hoy: Hoy; terminada: boolean }   // P-10: empezó como invitado e inició sesión
  | { tipo: "usado-por-cuenta" }
  | { tipo: "jugando"; juego: Juego; inicio: Paso; extra?: Extra; portada?: boolean };   // portada: al entrar, la partida ya estaba terminada (se ve su resultado)

export default function TriviaPantalla() {
  const { user, ready } = useAuth();
  // El cliente de Supabase se crea en la primera llamada, nunca al renderizar
  // (el export estático prerenderiza esta página en el servidor).
  const api = useMemo(() => clienteTrivia({ rpc: (fn, args) => supabaseBrowser().rpc(fn, args) }), []);
  const [vista, setVista] = useState<Vista>({ tipo: "cargando" });

  const jugarCuenta = useCallback(async (partida: string, desafio: number | null, extra?: Extra, portada = false) => {
    const estado = await api.estado(partida);
    const inicio = pasoAlReanudar(estado);
    setVista({ tipo: "jugando", juego: juegoDeCuenta(api, partida, desafio), inicio, extra, portada: portada && inicio.tipo === "resultado" });
  }, [api]);

  const jugarInvitado = useCallback((hoy: Hoy, conSesion: boolean, portada = false) => {
    const id = String(hoy.desafio);
    const token = leerIntentos(almacen())[id]?.token;
    const extra: Extra | undefined = conSesion
      ? { nota: <p className="jt-nota" style={{ marginTop: 8, color: "var(--jt-on-dim)" }}>Ya jugaste este desafío como invitado. Podés revisar tu resultado y competir en el próximo desafío.</p> }
      : undefined;
    setVista({ tipo: "jugando", juego: juegoDeInvitado(api, almacen(), id), inicio: pasoInvitado(token), extra, portada: portada && pasoInvitado(token).tipo === "resultado" });
  }, [api]);

  const decidir = useCallback(async () => {
    try {
      const hoy = await api.hoy();
      // P-04: la partida empezada ayer se ofrece primero, hasta las 00:30.
      if (user && hoy.anterior) return setVista({ tipo: "aviso-anterior", partida: hoy.anterior.partida, desafio: hoy.anterior.desafio, fecha: hoy.anterior.fecha });
      // Enlace compartido a OTRO desafío que el vigente: nunca se compite en él.
      const pedido = desafioPedido(location.search);
      if (pedido && pedido !== hoy.desafio && hoy.activa) {
        const cerrado = (await api.archivoLista()).find((t) => t.desafio === pedido);
        return setVista(cerrado ? { tipo: "compartido-cerrado", desafio: cerrado.desafio, fecha: cerrado.fecha } : { tipo: "compartido-no-disponible" });
      }
      if (!hoy.hay_desafio) return setVista(hoy.activa ? { tipo: "sin-desafio" } : { tipo: "apagada" });
      const local = leerIntentos(almacen())[String(hoy.desafio)] ?? null;
      const d = decidirIntento({ conSesion: !!user, competitiva: hoy.partida ? { terminada: false } : null, local });
      if (d === "retomar-competitiva" || d === "ver-competitiva") return await jugarCuenta(hoy.partida!, hoy.desafio ?? null, undefined, true);
      if (d === "seguir-invitado") return user ? setVista({ tipo: "invitado-con-sesion", hoy, terminada: false }) : jugarInvitado(hoy, false, true);
      if (d === "ver-invitado") return user ? setVista({ tipo: "invitado-con-sesion", hoy, terminada: true }) : jugarInvitado(hoy, false, true);
      if (d === "usado-por-cuenta") return setVista({ tipo: "usado-por-cuenta" });
      // Libre. E-07: con el área apagada no empieza ningún intento nuevo.
      if (!hoy.activa) return setVista({ tipo: "apagada" });
      setVista(user ? { tipo: "previa", hoy } : { tipo: "previa-invitado", hoy });
    } catch (e) { setVista({ tipo: "error", mensaje: mensajeDe(e) }); }
  }, [api, user, jugarCuenta, jugarInvitado]);

  useEffect(() => { if (ready) void decidir(); }, [ready, decidir]);

  const empezarCompetitiva = useCallback(async (hoy: Hoy) => {
    try {
      const { partida } = await api.empezar(hoy.desafio!);
      // P-10: este dispositivo ya usó el desafío con una cuenta (sin guardar cuál).
      marcarInicioCuenta(almacen(), String(hoy.desafio), hoy.fecha, hoy.fecha);
      await jugarCuenta(partida, hoy.desafio ?? null);
    } catch (e) { setVista({ tipo: "error", mensaje: mensajeDe(e) }); }
  }, [api, jugarCuenta]);

  // Sale del enlace compartido sin recargar: la misma ruta, sin `?desafio=`.
  const irAHoy = useCallback(() => {
    history.replaceState(history.state, "", location.pathname);
    setVista({ tipo: "cargando" });
    void decidir();
  }, [decidir]);

  const empezarInvitado = useCallback((hoy: Hoy) => {
    // P-10: el bloqueo se registra ANTES de pedir la pregunta 1.
    if (!registrarInicioInvitado(almacen(), String(hoy.desafio), hoy.fecha, hoy.fecha)) return void decidir();
    jugarInvitado(hoy, false);
  }, [decidir, jugarInvitado]);

  switch (vista.tipo) {
    case "cargando": return <Marco><p className="jt-nota" role="status">Cargando…</p></Marco>;
    case "error": return <Marco><div className="jt-aviso" role="alert">{vista.mensaje}</div><button className="jt-btn jt-btn-sec" onClick={() => location.reload()}>Reintentar</button></Marco>;
    case "apagada": return <Marco><Boleto kicker="Yump Play"><h1>Yump Play no está disponible</h1><p className="jt-nota">Volvé más tarde.</p></Boleto></Marco>;
    case "sin-desafio": return (
      <Portada><Boleto kicker="Hoy"><h1>Hoy no hay desafío nuevo</h1><h2>Don Tito se tomó el día.</h2>
        <p className="jt-nota">No te vamos a reciclar preguntas como si fueran nuevas. Mientras tanto, podés jugar el archivo.</p>
        <div className="jt-fila-btn"><Link className="jt-btn jt-btn-yump" href="/jugar/trivia/archivo">Jugar el archivo</Link></div></Boleto></Portada>);
    case "aviso-anterior": return (
      <Marco><Boleto kicker={`Desafío del ${fechaCorta(vista.fecha)}`}><h1>Tenés un desafío sin terminar</h1>
        <p className="jt-nota">Lo empezaste ayer. Podés terminarlo hasta las 00:30; después, lo que falte cuenta como agotado.</p>
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump jt-btn-full" onClick={() => jugarCuenta(vista.partida, vista.desafio, {
          kicker: `Desafío del ${fechaCorta(vista.fecha)} · Competitiva`,
          acciones: <button className="jt-btn jt-btn-yump" onClick={() => location.reload()}>Ir al desafío de hoy</button>,
        }).catch((e) => setVista({ tipo: "error", mensaje: mensajeDe(e) }))}>Seguir</button></div>
      </Boleto></Marco>);
    case "compartido-cerrado": return (
      <Marco><Boleto kicker={`Desafío del ${fechaCorta(vista.fecha)}`}><h1>Este desafío ya cerró</h1>
        <p className="jt-nota">Podés jugarlo como práctica: no suma al ranking, a los grupos ni a la racha.</p>
        <div className="jt-fila-btn"><Link className="jt-btn jt-btn-yump" href={`/jugar/trivia/archivo?desafio=${vista.desafio}`}>Jugar como práctica</Link>
          <button className="jt-btn jt-btn-vidrio" onClick={irAHoy}>Ir al desafío de hoy</button></div></Boleto></Marco>);
    case "compartido-no-disponible": return (
      <Marco><Boleto kicker="Trivia Yump"><h1>Ese desafío no está disponible</h1>
        <p className="jt-nota">El enlace es de un desafío que ya no admite partidas nuevas o que todavía no se puede jugar.</p>
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" onClick={irAHoy}>Ir al desafío de hoy</button></div></Boleto></Marco>);
    case "previa-invitado": return (
      <Portada>
        <PreviaInvitado plazoS={Math.round((vista.hoy.plazo_ms ?? 20000) / 1000)} />
        <Link className="jt-btn jt-btn-yump jt-btn-full" href="/cuenta">Iniciar sesión y competir</Link>
        <button className="jt-btn jt-btn-sec jt-btn-full" onClick={() => empezarInvitado(vista.hoy)}>Jugar sin iniciar sesión</button>
      </Portada>);
    case "previa": return <PreviaCompetitiva plazoMs={vista.hoy.plazo_ms ?? 20000} alEmpezar={() => empezarCompetitiva(vista.hoy)} />;
    case "invitado-con-sesion": return (
      <Portada><Boleto kicker={`Desafío del ${fechaCorta(vista.hoy.fecha)}`}>
        <h1>{vista.terminada ? "Ya jugaste hoy" : "Tenés una partida de invitado"}</h1>
        <p className="jt-aviso" style={{ marginTop: 10 }}>{vista.terminada
          ? "Ya jugaste este desafío como invitado. Podés revisar tu resultado y competir en el próximo desafío."
          : "Empezaste este desafío como invitado. Podés terminarlo, pero no suma al ranking aunque ahora tengas la sesión iniciada."}</p>
        <div className="jt-fila-btn">
          <button className="jt-btn jt-btn-yump" onClick={() => jugarInvitado(vista.hoy, true)}>{vista.terminada ? "Ver mi resultado" : "Seguir como invitado"}</button>
          <Link className="jt-btn jt-btn-vidrio" href="/jugar/trivia/archivo">Archivo</Link>
        </div></Boleto></Portada>);
    case "usado-por-cuenta": return (
      <Portada><Boleto kicker="Trivia Yump"><h1>Este desafío ya se jugó acá</h1>
        <p className="jt-nota">En este dispositivo ya se empezó el desafío de hoy con una cuenta. Iniciá sesión para ver tu resultado, o jugá el archivo sin competir.</p>
        <div className="jt-fila-btn"><Link className="jt-btn jt-btn-yump" href="/cuenta">Iniciar sesión</Link><Link className="jt-btn jt-btn-vidrio" href="/jugar/trivia/archivo">Archivo</Link></div>
      </Boleto></Portada>);
    case "jugando": return vista.portada
      ? (<><div className="jt"><div className="jt-wrap"><PresentacionPremio /></div></div>
        <Recorrido juego={vista.juego} inicio={vista.inicio} extra={vista.extra} />
        <div className="jt"><div className="jt-wrap" style={{ paddingBottom: 24 }}><CompetenciaTrivia /></div></div></>)
      : <Recorrido juego={vista.juego} inicio={vista.inicio} extra={vista.extra} />;
  }
}

/** Portada de la trivia: celebración (si hay un premio sin presentar), el contenido
 *  del inicio y, debajo, la competencia del juego. */
function Portada({ children }: { children: React.ReactNode }) {
  return <Marco><PresentacionPremio />{children}<CompetenciaTrivia /></Marco>;
}

/** Previa del invitado (ajuste del 25/11): el plazo como título, con Don Tito a la derecha
 *  (sin globo), y debajo las dos aclaraciones agrupadas. El plazo sale del desafío. */
function PreviaInvitado({ plazoS }: { plazoS: number }) {
  return (<>
    <div className="jt-previa-inv">
      <h2 className="jt-previa-inv-t">{plazoS} segundos por pregunta, cinco preguntas y sin volver atrás. Pensá rápido, pero sin apuro.</h2>
      <img src="/juegos/trivia/tito-claqueta.webp" alt="" />
    </div>
    <div className="jt-aclaraciones">
      <section><h3>Jugás sin competir</h3><p>Si empezás sin iniciar sesión, este desafío no sumará al ranking aunque después inicies sesión.</p></section>
      <section><h3>Tu partida queda en este dispositivo</h3><p>Al empezar se guarda tu intento de hoy. Podés retomarlo acá, pero no empezar otro. El resultado queda en este navegador o instalación y no se transfiere a tu cuenta.</p></section>
    </div>
  </>);
}

function PreviaCompetitiva({ plazoMs, alEmpezar }: { plazoMs: number; alEmpezar: () => void }) {
  const [yendo, setYendo] = useState(false);
  return (<Portada>
    <div className="jt-opcion-modo jt-activa"><h3>Partida competitiva</h3>
      <ul><li>Cuenta para el ranking del mes. En el ranking se ven el nombre de tu perfil y tu avatar (nunca tu correo).</li><li>Se guardan tus respuestas y tus tiempos en tu cuenta.</li><li>Es tu único intento de este desafío, en cualquier dispositivo: si cerrás la app, el reloj sigue.</li>
        <li>El tiempo lo mide Yump desde que te envía la pregunta hasta que recibe tu respuesta, con la conexión incluida. El reloj de la pantalla es una estimación: si tocás muy cerca del final, tu respuesta puede llegar tarde.</li></ul></div>
    <DonTito plazoS={Math.round(plazoMs / 1000)} />
    <button className="jt-btn jt-btn-yump jt-btn-full" disabled={yendo} onClick={() => { setYendo(true); alEmpezar(); }}>¡Que empiece la función!</button>
  </Portada>);
}
