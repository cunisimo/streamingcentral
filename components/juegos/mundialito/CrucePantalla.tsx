"use client";
// «Mundialito Yump» · votar UN cruce (`/jugar/mundialito/cruce/?m=&c=`). Elegir no vota: hay que
// confirmar, y el voto es definitivo (lo garantiza la base). Después de votar se ven los
// porcentajes parciales; con el cruce cerrado, votos y porcentajes finales. Sin sesión se ve el
// cruce y se ofrece iniciar sesión, que vuelve acá (lista blanca de destinoTrasLogin).
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import NavYump from "@/components/juegos/NavYump";
import { Toast, useAviso } from "@/components/juegos/torneos/TorneoPiezas";
import {
  RUTA_PORTADA, RUTA_VOTOS, cruceDe, crucesDeRonda, esId, ladoDe, mensajeCruce, mensajeError, nombreRonda, fechaHora, penales, pctDe,
  pendiente, posDe, rutaCruce, rutaMundial, suerte, TEXTO_SUERTE, tituloEn, volverDeCruce, votosDe, type Lado, type MundialMu,
} from "@/lib/mundialito/nucleo";
import { Aviso, Avance, Cargando, FilaCompartir, Ico, Poster, useMundialito } from "./Piezas";

export default function CrucePantalla() {
  return <Suspense fallback={<div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Cargando /></div>}><DesdeQuery /></Suspense>;
}

function DesdeQuery() {
  const q = useSearchParams();
  const m = q.get("m"), c = q.get("c");
  if (!esId(m) || !esId(c)) return <div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Aviso texto="Este cruce no existe." /></div>;
  return <Cruce mid={m.toLowerCase()} cid={c.toLowerCase()} desde={q.get("desde")} />;
}

function Cruce({ mid, cid, desde }: { mid: string; cid: string; desde: string | null }) {
  const api = useMundialito();
  const { user, ready } = useAuth();
  const [m, setM] = useState<MundialMu | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elegido, setElegido] = useState<Lado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [otroMundial, setOtroMundial] = useState<boolean | null>(null);
  const [aviso, avisar] = useAviso();
  const h1 = useRef<HTMLHeadingElement>(null);
  const cargar = useCallback(() => api.mundial(mid).then(setM, (e) => setError(mensajeError(e))), [api, mid]);
  // Con la sesión resuelta: los parciales y «Tu voto» dependen de quién mira.
  useEffect(() => { if (ready) void cargar(); }, [ready, user?.id, cargar]);
  useEffect(() => { setElegido(null); }, [cid]);

  const c = m ? m.cruces.find((x) => x.id === cid) ?? null : null;
  // ¿Hay algo para votar en otro mundial? Sólo cuando ya votaste todo en éste.
  const sig = m && c ? (() => { const p = crucesDeRonda(m, c.ronda).filter(pendiente); return p.find((x) => x.numero > c.numero) ?? p[0] ?? null; })() : null;
  useEffect(() => {
    if (!m || !c || !c.mi_voto || sig || otroMundial !== null) return;
    api.portada().then((p) => setOtroMundial(p.vigentes.some((x) => x.id !== m.id && (x.faltan ?? 0) > 0)), () => setOtroMundial(false));
  }, [api, m, c, sig, otroMundial]);

  if (error) return <div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Aviso texto={error} /></div>;
  if (!m) return <div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Cargando /></div>;
  if (!c || c.a == null || c.b == null) return <div className="jt mu"><NavYump volver={rutaMundial(m.id)} /><Aviso texto="Este cruce todavía no tiene sus dos títulos." volver={rutaMundial(m.id)} boton="Ver el mundial" /></div>;

  const a = tituloEn(m, c.a)!, b = tituloEn(m, c.b)!;
  const r = c.ronda;
  const resuelto = c.fase === "resuelto";
  const puedeVotar = pendiente(c) && !!user;
  const votar = pendiente(c);
  const s = suerte(c);
  const pen = penales(c, tituloEn(m, c.ganador)?.titulo);
  const detenido = m.fase === "cancelado" && !resuelto;
  const titulo = detenido ? "Votación detenida" : votar ? "¿Con cuál te quedás?"
    : c.mi_voto && !resuelto ? "¡Voto registrado!"
    : pen ? pen.titular
    : s ? TEXTO_SUERTE[s] : r === 4 ? "La final" : "Cruce cerrado";
  const confirmar = async () => {
    if (!elegido || enviando) return;
    setEnviando(true);
    try {
      const res = await api.votar(c.id, elegido);
      if (res.resultado === "ya_votado") avisar("Ya habías votado este cruce: tu voto no cambia.");
      setElegido(null);
      await cargar();
      h1.current?.focus({ preventScroll: true });
    } catch (e) { avisar(mensajeError(e)); await cargar(); } finally { setEnviando(false); }
  };

  const lado = (l: Lado) => {
    const t = l === "a" ? a : b;
    const mio = c.mi_voto === l, pasa = resuelto && ladoDe(c, c.ganador) === l;
    const pct = pctDe(c, l), votos = votosDe(c, l);
    const cl = `mu-op ${mio ? "mu-mia" : ""} ${resuelto && !pasa ? "mu-cae" : ""} ${c.mi_voto && !resuelto && !mio ? "mu-otra" : ""} ${pasa ? "mu-pasa" : ""}`;
    const dentro = (<>
      <span className="mu-op-img"><Poster path={t.poster} ancho={500} />
        {mio ? <span className="mu-op-tag"><Ico n="check" />Tu voto</span> : votar ? <span className="mu-op-marca"><Ico n="check" /></span> : null}
        {pasa && <span className="mu-op-pasa">{r === 4 ? "Campeona" : "Avanzó"}</span>}</span>
      <span className="mu-op-nom">{t.titulo}</span>{t.anio && <span className="mu-op-anio">{t.anio}</span>}
      {pct != null && <span className="mu-op-pct"><b>{pct}%</b>{votos != null && <small> · {votos.toLocaleString("es-AR")} {votos === 1 ? "voto" : "votos"}</small>}<span className="mu-barra"><i style={{ ["--p" as string]: pct / 100 }} /></span></span>}
    </>);
    return votar
      ? <button type="button" role="radio" aria-checked={elegido === l} className={cl} onClick={() => setElegido(l)}
          onKeyDown={(e) => { if (/^Arrow/.test(e.key)) { e.preventDefault(); setElegido(l === "a" ? "b" : "a"); (e.currentTarget.parentElement?.querySelector(`[data-l="${l === "a" ? "b" : "a"}"]`) as HTMLElement | null)?.focus(); } }}
          data-l={l}>{dentro}</button>
      : <div className={cl}>{dentro}</div>;
  };

  const ronda = crucesDeRonda(m, r), total = ronda.length;
  let pie: React.ReactNode = null;
  if (votar && !puedeVotar) {
    pie = ready ? (<><Link className="jt-btn jt-btn-yump jt-btn-full" href={`/cuenta?volver=${encodeURIComponent(rutaCruce(m.id, c.id))}`}>Iniciar sesión para votar</Link>
      <p className="jt-nota mu-centro">Sin cuenta podés mirar todo. Para votar necesitás iniciar sesión.</p></>) : null;
  } else if (votar) {
    pie = (<button type="button" className="jt-btn jt-btn-yump jt-btn-full" onClick={() => void confirmar()} disabled={!elegido || enviando}>
      {enviando ? "Votando…" : elegido ? `Votar por ${(elegido === "a" ? a : b).titulo}` : "Elegí una"}</button>);
  } else if (c.mi_voto && !resuelto) {
    pie = (<>{c.parcial && <p className="mu-parcial">Resultado parcial: puede cambiar hasta el cierre.</p>}
      <FilaCompartir clase="mu-pie-fila" avisar={avisar} mensaje={mensajeCruce(m, c, a, b)}>
        {sig ? <Link className="jt-btn jt-btn-yump" href={rutaCruce(m.id, sig.id)}>Siguiente cruce</Link>
          : <Link className="jt-btn jt-btn-yump" href={otroMundial ? `${RUTA_PORTADA}?ver=vigentes` : RUTA_VOTOS}>{otroMundial ? "Votar en otro mundial" : "Ver mis votos"}</Link>}
      </FilaCompartir>
      {!sig && <p className="jt-nota mu-centro">Votaste todo en {m.nombre}.</p>}</>);
  } else if (c.abierto) {
    pie = <FilaCompartir clase="mu-pie-fila" avisar={avisar} mensaje={mensajeCruce(m, c, a, b)} />;
  }

  return (<div className="jt mu"><NavYump volver={volverDeCruce(m, r, desde)} />
    <div className="jt-wrap mu-voto-pant">
      <div className="mu-voto-cab"><p><b>{m.nombre}</b><span>{r === 4 ? "Final" : `${nombreRonda(r)} · cruce ${c.numero} de ${total}`}</span></p>
        {c.abierto && total > 1 && <Avance hechos={ronda.filter((x) => x.mi_voto).length} total={total} />}
        <h1 tabIndex={-1} ref={h1}>{titulo}</h1></div>
      <div className="mu-vs" {...(votar ? { role: "radiogroup", "aria-label": "Elegí una" } : {})}>{lado("a")}<span className="mu-vs-x" aria-hidden="true">VS</span>{lado("b")}</div>
      {pen && c.sorteo && (<div className="mu-penales"><p>{pen.detalle}{s ? ` ${TEXTO_SUERTE[s]}.` : ""}</p>
        <small>Sorteo automático registrado el {fechaHora(c.sorteo.en)}.</small></div>)}
      {m.fase === "cancelado" && (<div className="mu-cancelado mu-cancelado-cruce" role="status"><b>Mundial cancelado</b>{m.motivo_cancelacion && <span>{m.motivo_cancelacion}</span>}
        {detenido && <small>Este cruce no llegó a cerrarse: no tiene ganador.</small>}</div>)}
      <div className="mu-voto-pie">{pie}</div>
    </div>
    <Toast texto={aviso} />
  </div>);
}
