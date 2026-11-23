"use client";
// «Yump Play» · pantalla REAL de la trivia diaria (etapa 1).
//
// CONECTADO a la base (migración 026, directo por Supabase con la sesión):
//   desafío de hoy, empezar, entregar, responder, reanudar, «Confirmando
//   resultado…» y resultado. Ningún tiempo del cliente viaja a la base: el reloj
//   de la pantalla es una ESTIMACIÓN (lib/trivia/reloj-nucleo.ts).
// NO CONECTADO TODAVÍA (se marca en pantalla):
//   - jugar como invitado: falta su backend (token firmado, P-10);
//   - archivo (E-05 pendiente) y número de desafío (E-06 pendiente).
// La ruta no está enlazada desde ningún lado: el acceso del Home espera el
// interruptor (E-07). UI portada del prototipo aprobado (clases jt-*).
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { supabaseBrowser } from "@/lib/supabase";
import { compartir } from "@/lib/compartir-accion";
import { clienteTrivia, ErrorTrivia, type PreguntaEntregada, type Resultado, type ResultadoPregunta } from "@/lib/trivia/cliente";
import { msHastaReintentar, pasoAlReanudar, pasoTrasCerrar, textoCompartir, type Paso } from "@/lib/trivia/juego-nucleo";
import {
  ABIERTA, REINTENTOS_MS, alConsultar, alFallarRed, alResponder, alVencerEstimacion, anclar, opcionesHabilitadas,
  restanteMs, segundosVisibles, textoEstado, tocar, type Ancla, type Envio, type FilaServidor,
} from "@/lib/trivia/reloj-nucleo";
import { formatearDecimas } from "@/lib/trivia/tiempo-nucleo";

type Vista =
  | { tipo: "cargando" }
  | { tipo: "error"; mensaje: string }
  | { tipo: "sin-desafio" }
  | { tipo: "previa-invitado"; plazoMs: number }
  | { tipo: "previa"; desafio: number; plazoMs: number }
  | { tipo: "seguir"; partida: string; orden: number }
  | { tipo: "entreacto"; partida: string; orden: number }
  | { tipo: "pregunta"; partida: string; p: PreguntaEntregada; ancla: Ancla; envio: Envio }
  | { tipo: "confirmando"; partida: string }
  | { tipo: "aviso-anterior"; partida: string; fecha: string }   // P-04: el de ayer, hasta las 00:30
  | { tipo: "no-jugada" }
  | { tipo: "resultado"; r: Extract<Resultado, { listo: true }>; anterior: boolean };

const URL_TRIVIA = "https://app.yump.ar/jugar/trivia";
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** «22/11» a partir de «2026-11-22» (fecha del desafío, día argentino). */
const fechaCorta = (iso: string) => { const [, m, d] = iso.split("-"); return `${Number(d)}/${Number(m)}`; };
const MENSAJE: Record<string, string> = {
  trivia_desafio_no_vigente: "Este desafío ya cerró.",
  trivia_sin_sesion: "Tu sesión venció. Iniciá sesión de nuevo.",
  error_red: "Sin conexión. Revisá tu red y probá de nuevo.",
};
const mensajeDe = (e: unknown) => (e instanceof ErrorTrivia ? MENSAJE[e.codigo] ?? "Algo salió mal. Probá de nuevo." : "Algo salió mal. Probá de nuevo.");

export default function TriviaPantalla() {
  const { user, ready } = useAuth();
  // El cliente de Supabase se crea recién en la primera llamada (en un efecto o un
  // toque), nunca al renderizar: el export estático prerenderiza esta página en el
  // servidor, sin URL de Supabase (lo detectó `next build`).
  const api = useMemo(() => clienteTrivia({ rpc: (fn, args) => supabaseBrowser().rpc(fn, args) }), []);
  const [vista, setVista] = useState<Vista>({ tipo: "cargando" });
  const vivo = useRef(true);
  const esAnterior = useRef(false);
  // Strict Mode monta, desmonta y vuelve a montar: el flag se rearma en cada montaje.
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const poner = useCallback((v: Vista) => { if (vivo.current) setVista(v); }, []);

  // ---------- Pasos ----------
  const entregar = useCallback(async (partida: string, orden: number, conPausa: boolean) => {
    if (conPausa) { poner({ tipo: "entreacto", partida, orden }); await esperar(900); }  // la pausa no corre el reloj: la pregunta todavía no se pidió
    const { valor, enviadoLocalMs, recibidoLocalMs } = await api.entregar(partida, orden);
    poner({ tipo: "pregunta", partida, p: valor, ancla: anclar({ venceEn: valor.vence_en, servidorAhora: valor.servidor_ahora }, { enviadoLocalMs, recibidoLocalMs }), envio: ABIERTA });
  }, [api, poner]);

  const resultado = useCallback(async (partida: string) => {
    poner({ tipo: "confirmando", partida });
    for (let i = 0; i < 8; i++) {
      const r = await api.resultado(partida);
      if ("jugada" in r) { poner({ tipo: "no-jugada" }); return; }
      if (r.listo) { poner({ tipo: "resultado", r, anterior: esAnterior.current }); return; }
      await esperar(msHastaReintentar(r) ?? 1000);
    }
    throw new ErrorTrivia("resultado_demorado", "resultado demorado");
  }, [api, poner]);

  const seguirPaso = useCallback(async (partida: string, paso: Paso) => {
    try {
      if (paso.tipo === "resultado") return await resultado(partida);
      if (paso.tipo === "ofrecer-seguir") return poner({ tipo: "seguir", partida, orden: paso.orden });
      await entregar(partida, paso.orden, !paso.reanuda);
    } catch (e) {
      // P-04: si el desafío cerró (00:30) mientras se jugaba, lo que falte lo cierra la base.
      if (e instanceof ErrorTrivia && e.codigo === "trivia_desafio_cerrado") return void resultado(partida).catch((x) => poner({ tipo: "error", mensaje: mensajeDe(x) }));
      poner({ tipo: "error", mensaje: mensajeDe(e) });
    }
  }, [entregar, resultado, poner]);

  // ---------- Arranque ----------
  useEffect(() => {
    if (!ready) return;
    let cancelado = false;
    (async () => {
      try {
        const hoy = await api.hoy();
        if (cancelado) return;
        // P-04: una partida del desafío anterior, ya empezada, se ofrece primero hasta las 00:30.
        if (user && hoy.anterior) { esAnterior.current = true; return poner({ tipo: "aviso-anterior", partida: hoy.anterior.partida, fecha: hoy.anterior.fecha }); }
        if (!hoy.hay_desafio) return poner({ tipo: "sin-desafio" });
        if (!user) return poner({ tipo: "previa-invitado", plazoMs: hoy.plazo_ms! });
        // P-10: la partida competitiva de la cuenta tiene precedencia y se recupera.
        if (hoy.partida) return seguirPaso(hoy.partida, pasoAlReanudar(await api.estado(hoy.partida)));
        poner({ tipo: "previa", desafio: hoy.desafio!, plazoMs: hoy.plazo_ms! });
      } catch (e) { if (!cancelado) poner({ tipo: "error", mensaje: mensajeDe(e) }); }
    })();
    return () => { cancelado = true; };
  }, [ready, user, api, poner, seguirPaso]);

  const empezar = useCallback(async (desafio: number) => {
    try {
      const { partida, nueva } = await api.empezar(desafio);
      await seguirPaso(partida, nueva ? { tipo: "entregar", orden: 1, reanuda: false } : pasoAlReanudar(await api.estado(partida)));
    } catch (e) { poner({ tipo: "error", mensaje: mensajeDe(e) }); }
  }, [api, seguirPaso, poner]);

  // ---------- Pantallas ----------
  switch (vista.tipo) {
    case "cargando": return <Marco><p className="jt-nota" role="status">Cargando…</p></Marco>;
    case "error": return <Marco><div className="jt-aviso" role="alert">{vista.mensaje}</div><button className="jt-btn jt-btn-sec" onClick={() => location.reload()}>Reintentar</button></Marco>;
    case "aviso-anterior": return (
      <Marco><Boleto kicker={`Desafío del ${fechaCorta(vista.fecha)}`}><h1>Tenés un desafío sin terminar</h1>
        <p className="jt-nota">Lo empezaste ayer. Podés terminarlo hasta las 00:30; después, lo que falte cuenta como agotado.</p>
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump jt-btn-full" onClick={() => { const p = vista.partida; api.estado(p).then((e) => seguirPaso(p, pasoAlReanudar(e))).catch((e) => poner({ tipo: "error", mensaje: mensajeDe(e) })); }}>Seguir</button></div>
      </Boleto></Marco>);
    case "no-jugada": return <Marco><Boleto kicker="Trivia diaria"><h1>No jugaste este desafío</h1><p className="jt-nota">El intento cuenta recién cuando se entrega la primera pregunta.</p></Boleto></Marco>;
    case "sin-desafio": return (
      <Marco><Boleto kicker="Hoy"><h1>Hoy no hay desafío nuevo</h1><h2>Don Tito se tomó el día.</h2>
        <p className="jt-nota">No te vamos a reciclar preguntas como si fueran nuevas. Volvé mañana.</p>
        <p className="jt-nota"><span className="jt-estado-conexion">Archivo: todavía no disponible (E-05 pendiente)</span></p></Boleto></Marco>);
    case "previa-invitado": return <PreviaInvitado plazoMs={vista.plazoMs} />;
    case "previa": return <PreviaCompetitiva plazoMs={vista.plazoMs} alEmpezar={() => empezar(vista.desafio)} />;
    case "seguir": return (
      <Marco><Boleto kicker="Trivia diaria"><h1>Tenés una partida en curso</h1>
        <p className="jt-nota">El reloj de cada pregunta no se reinicia. La siguiente sale cuando la pedís.</p>
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump jt-btn-full" onClick={() => seguirPaso(vista.partida, { tipo: "entregar", orden: vista.orden, reanuda: false })}>Seguir con la pregunta {vista.orden}</button></div>
      </Boleto></Marco>);
    case "entreacto": return (
      <div className="jt"><div className="jt-juego-pantalla"><Progreso actual={vista.orden} />
        <div className="jt-entreacto" role="status"><div><div className="jt-n">{vista.orden}</div><p className="jt-t">{vista.orden === 1 ? "¡Luces, cámara…!" : "Siguiente pregunta"}</p><p className="jt-nota">Esta pausa no corre el reloj.</p></div></div></div></div>);
    case "pregunta": return <Pregunta key={`${vista.partida}:${vista.p.orden}`} api={api} vista={vista} alCerrar={(orden) => seguirPaso(vista.partida, pasoTrasCerrar(orden))} alError={(e) => poner({ tipo: "error", mensaje: mensajeDe(e) })} />;
    case "confirmando": return (
      <Marco><div className="jt-entreacto" role="status" aria-live="polite"><div><p className="jt-t">Confirmando resultado…</p>
        <p className="jt-nota">Esperamos a que el servidor cierre la última pregunta. Puede tardar unos segundos.</p></div></div></Marco>);
    case "resultado": return <ResultadoVista r={vista.r} anterior={vista.anterior} />;
  }
}

// ---------- Pregunta en curso ----------
function Pregunta({ api, vista, alCerrar, alError }: {
  api: ReturnType<typeof clienteTrivia>;
  vista: Extract<Vista, { tipo: "pregunta" }>;
  alCerrar: (orden: number) => void;
  alError: (e: unknown) => void;
}) {
  const { partida, p } = vista;
  const [ancla, setAncla] = useState(vista.ancla);
  const [envio, setEnvio] = useState<Envio>(vista.envio);
  const [ahora, setAhora] = useState(() => performance.now());
  const envioRef = useRef(envio);
  envioRef.current = envio;
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, []);
  useEffect(() => { const id = setInterval(() => setAhora(performance.now()), 100); return () => clearInterval(id); }, []);

  const filaDe = useCallback(async (): Promise<FilaServidor> => {
    const t0 = performance.now();
    const e = await api.estado(partida);
    const f = e.preguntas.find((x) => x.orden === p.orden);
    if (f?.estado === "entregada") setAncla(anclar({ venceEn: f.vence_en, servidorAhora: e.servidor_ahora }, { enviadoLocalMs: t0, recibidoLocalMs: performance.now() }));
    if (f?.estado === "respondida") return { estado: "respondida", opcion: f.opcion! };
    return { estado: f?.estado === "vencida" || f?.estado === "agotada" ? f.estado : "entregada" };
  }, [api, partida, p.orden]);

  // Envía (y reenvía con el MISMO id y la misma opción) hasta que el servidor responde.
  const enviar = useCallback(async (inicial: Envio) => {
    let e = inicial;
    for (let vueltas = 0; vueltas < 3 && (e.fase === "enviando" || e.fase === "consultando"); vueltas++) {
      while (e.fase === "enviando") {
        try { e = alResponder(e, await api.responder(partida, p.orden, e.opcion, e.idIntento)); }
        catch (err) {
          if (!(err instanceof ErrorTrivia) || err.codigo !== "error_red") return alError(err);
          const intento = e.fase === "enviando" ? e.reintentos : 0;
          e = alFallarRed(e); setEnvio(e);
          if (e.fase === "enviando") await esperar(REINTENTOS_MS[intento]);
        }
      }
      if (e.fase === "consultando") { try { e = alConsultar(e, await filaDe()); } catch (err) { return alError(err); } }
      setEnvio(e);
    }
    setEnvio(e);
    if (e.fase === "confirmada" || e.fase === "fuera_de_plazo") { await esperar(e.fase === "fuera_de_plazo" ? 1600 : 450); alCerrar(p.orden); }
  }, [api, partida, p.orden, filaDe, alCerrar, alError]);

  const elegir = useCallback((opcion: string) => {
    const e = tocar(envioRef.current, opcion, crypto.randomUUID());
    if (e === envioRef.current) return;     // ya había una elección: queda bloqueada
    setEnvio(e); void enviar(e);
  }, [enviar]);

  const ms = restanteMs(ancla, ahora);
  // Al llegar a cero la ESTIMACIÓN: se bloquea y se pregunta al servidor (sin cerrar antes).
  useEffect(() => {
    if (ms > 0 || envioRef.current.fase !== "abierta") return;
    const e = alVencerEstimacion(envioRef.current);
    setEnvio(e);
    filaDe().then((f) => { const n = alConsultar(e, f); setEnvio(n); if (n.fase === "fuera_de_plazo" || n.fase === "confirmada") void enviar(n); })
      .catch(alError);
  }, [ms, filaDe, enviar, alError]);

  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      const i = "1234".indexOf(ev.key) >= 0 ? "1234".indexOf(ev.key) : "abcd".indexOf(ev.key.toLowerCase());
      if (i >= 0 && i < p.opciones.length && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); elegir(p.opciones[i].id); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [p.opciones, elegir]);

  const seg = segundosVisibles(ms), frac = Math.max(0, Math.min(1, ms / p.plazo_ms)), C = 2 * Math.PI * 27;
  const elegida = envio.fase === "enviando" || envio.fase === "confirmada" ? envio.opcion : envio.fase === "consultando" ? envio.pendiente?.opcion : undefined;
  return (
    <div className="jt"><div className="jt-juego-pantalla"><Progreso actual={p.orden} />
      <div className="jt-jp-cuerpo">
        <div className="jt-jp-preg">
          <h1 className="jt-enunciado" tabIndex={-1} ref={titulo}>{p.texto}</h1>
          <div className={`jt-reloj ${ms <= 5000 ? "jt-urgente" : ""}`} aria-hidden="true">
            <svg viewBox="0 0 66 66"><circle className="jt-fondo" cx="33" cy="33" r="27" /><circle className="jt-arco" cx="33" cy="33" r="27" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} /></svg>
            <b>{seg}</b><small>seg</small>
          </div>
        </div>
        <div className="jt-opciones" role="group" aria-label="Opciones">
          {p.opciones.map((o, i) => (
            <button key={o.id} className={`jt-op ${elegida === o.id ? "jt-elegida" : ""}`} disabled={!opcionesHabilitadas(envio)} onClick={() => elegir(o.id)}>
              <span className="jt-letra" aria-hidden="true">{"ABCD"[i]}</span><span>{o.texto}</span><span className="sr">(tecla {i + 1})</span>
            </button>))}
        </div>
        <div className="jt-jp-pie"><span role="status" aria-live="polite">{textoEstado(envio) || "Tocá una opción o usá las teclas 1–4 / A–D."}</span><span className="jt-chip-local">Reloj estimado · lo mide el servidor</span></div>
      </div></div></div>);
}

// ---------- Piezas ----------
function Marco({ children }: { children: React.ReactNode }) {
  return <div className="jt"><div className="jt-wrap" style={{ paddingTop: 16, paddingBottom: 24, display: "grid", gap: 12 }}>{children}</div></div>;
}
function Boleto({ kicker, children }: { kicker: string; children: React.ReactNode }) {
  return (<div className="jt-trivia-top"><div className="jt-trivia-arte"><img src="/juegos/trivia/hero-trivia-760.webp" srcSet="/juegos/trivia/hero-trivia-760.webp 760w, /juegos/trivia/hero-trivia-1400.webp 1400w" sizes="(min-width: 800px) 600px, 360px" alt="" /></div>
    <section className="jt-boleto"><span className="jt-kicker">{kicker}</span>{children}</section></div>);
}
function Progreso({ actual }: { actual: number }) {
  return (<div className="jt-jp-top"><div className="jt-progreso" role="progressbar" aria-label="Avance" aria-valuemin={1} aria-valuemax={5} aria-valuenow={actual}>
    {[1, 2, 3, 4, 5].map((o) => <span key={o} className={o < actual ? "jt-hecha" : o === actual ? "jt-actual" : ""} />)}</div><span className="jt-cuenta">{actual} de 5</span></div>);
}
function DonTito({ plazoS }: { plazoS: number }) {
  return (<div className="jt-tito-previa"><img src="/juegos/trivia/tito-claqueta.webp" alt="" /><div className="jt-globo"><b>Don Tito:</b> {plazoS} segundos por pregunta, cinco preguntas y sin volver atrás. Pensá rápido, pero sin apuro.</div></div>);
}
function PreviaInvitado({ plazoMs }: { plazoMs: number }) {
  const [aviso, setAviso] = useState(false);
  return (<Marco>
    <div className="jt-aviso">Jugás sin competir. Si empezás como invitado, este desafío no sumará al ranking aunque después inicies sesión.</div>
    <DonTito plazoS={Math.round(plazoMs / 1000)} />
    <Link className="jt-btn jt-btn-yump jt-btn-full" href="/cuenta">Iniciar sesión y competir</Link>
    <button className="jt-btn jt-btn-sec jt-btn-full" onClick={() => setAviso(true)}>Jugar como invitado</button>
    {aviso && <p className="jt-nota" role="status"><span className="jt-estado-conexion">No conectado todavía</span> El modo invitado está aprobado pero su servicio todavía no existe.</p>}
  </Marco>);
}
function PreviaCompetitiva({ plazoMs, alEmpezar }: { plazoMs: number; alEmpezar: () => void }) {
  const [yendo, setYendo] = useState(false);
  return (<Marco>
    <div className="jt-opcion-modo jt-activa"><h3>Partida competitiva</h3>
      <ul><li>Cuenta para el ranking del mes.</li><li>Se guardan tus respuestas y tus tiempos en tu cuenta.</li><li>Es tu único intento de este desafío, en cualquier dispositivo: si cerrás la app, el reloj sigue.</li>
        <li>El tiempo lo mide Yump desde que te envía la pregunta hasta que recibe tu respuesta, con la conexión incluida. El reloj de la pantalla es una estimación: si tocás muy cerca del final, tu respuesta puede llegar tarde.</li></ul></div>
    <DonTito plazoS={Math.round(plazoMs / 1000)} />
    <button className="jt-btn jt-btn-yump jt-btn-full" disabled={yendo} onClick={() => { setYendo(true); alEmpezar(); }}>¡Que empiece la función!</button>
  </Marco>);
}
function ResultadoVista({ r, anterior }: { r: Extract<Resultado, { listo: true }>; anterior: boolean }) {
  const [abiertas, setAbiertas] = useState<Record<number, boolean>>({});
  const tiempo = formatearDecimas(r.total_decimas);
  const frase = r.aciertos === 5 ? "¡Perfecto! Esto merece un aplauso de pie." : r.aciertos >= 3 ? "¡Muy bien! Se nota que mirás de todo." : r.aciertos >= 1 ? "Nada mal. Mañana hay revancha." : "Hoy no fue. Igual te dejo para ver algo lindo.";
  const texto = (p: ResultadoPregunta, id: string | null) => p.opciones.find((o) => o.id === id)?.texto ?? "";
  return (<div className="jt">
    <section className="jt-res-hero"><div className="jt-res-in"><div className="jt-res-txt">
      <span className="jt-kicker">{anterior ? `Desafío del ${fechaCorta(r.fecha)}` : "Trivia diaria"} · Competitiva</span><h1 tabIndex={-1}>{frase}</h1>
      <div className="jt-marcador">
        <div className="jt-marca jt-aciertos"><div className="jt-lbl">Aciertos</div><div className="jt-val">{r.aciertos}<small>/5</small></div>
          <div className="jt-puntitos" aria-hidden="true">{r.preguntas.map((p) => <i key={p.orden} className={p.estado === "correcta" ? "jt-ok" : p.estado === "incorrecta" ? "jt-mal" : ""} />)}</div></div>
        <div className="jt-marca jt-tiempo"><div className="jt-lbl">Tiempo</div><div className="jt-val">{tiempo}</div><div className="jt-sub">incluye incorrectas y agotadas</div></div>
      </div>
      <div className="jt-fila-btn"><button className="jt-btn jt-btn-vidrio" onClick={() => void compartir({ titulo: "Yump Play", texto: textoCompartir(r, tiempo, null), url: URL_TRIVIA }).catch(() => {})}>Compartir</button>
        {anterior && <button className="jt-btn jt-btn-yump" onClick={() => location.reload()}>Ir al desafío de hoy</button>}</div>
    </div><img className="jt-res-ilus" src={r.aciertos >= 3 ? "/juegos/trivia/tito-telefono.webp" : "/juegos/trivia/tito-claqueta.webp"} alt="" /></div></section>
    <div className="jt-wrap" style={{ paddingTop: 16, paddingBottom: 24 }}>
      <h2 style={{ fontFamily: "var(--display)", fontSize: 18 }}>Tus cinco respuestas</h2>
      <ol className="jt-resumen">{r.preguntas.map((p) => {
        const cls = p.estado === "correcta" ? "jt-ok" : p.estado === "incorrecta" ? "jt-mal" : "jt-agot", ab = !!abiertas[p.orden];
        return (<li key={p.orden} className={`jt-r-item ${cls} ${ab ? "jt-abierto" : ""}`}>
          <button aria-expanded={ab} onClick={() => setAbiertas((a) => ({ ...a, [p.orden]: !a[p.orden] }))}>
            <span className={`jt-r-ico ${cls}`} aria-hidden="true">{p.estado === "correcta" ? "✓" : p.estado === "incorrecta" ? "✕" : "⏱"}</span>
            <span className="jt-r-txt">{p.orden}. {p.texto}<small>{p.estado === "correcta" ? "Acertaste" : p.estado === "incorrecta" ? "Incorrecta" : p.entregada ? "Tiempo agotado" : "No llegaste a esta pregunta"} · {formatearDecimas(Math.ceil(p.us / 100_000))}</small></span></button>
          {ab && <div className="jt-r-det">
            {p.estado === "incorrecta" && <p className="jt-elegiste">Elegiste: {texto(p, p.opcion)}</p>}
            <p className="jt-correcta">Respuesta correcta: {texto(p, p.correcta)}</p>
            {p.explicacion && <p>{p.explicacion}</p>}
            {(p.fuente_nombre || p.fuente_url) && <p>Fuente: {p.fuente_url ? <a href={p.fuente_url} target="_blank" rel="noopener noreferrer">{p.fuente_nombre || p.fuente_url}</a> : p.fuente_nombre}</p>}
          </div>}</li>);
      })}</ol>
      <p className="jt-nota">El tiempo de cada pregunta se muestra redondeado; el total se calcula sumando los tiempos exactos y redondeando una sola vez.</p>
    </div></div>);
}
