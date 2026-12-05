"use client";
// «Yump Play» · el recorrido de una partida, igual para cuenta, invitado y
// archivo: pausa → pregunta → envío → … → «Confirmando resultado…» → resultado.
// Quién manda la verdad lo decide el `Juego` (lib/trivia/juegos-motor.ts). UI
// portada del prototipo aprobado (clases jt-*).
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { compartir } from "@/lib/compartir-accion";
import { ErrorTrivia, type PreguntaEntregada, type ResultadoListo, type ResultadoPregunta } from "@/lib/trivia/cliente";
import { mensajeResultado, msHastaReintentar, pasoTrasCerrar, type Paso } from "@/lib/trivia/juego-nucleo";
import type { Juego, Modo } from "@/lib/trivia/juegos-motor";
import {
  ABIERTA, REINTENTOS_MS, alConsultar, alFallarRed, alResponder, alVencerEstimacion, anclar, opcionesHabilitadas,
  restanteMs, segundosVisibles, textoEstado, tocar, type Ancla, type Envio,
} from "@/lib/trivia/reloj-nucleo";
import { formatearDecimas } from "@/lib/trivia/tiempo-nucleo";
import { useClienteTrivia } from "./RankingPiezas";
import { textoRacha } from "@/lib/trivia/racha-nucleo";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const fechaCorta = (iso: string) => { const [, m, d] = iso.split("-"); return `${Number(d)}/${Number(m)}`; };
const MENSAJE: Record<string, string> = {
  trivia_desafio_no_vigente: "Este desafío ya cerró.",
  trivia_sin_sesion: "Tu sesión venció. Iniciá sesión de nuevo.",
  trivia_area_apagada: "Yump Play no está disponible en este momento.",
  trivia_token_invalido: "No pudimos retomar tu partida de invitado.",
  error_red: "Sin conexión. Revisá tu red y probá de nuevo.",
};
export const mensajeDe = (e: unknown) => (e instanceof ErrorTrivia ? MENSAJE[e.codigo] ?? "Algo salió mal. Probá de nuevo." : "Algo salió mal. Probá de nuevo.");

type Vista =
  | { tipo: "cargando" }
  | { tipo: "seguir"; orden: number }
  | { tipo: "entreacto"; orden: number }
  | { tipo: "pregunta"; p: PreguntaEntregada; ancla: Ancla }
  | { tipo: "confirmando" }
  | { tipo: "no-jugada" }
  | { tipo: "resultado"; r: ResultadoListo }
  | { tipo: "error"; mensaje: string };

export default function Recorrido({ juego, inicio, extra, alCambiarFase }: {
  juego: Juego; inicio: Paso;
  /** Pie del resultado (p. ej. «Volver a Trivia Yump», el aviso del invitado con sesión). */
  extra?: { kicker?: string; nota?: React.ReactNode; acciones?: React.ReactNode };
  /** true mientras hay una pregunta en juego (la navegación avisa que el reloj sigue). */
  alCambiarFase?: (enCurso: boolean) => void;
}) {
  const [vista, setVista] = useState<Vista>({ tipo: "cargando" });
  const enCurso = vista.tipo === "pregunta" || vista.tipo === "entreacto" || vista.tipo === "seguir";
  useEffect(() => { alCambiarFase?.(enCurso); }, [enCurso, alCambiarFase]);
  const vivo = useRef(true);
  // Strict Mode monta, desmonta y vuelve a montar: el flag se rearma en cada montaje.
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const poner = useCallback((v: Vista) => { if (vivo.current) setVista(v); }, []);

  const resultado = useCallback(async () => {
    poner({ tipo: "confirmando" });
    for (let i = 0; i < 8; i++) {
      const r = await juego.resultado();
      if ("jugada" in r) return poner({ tipo: "no-jugada" });
      if (r.listo) return poner({ tipo: "resultado", r });
      await esperar(msHastaReintentar(r) ?? 1000);
    }
    throw new ErrorTrivia("resultado_demorado", "resultado demorado");
  }, [juego, poner]);

  const seguirPaso = useCallback(async (paso: Paso) => {
    try {
      if (paso.tipo === "resultado") return await resultado();
      if (paso.tipo === "ofrecer-seguir") return poner({ tipo: "seguir", orden: paso.orden });
      if (!paso.reanuda) { poner({ tipo: "entreacto", orden: paso.orden }); await esperar(900); }   // la pausa no corre el reloj
      const { valor, enviadoLocalMs, recibidoLocalMs } = await juego.entregar(paso.orden);
      poner({ tipo: "pregunta", p: valor, ancla: anclar({ venceEn: valor.vence_en, servidorAhora: valor.servidor_ahora }, { enviadoLocalMs, recibidoLocalMs }) });
    } catch (e) {
      // P-04: si el desafío cerró (00:30) mientras se jugaba, lo que falte lo cierra el servidor.
      if (e instanceof ErrorTrivia && e.codigo === "trivia_desafio_cerrado") return void resultado().catch((x) => poner({ tipo: "error", mensaje: mensajeDe(x) }));
      poner({ tipo: "error", mensaje: mensajeDe(e) });
    }
  }, [juego, resultado, poner]);

  // Arranca una vez por juego (Strict Mode vuelve a montar; la segunda vez no repite el pedido).
  const arrancado = useRef<Juego | null>(null);
  useEffect(() => { if (arrancado.current === juego) return; arrancado.current = juego; void seguirPaso(inicio); }, [juego, inicio, seguirPaso]);

  switch (vista.tipo) {
    case "cargando": return <Marco><p className="jt-nota" role="status">Cargando…</p></Marco>;
    case "error": return <Marco><div className="jt-aviso" role="alert">{vista.mensaje}</div><button className="jt-btn jt-btn-sec" onClick={() => location.reload()}>Reintentar</button></Marco>;
    case "seguir": return (
      <Marco><Boleto kicker={extra?.kicker ?? "Trivia Yump"}><h1>Tenés la trivia en curso</h1>
        <p className="jt-nota">Vas por la pregunta {vista.orden} de 5. La siguiente sale cuando la pedís y su reloj no se pausa.</p>
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump jt-btn-full" onClick={() => seguirPaso({ tipo: "entregar", orden: vista.orden, reanuda: false })}>Continuar trivia</button></div>
      </Boleto></Marco>);
    case "entreacto": return (
      <div className="jt"><div className="jt-juego-pantalla"><Progreso actual={vista.orden} />
        <div className="jt-entreacto" role="status"><div><div className="jt-n">{vista.orden}</div><p className="jt-t">{vista.orden === 1 ? "¡Que empiece la función!" : "Siguiente pregunta"}</p><p className="jt-nota">Esta pausa no corre el reloj.</p></div></div></div></div>);
    case "pregunta": return <Pregunta key={vista.p.orden} juego={juego} p={vista.p} anclaInicial={vista.ancla} alCerrar={(o) => seguirPaso(pasoTrasCerrar(o))} alError={(e) => poner({ tipo: "error", mensaje: mensajeDe(e) })} />;
    case "confirmando": return (
      <Marco><div className="jt-entreacto" role="status" aria-live="polite"><div><p className="jt-t">Confirmando resultado…</p>
        <p className="jt-nota">Esperamos a que el servidor cierre la última pregunta. Puede tardar unos segundos.</p></div></div></Marco>);
    case "no-jugada": return <Marco><Boleto kicker="Trivia Yump"><h1>No jugaste este desafío</h1><p className="jt-nota">El intento cuenta recién cuando se entrega la primera pregunta.</p>{extra?.acciones && <div className="jt-fila-btn">{extra.acciones}</div>}</Boleto></Marco>;
    case "resultado": return <ResultadoTrivia r={vista.r} modo={juego.modo} desafio={juego.desafio} extra={extra} />;
  }
}

// ---------------- Pregunta en curso ----------------
function Pregunta({ juego, p, anclaInicial, alCerrar, alError }: {
  juego: Juego; p: PreguntaEntregada; anclaInicial: Ancla; alCerrar: (orden: number) => void; alError: (e: unknown) => void;
}) {
  const [ancla, setAncla] = useState(anclaInicial);
  const [envio, setEnvio] = useState<Envio>(ABIERTA);
  const [ahora, setAhora] = useState(() => performance.now());
  const envioRef = useRef(envio); envioRef.current = envio;
  const anclaRef = useRef(ancla); anclaRef.current = ancla;
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, []);
  useEffect(() => { const id = setInterval(() => setAhora(performance.now()), 100); return () => clearInterval(id); }, []);

  const consultar = useCallback(async () => {
    const r = await juego.fila(p.orden, restanteMs(anclaRef.current, performance.now()));
    if (r.venceEn && r.servidorAhora && r.muestra) setAncla(anclar({ venceEn: r.venceEn, servidorAhora: r.servidorAhora }, r.muestra));
    return r.fila;
  }, [juego, p.orden]);

  // Envía (y reenvía con el MISMO id y la misma opción) hasta que hay una respuesta.
  const enviar = useCallback(async (inicial: Envio) => {
    let e = inicial;
    for (let vueltas = 0; vueltas < 3 && (e.fase === "enviando" || e.fase === "consultando"); vueltas++) {
      while (e.fase === "enviando") {
        try { e = alResponder(e, await juego.responder(p.orden, e.opcion, e.idIntento)); }
        catch (err) {
          if (!(err instanceof ErrorTrivia) || err.codigo !== "error_red") return alError(err);
          const intento = e.fase === "enviando" ? e.reintentos : 0;
          e = alFallarRed(e); setEnvio(e);
          if (e.fase === "enviando") await esperar(REINTENTOS_MS[intento]);
        }
      }
      if (e.fase === "consultando") { try { e = alConsultar(e, await consultar()); } catch (err) { return alError(err); } }
      setEnvio(e);
    }
    setEnvio(e);
    if (e.fase === "confirmada" || e.fase === "fuera_de_plazo") { await esperar(e.fase === "fuera_de_plazo" ? 1600 : 450); alCerrar(p.orden); }
  }, [juego, p.orden, consultar, alCerrar, alError]);

  const elegir = useCallback((opcion: string) => {
    const e = tocar(envioRef.current, opcion, crypto.randomUUID());
    if (e === envioRef.current) return;     // ya había una elección: queda bloqueada
    setEnvio(e); void enviar(e);
  }, [enviar]);

  const ms = restanteMs(ancla, ahora);
  // Al llegar a cero la ESTIMACIÓN: se bloquea y se consulta lo oficial (sin cerrar antes).
  useEffect(() => {
    if (ms > 0 || envioRef.current.fase !== "abierta") return;
    const e = alVencerEstimacion(envioRef.current);
    setEnvio(e);
    consultar().then((f) => { const n = alConsultar(e, f); setEnvio(n); if (n.fase === "fuera_de_plazo" || n.fase === "confirmada") void enviar(n); }).catch(alError);
  }, [ms, consultar, enviar, alError]);

  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      const i = "1234".indexOf(ev.key) >= 0 ? "1234".indexOf(ev.key) : "abcd".indexOf(ev.key.toLowerCase());
      if (i >= 0 && i < p.opciones.length && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); elegir(p.opciones[i].id); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [p.opciones, elegir]);

  const seg = segundosVisibles(ms), frac = Math.max(0, Math.min(1, ms / p.plazo_ms)), C = 2 * Math.PI * 27;
  const elegida = envio.fase === "enviando" || envio.fase === "confirmada" ? envio.opcion : envio.fase === "consultando" ? envio.pendiente?.opcion : undefined;
  const etiqueta = juego.modo === "archivo" ? "Archivo · práctica, no suma" : juego.modo === "invitado" ? "Invitado · no suma al ranking" : "Reloj estimado · lo mide el servidor";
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
        <div className="jt-jp-pie"><span role="status" aria-live="polite">{textoEstado(envio) || "Tocá una opción o usá las teclas 1–4 / A–D."}</span><span className="jt-chip-local">{etiqueta}</span></div>
      </div></div></div>);
}

// ---------------- Resultado ----------------
export function ResultadoTrivia({ r, modo, desafio, extra }: { r: ResultadoListo; modo: Modo; desafio: number | null; extra?: { kicker?: string; nota?: React.ReactNode; acciones?: React.ReactNode } }) {
  const [abiertas, setAbiertas] = useState<Record<number, boolean>>({});
  const tiempo = formatearDecimas(r.total_decimas);
  const frase = r.aciertos >= 5 ? "¡Perfecto! Esto merece un aplauso de pie." : r.aciertos >= 3 ? "¡Muy bien! Se nota que mirás de todo." : r.aciertos >= 1 ? "Nada mal. Mañana hay revancha." : "Hoy no fue. Igual te dejo para ver algo lindo.";
  const texto = (p: ResultadoPregunta, id: string | null) => p.opciones.find((o) => o.id === id)?.texto ?? "";
  const validas = 5 - r.anuladas;
  const kicker = extra?.kicker ?? (modo === "archivo" ? `Archivo · ${fechaCorta(r.fecha)} · Práctica` : modo === "invitado" ? "Trivia Yump · Invitado" : "Trivia Yump · Competitiva");
  return (<div className="jt">
    <section className="jt-res-hero"><div className="jt-res-in"><div className="jt-res-txt">
      <span className="jt-kicker">{kicker}</span><h1 tabIndex={-1}>{frase}</h1>
      <div className="jt-marcador">
        <div className="jt-marca jt-aciertos"><div className="jt-lbl">Aciertos</div><div className="jt-val">{r.aciertos}<small>/{validas}</small></div>
          <div className="jt-puntitos" aria-hidden="true">{r.preguntas.map((p) => <i key={p.orden} className={p.estado === "correcta" ? "jt-ok" : p.estado === "incorrecta" ? "jt-mal" : ""} />)}</div></div>
        <div className="jt-marca jt-tiempo"><div className="jt-lbl">Tiempo</div><div className="jt-val">{tiempo}</div><div className="jt-sub">incluye incorrectas y agotadas</div></div>
      </div>
      {modo === "competitiva" && <PosicionDelMes mes={r.fecha.slice(0, 7)} />}
      {modo === "invitado" && <p className="jt-nota" style={{ marginTop: 12, color: "var(--jt-on-dim)" }}>Partida de invitado: queda sólo en este dispositivo. No es un resultado verificado y no cuenta para el ranking.</p>}
      {modo === "archivo" && <p className="jt-nota" style={{ marginTop: 12, color: "var(--jt-on-dim)" }}>Partida del archivo: no suma al ranking, a los grupos ni a la racha.</p>}
      {r.anuladas > 0 && <p className="jt-nota" style={{ marginTop: 8, color: "var(--jt-on-dim)" }}>{r.anuladas === 1 ? "Una pregunta fue anulada" : `${r.anuladas} preguntas fueron anuladas`}: no suma acierto ni tiempo a nadie.</p>}
      {extra?.nota}
      <div className="jt-fila-btn">
        <button className="jt-btn jt-btn-vidrio" onClick={() => void compartir(mensajeResultado(r, desafio)).catch(() => {})}>Compartir</button>
        {extra?.acciones}
      </div>
    </div><img className="jt-res-ilus" src={r.aciertos >= 3 ? "/juegos/trivia/tito-telefono.webp" : "/juegos/trivia/tito-claqueta.webp"} alt="" /></div></section>
    <div className="jt-wrap" style={{ paddingTop: 16, paddingBottom: 24 }}>
      <h2 style={{ fontFamily: "var(--display)", fontSize: 18 }}>Tus cinco respuestas</h2>
      <ol className="jt-resumen">{r.preguntas.map((p) => {
        const cls = p.estado === "correcta" ? "jt-ok" : p.estado === "incorrecta" ? "jt-mal" : "jt-agot", ab = !!abiertas[p.orden];
        const etiqueta = p.estado === "correcta" ? "Acertaste" : p.estado === "incorrecta" ? "Incorrecta" : p.estado === "anulada" ? "Anulada" : p.entregada ? "Tiempo agotado" : "No llegaste a esta pregunta";
        const ver = p.estado === "correcta" ? "Ver explicación" : p.estado === "anulada" ? "Ver motivo" : "Ver respuesta correcta";
        const ocultar = p.estado === "correcta" ? "Ocultar explicación" : p.estado === "anulada" ? "Ocultar motivo" : "Ocultar respuesta";
        const det = `jt-r-det-${p.orden}`;
        return (<li key={p.orden} className={`jt-r-item ${cls} ${ab ? "jt-abierto" : ""}`}>
          <button type="button" aria-expanded={ab} aria-controls={det} onClick={() => setAbiertas((a) => ({ ...a, [p.orden]: !a[p.orden] }))}>
            <span className={`jt-r-ico ${cls}`} aria-hidden="true">{p.estado === "correcta" ? "✓" : p.estado === "incorrecta" ? "✕" : p.estado === "anulada" ? "—" : "⏱"}</span>
            <span className="jt-r-txt">{p.orden}. {p.texto}<small>{etiqueta}{p.us != null ? ` · ${formatearDecimas(Math.ceil(p.us / 100_000))}` : ""}</small></span>
            <span className="jt-r-ver">{ab ? ocultar : ver}<svg className="jt-r-flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></span></button>
          {ab && <div className="jt-r-det" id={det}>
            {p.estado === "anulada" && <p>Anulada: {p.motivo_anulacion}. No suma acierto ni tiempo a nadie.</p>}
            {p.estado === "incorrecta" && <p className="jt-elegiste">Elegiste: {texto(p, p.opcion)}</p>}
            <p className="jt-correcta">Respuesta correcta: {texto(p, p.correcta)}</p>
            {p.explicacion && <p>{p.explicacion}</p>}
            {(p.fuente_nombre || p.fuente_url) && <p>Fuente: {p.fuente_url ? <a href={p.fuente_url} target="_blank" rel="noopener noreferrer">{p.fuente_nombre || p.fuente_url}</a> : p.fuente_nombre}</p>}
            {p.titulos?.map((t) => <Link key={`${t.tipo}:${t.tmdbId}`} className="jt-ficha-link" href={`/titulo/${t.tipo}/${t.tmdbId}`}>Ver ficha de {t.nombre ?? "la película o serie"}{t.anio ? ` (${t.anio})` : ""}</Link>)}
          </div>}</li>);
      })}</ol>
      <p className="jt-nota">El tiempo de cada pregunta se muestra redondeado; el total se calcula sumando los tiempos exactos y redondeando una sola vez.</p>
      {modo !== "archivo" && <p className="jt-nota"><Link href="/jugar/trivia/archivo">Jugar desafíos anteriores en el archivo</Link></p>}
    </div></div>);
}

// ---------------- Posición del mes (etapa 2) ----------------
// Se pide UNA vez, al mostrar el resultado competitivo: así la posición se
// actualiza al terminar la partida sin consultas en segundo plano.
function PosicionDelMes({ mes }: { mes: string }) {
  const api = useClienteTrivia();
  const [pos, setPos] = useState<{ pos: number; aciertos: number } | null | undefined>(undefined);
  const [racha, setRacha] = useState(0);
  useEffect(() => {
    let vivo = true;
    api.ranking(mes, 1).then((x) => { if (vivo) setPos(x.yo ? { pos: x.yo.pos, aciertos: x.yo.aciertos } : null); }).catch(() => { if (vivo) setPos(null); });
    api.racha().then((x) => { if (vivo) setRacha(x.dias); }).catch(() => {});
    return () => { vivo = false; };
  }, [api, mes]);
  return (<div className="jt-res-chips">
    {pos && <span className="jt-pill jt-oro">🏆 #{pos.pos} del mes · {pos.aciertos} aciertos</span>}
    {racha > 0 && <span className="jt-pill">🔥 {textoRacha(racha)}</span>}
    <Link className="jt-pill" href="/jugar/trivia/ranking">Ver ranking de la trivia</Link>
  </div>);
}

// ---------------- Piezas ----------------
export function Marco({ children }: { children: React.ReactNode }) {
  return <div className="jt"><div className="jt-wrap" style={{ paddingTop: 16, paddingBottom: 24, display: "grid", gap: 12 }}>{children}</div></div>;
}
export function Boleto({ kicker, children }: { kicker: string; children: React.ReactNode }) {
  return (<div className="jt-trivia-top"><div className="jt-trivia-arte"><img src="/juegos/trivia/hero-trivia-v2-800.webp" srcSet="/juegos/trivia/hero-trivia-v2-800.webp 800w, /juegos/trivia/hero-trivia-v2-1500.webp 1500w" sizes="(min-width: 720px) 688px, calc(100vw - 32px)" width={1500} height={500} alt="Trivia Yump" /></div>
    <section className="jt-boleto"><span className="jt-kicker">{kicker}</span>{children}</section></div>);
}
function Progreso({ actual }: { actual: number }) {
  return (<div className="jt-jp-top"><div className="jt-progreso" role="progressbar" aria-label="Avance" aria-valuemin={1} aria-valuemax={5} aria-valuenow={actual}>
    {[1, 2, 3, 4, 5].map((o) => <span key={o} className={o < actual ? "jt-hecha" : o === actual ? "jt-actual" : ""} />)}</div><span className="jt-cuenta">{actual} de 5</span></div>);
}
export function DonTito({ plazoS }: { plazoS: number }) {
  return (<div className="jt-tito-previa"><img src="/juegos/trivia/tito-claqueta.webp" alt="" /><div className="jt-globo"><b>Don Tito:</b> {plazoS} segundos por pregunta, cinco preguntas y sin volver atrás. Pensá rápido, pero sin apuro.</div></div>);
}
