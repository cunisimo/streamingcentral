"use client";
// Panel «Mundialito Yump» (`/admin/mundialito`). Circuito editorial APROBADO por el dueño el
// 13/12/2026 (docs/yump-play/MUNDIALITO.md §6).
//
// Cinco pasos: datos y portada → participantes → octavos → vista previa → programar. Se puede
// guardar el borrador en cualquier momento y sin fecha; programar exige nombre, temática, 16
// participantes y fecha (la descripción es opcional). SÓLO el borrador se edita: un programado se
// desprograma primero. Cancelar (con motivo y confirmación), retirar/restaurar de la vista pública
// y duplicar como borrador. Desde el comienzo los participantes, el cuadro y los votos quedan
// fijos: lo impiden triggers de la base, no este panel. No hay ninguna acción para elegir un
// ganador. Todo pasa por funciones mundialito_admin_* con admin + 2FA (`is_admin_mfa()`), y la
// base vuelve a validar cada dato.
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { clienteMundialito, type MundialAdmin, type TituloAlta } from "@/lib/mundialito/cliente";
import {
  ILUSTRACION, RONDAS, fechaHora, mensajeError, pathDePoster, urlFondo, urlPoster,
  type CruceMu, type MundialMu, type ResumenMu, type TituloMu,
} from "@/lib/mundialito/nucleo";
import {
  GRUPOS, PASOS, accionesDe, avisos, calendario, faltantes, grupoDe, motivoValido, MOTIVO_MAX, inicioIso, intercambiar, localAR, mananaA, mezclar, mismoTitulo, pasoListo,
  textoTramo, type Grupo, type Paso,
} from "@/lib/mundialito/editorial";
import { Arte, Duelo, Ico } from "@/components/juegos/mundialito/Piezas";
import { TarjetaVigente } from "@/components/juegos/mundialito/PortadaPantalla";

export interface Resultado { id: number; tipo: "movie" | "tv"; titulo: string; year: number | null; poster: string | null; fondo?: string | null }
/** Búsqueda TMDB del panel. La define la página de `app/admin` (no viaja en el artefacto nativo). */
export type BuscarTitulosMu = (q: string) => Promise<Resultado[]>;

type Api = ReturnType<typeof clienteMundialito>["admin"];
const FASE_TXT: Record<MundialAdmin["fase"], string> = { borrador: "Borrador", programado: "Programado", en_juego: "En curso", terminado: "Terminado", cancelado: "Cancelado" };
const MOTIVO: Record<string, string> = { empate: "empate", sin_votos: "sin votos" };
const tipoTxt = (t: "movie" | "tv") => (t === "tv" ? "Serie" : "Película");

/** Ayuda desplegable: las explicaciones largas no ocupan la pantalla. */
function Ayuda({ t, children }: { t: string; children: React.ReactNode }) {
  return <details className="mua-ayuda"><summary>{t}</summary><div className="mua-ayuda-c">{children}</div></details>;
}

export default function MundialitoAdmin({ buscarTitulos }: { buscarTitulos: BuscarTitulosMu }) {
  const api = useMemo(() => clienteMundialito({ rpc: (fn, args) => supabaseBrowser().rpc(fn, args) }).admin, []);
  const [lista, setLista] = useState<MundialAdmin[] | null>(null);
  const [activo, setActivo] = useState<boolean | null>(null);
  const [sel, setSel0] = useState<string | null>(null);
  // El aviso vive acá: al cambiar de estado (desprogramar, programar, cancelar) el editor se rearma
  // y un aviso local se perdería justo cuando confirma la acción.
  const [aviso, setAviso] = useState<string | null>(null);
  const setSel = (id: string | null) => { setAviso(null); setSel0(id); };
  const [error, setError] = useState<string | null>(null);
  const cargar = useCallback(async () => {
    try { const l = await api.lista(); setLista(l.mundiales); setActivo(l.activo); setError(null); } catch (e) { setError(mensajeError(e)); }
  }, [api]);
  useEffect(() => { void cargar(); }, [cargar]);
  const elegido = lista?.find((m) => m.id === sel) ?? null;

  return (<div className="admin admin-sq mua">
    <h1 className="section-title">Mundialito Yump</h1>
    <p className="sq-adm-ayuda">Interruptor público: <b>{activo === null ? "…" : activo ? "encendido" : "apagado"}</b>. Apagado, sólo lo ve un admin con 2FA.</p>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {elegido ? <Editor key={`${elegido.id}:${elegido.estado}`} m={elegido} api={api} msg={aviso} setMsg={setAviso} buscarTitulos={buscarTitulos} volver={() => { setSel(null); void cargar(); }}
        abrir={(x) => { setLista((l) => (l ? [x, ...l] : [x])); setSel0(x.id); setAviso(`Borrador creado: «${x.nombre}». Revisalo y programalo cuando esté listo.`); }}
        actualizar={(x) => setLista((l) => l?.map((y) => (y.id === x.id ? x : y)) ?? null)} />
      : <Lista lista={lista} api={api} abrir={(id) => setSel(id)} recargar={cargar} />}
  </div>);
}

// ================================================================== Lista por estado
function Miniatura({ m }: { m: MundialAdmin }) {
  const src = m.portada === "ilustracion" ? ILUSTRACION : urlFondo(m.portada, 300) ?? urlPoster(m.titulos[0]?.poster, 92);
  return <span className="mua-mini">{src && <img src={src} alt="" />}</span>;
}

function Lista({ lista, api, abrir, recargar }: { lista: MundialAdmin[] | null; api: Api; abrir: (id: string) => void; recargar: () => Promise<void> }) {
  const [nombre, setNombre] = useState("");
  const [msg, setMsg] = useState<string | null>(null); const [ocupado, setOcupado] = useState(false);
  const [grupo, setGrupo] = useState<Grupo>("borradores");
  const crear = async () => {
    setOcupado(true);
    try { const m = await api.crear(nombre, "", ""); await recargar(); abrir(m.id); } catch (e) { setMsg(mensajeError(e)); } finally { setOcupado(false); }
  };
  const cuenta = (g: Grupo) => lista?.filter((m) => grupoDe(m.fase, m.oculto) === g).length ?? 0;
  const vista = lista?.filter((m) => grupoDe(m.fase, m.oculto) === grupo) ?? [];
  const meta = (m: MundialAdmin) => {
    const c = calendario(m.inicio ?? "");
    if (m.fase === "borrador") return `${m.titulos.length}/16 participantes · editado ${fechaHora(m.actualizado_en)}`;
    if (m.fase === "programado") return `Empieza ${fechaHora(m.inicio!)} · termina ${c ? fechaHora(c.cierre) : ""}`;
    if (m.fase === "en_juego") { const r = m.cruces.find((x) => x.fase === "votacion"); return `${r ? RONDAS[r.ronda - 1] : ""} · termina ${c ? fechaHora(c.cierre) : ""}`; }
    const oculto = m.oculto ? ` · retirado ${fechaHora(m.oculto_en!)}` : "";
    if (m.fase === "terminado") return `Terminó ${fechaHora(m.terminado_en!)}${m.sorteos ? ` · ${m.sorteos} por penales` : ""}${oculto}`;
    return `${m.cancelado_en_curso ? "Cancelado en curso" : "Cancelado antes de empezar"}: ${m.motivo_cancelacion ?? ""}${oculto}`;
  };
  return (<div className="sq-adm-grid mua-lista-grid">
    <section className="sq-adm-panel"><h2 className="sq-adm-h">Nuevo mundial</h2>
      <div className="field"><label htmlFor="mua-n">Nombre</label><input id="mua-n" value={nombre} maxLength={60} onChange={(e) => setNombre(e.target.value)} placeholder="Noches de terror" /></div>
      <p className="sq-adm-ayuda">Se crea como borrador. El resto (temática, descripción, portada, participantes y fecha) se completa en los pasos siguientes y se puede guardar a medias.</p>
      <div className="sq-adm-botones"><button className="btn" disabled={ocupado || nombre.trim().length < 3} onClick={() => void crear()}>Crear borrador</button></div>
      {msg && <p className="sq-adm-aviso" role="alert">{msg}</p>}
      <Ayuda t="Cómo es el circuito">
        <ol><li><b>Datos y portada:</b> nombre, descripción breve, temática e imagen.</li>
          <li><b>Participantes:</b> los 16 títulos, buscados en TMDB.</li>
          <li><b>Octavos:</b> los ocho cruces, al azar o a mano.</li>
          <li><b>Vista previa:</b> cómo lo va a ver el público.</li>
          <li><b>Programar:</b> fecha y hora de inicio (hora de Argentina). Se calculan las cuatro rondas de 48 h.</li></ol>
        <p>Sólo el borrador se edita. Para cambiar un mundial programado, desprogramalo: vuelve a borrador, lo revisás y lo volvés a programar. Cuando empieza, los participantes, el cuadro y los votos quedan bloqueados, y los resultados se resuelven solos.</p>
      </Ayuda>
      <Ayuda t="Cancelar, retirar y duplicar"><AyudaAcciones /></Ayuda>
    </section>
    <section className="sq-adm-panel"><h2 className="sq-adm-h">Mundiales</h2>
      <div className="mua-grupos" role="tablist" aria-label="Estados">{GRUPOS.map((g) => (
        <button key={g.id} type="button" role="tab" aria-selected={grupo === g.id} className={`mua-grupo ${grupo === g.id ? "on" : ""}`} onClick={() => setGrupo(g.id)}>
          {g.texto} <span>{cuenta(g.id)}</span></button>))}</div>
      {!lista ? <p className="sq-adm-placeholder">Cargando…</p> : !vista.length ? <p className="sq-adm-vacio">No hay mundiales en este estado.</p> : (
        <div className="mua-lista">{vista.map((m) => (<button key={m.id} type="button" className="sq-adm-fila" onClick={() => abrir(m.id)}>
          <Miniatura m={m} />
          <span className="sq-adm-fila-info"><span className="sq-adm-fila-t">{m.nombre}</span><span className="sq-adm-fila-m">{meta(m)}</span></span>
          <span className="mua-chips">{m.oculto && <span className="sq-adm-chip mua-f-oculto">Retirado</span>}<span className={`sq-adm-chip mua-f-${m.fase}`}>{FASE_TXT[m.fase]}</span></span>
        </button>))}</div>)}
    </section>
  </div>);
}

function AyudaAcciones() {
  return (<>
    <p><b>Cancelar</b>: el mundial no se juega o deja de jugarse. Pide un motivo y una confirmación.</p>
    <ul><li><b>Programado, antes de empezar:</b> no hay votos; queda en «Cancelados» y nunca se publica.</li>
      <li><b>En curso:</b> se detienen los votos en el acto. Se conservan los votos y los cruces ya cerrados; el público ve «Cancelado» con el motivo y no hay campeona.</li>
      <li><b>Terminado:</b> no se cancela; conserva su resultado.</li></ul>
    <p><b>Retirar de la vista pública</b>: lo oculta de la portada, «Ganadores», «Mis votos» y el cuadro; el enlace directo dice «Este mundial no está disponible». Los registros se conservan y se puede restaurar. Sólo para un mundial terminado o cancelado: si está en curso, primero hay que cancelarlo. Restaurar un cancelado no lo reanuda.</p>
    <p><b>Duplicar</b>: crea un borrador con los datos, la portada, los participantes y el cuadro. No copia fechas, votos, resultados, sorteos ni ganadora.</p>
    <p>Ninguna acción borra votos ni permite elegir un ganador.</p>
  </>);
}

// ================================================================== Editor
function Editor({ m, api, volver, actualizar, abrir, buscarTitulos, msg, setMsg }: { m: MundialAdmin; api: Api; volver: () => void; actualizar: (m: MundialAdmin) => void;
  abrir: (m: MundialAdmin) => void; buscarTitulos: BuscarTitulosMu; msg: string | null; setMsg: (v: string | null) => void }) {
  const [nombre, setNombre] = useState(m.nombre); const [tema, setTema] = useState(m.tema); const [bajada, setBajada] = useState(m.bajada);
  const [portada, setPortada] = useState<string | null>(m.portada);
  const [titulos, setTitulos] = useState<TituloAlta[]>(m.titulos.map(({ pos: _p, ...t }) => t));
  const [sucio, setSucio] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [inicio, setInicio] = useState(m.inicio ? localAR(m.inicio) : mananaA(20));
  const [paso, setPaso] = useState<Paso>(0);
  const editable = m.editable;
  const datos = { nombre, tema, bajada, portada, titulos };
  const falta = faltantes(datos, { sucio, inicio });
  const sinFecha = falta.filter((f) => f.texto !== "Hay cambios sin guardar.");

  const accion = async (fn: () => Promise<MundialAdmin | boolean>, ok: string) => {
    setOcupado(true); setMsg(null);
    try {
      const r = await fn();
      if (typeof r === "object") { actualizar(r); setTitulos(r.titulos.map(({ pos: _p, ...t }) => t)); setPortada(r.portada); setSucio(false); }
      setMsg(ok);
    } catch (e) { setMsg(mensajeError(e)); } finally { setOcupado(false); }
  };
  const marcar = <T,>(f: (v: T) => void) => (v: T) => { f(v); setSucio(true); };
  const guardar = () => accion(() => api.guardar(m.id, nombre, tema, bajada, titulos, portada), "Borrador guardado.");
  const duplicar = async () => {
    setOcupado(true); setMsg(null);
    try { abrir(await api.duplicar(m.id)); } catch (e) { setMsg(mensajeError(e)); } finally { setOcupado(false); }
  };

  if (!editable) {
    const nota = m.fase === "programado" ? "Programado: todavía no empezó y nadie lo ve. Para cambiar algo, desprogramalo: vuelve a borrador sin fecha, lo revisás y lo volvés a programar."
      : m.fase === "cancelado" ? (m.cancelado_en_curso ? "Cancelado en curso: los votos se detuvieron. El público ve «Cancelado» con el motivo, sin campeona." : "Cancelado antes de empezar: nunca se publicó y no se reprograma.")
      : m.fase === "terminado" ? "Terminado: conserva su resultado. Los participantes, el cuadro y los votos no se editan."
      : "En curso: los participantes, el cuadro y los votos están bloqueados. Los resultados y los avances se resuelven solos; nadie elige ganadores.";
    return (<div className="mua-editor">
      <p><button type="button" className="btn ghost" onClick={volver}>← Todos los mundiales</button></p>
      <div className="sq-adm-panel"><div className="mua-cab"><Miniatura m={m} /><h2 className="sq-adm-ident-t">{m.nombre}</h2>
        {m.oculto && <span className="sq-adm-chip mua-f-oculto">Retirado</span>}<span className={`sq-adm-chip mua-f-${m.fase}`}>{FASE_TXT[m.fase]}</span></div>
        <p className="sq-adm-nota">{nota}</p>
        {m.fase === "cancelado" && <p className="mua-motivo"><b>Motivo:</b> {m.motivo_cancelacion} <small>· {fechaHora(m.cancelado_en!)}</small></p>}
        {m.oculto && <p className="mua-motivo"><b>Retirado de la vista pública</b> el {fechaHora(m.oculto_en!)}. El enlace directo dice «Este mundial no está disponible».</p>}
        {m.inicio && <Calendario inicio={m.inicio} />}
      </div>
      <AccionesAdmin m={m} api={api} ocupado={ocupado} accion={accion} duplicar={() => void duplicar()} />
      {msg && <p className="sq-adm-aviso" role="status">{msg}</p>}
      {m.cruces.length > 0 && <section className="sq-adm-panel"><h2 className="sq-adm-h">Cuadro y resultados</h2>
        <Ayuda t="Qué significa «por penales»"><p>Si al cierre los dos títulos tienen los mismos votos, o ninguno, la base hace un sorteo automático una sola vez y lo deja registrado con su motivo, la hora y el valor sorteado. Ni una recarga ni un cierre simultáneo lo cambian.</p></Ayuda>
        <CuadroAdmin m={m} /></section>}
    </div>);
  }

  const ir = (p: Paso) => { setPaso(p); requestAnimationFrame(() => document.getElementById("mua-paso")?.focus({ preventScroll: false })); };
  return (<div className="mua-editor">
    <p><button type="button" className="btn ghost" onClick={volver}>← Todos los mundiales</button></p>
    <div className="sq-adm-panel mua-cabeza">
      <div className="mua-cab"><Miniatura m={{ ...m, portada, titulos: titulos.map((t, i) => ({ ...t, pos: i + 1, fondo: t.fondo ?? null })) }} /><h2 className="sq-adm-ident-t">{nombre || m.nombre}</h2><span className={`sq-adm-chip mua-f-${m.fase}`}>{FASE_TXT[m.fase]}</span>
</div>
      <ol className="mua-pasos">{PASOS.map((p, i) => (<li key={p}><button type="button" className={`mua-paso ${paso === i ? "on" : ""} ${pasoListo(i as Paso, datos) ? "ok" : ""}`} aria-current={paso === i ? "step" : undefined} onClick={() => ir(i as Paso)}>
        <span className="mua-paso-n">{pasoListo(i as Paso, datos) ? <Ico n="check" /> : i + 1}</span>{p}</button></li>))}</ol>
    </div>

    <section className="sq-adm-panel" id="mua-paso" tabIndex={-1} aria-label={PASOS[paso]}>
      <h2 className="sq-adm-h">{paso + 1}. {PASOS[paso]}</h2>
      {paso === 0 && <PasoDatos {...{ nombre, tema, bajada, portada, titulos }} setNombre={marcar(setNombre)} setTema={marcar(setTema)} setBajada={marcar(setBajada)} setPortada={marcar(setPortada)} />}
      {paso === 1 && <PasoParticipantes titulos={titulos} cambiar={marcar(setTitulos)} buscarTitulos={buscarTitulos} />}
      {paso === 2 && <PasoOctavos titulos={titulos} cambiar={marcar(setTitulos)} />}
      {paso === 3 && <PasoPrevia {...{ nombre, tema, bajada, portada, titulos }} inicio={inicioIso(inicio)} />}
      {paso === 4 && (<PasoProgramar inicio={inicio} setInicio={setInicio} falta={falta} avisos={avisos(datos)} irA={ir} ocupado={ocupado}
        programar={() => void accion(() => api.programar(m.id, inicioIso(inicio)), "Programado. Para cambiarlo, desprogramalo primero.")}
        duplicar={() => void duplicar()}
        borrar={() => { if (confirm(`¿Borrar el borrador «${m.nombre}»? No se puede deshacer.`)) void accion(() => api.borrar(m.id), "Borrado.").then(volver); }} />)}
    </section>

    <div className="mua-barra" role="group" aria-label="Guardar y navegar">
      <button type="button" className="btn ghost" disabled={paso === 0} onClick={() => ir((paso - 1) as Paso)}>Anterior</button>
      <span className="mua-barra-e" role="status">{sucio ? <span className="sq-adm-sucio">Cambios sin guardar</span> : msg ?? (sinFecha.length ? `${sinFecha.length} ${sinFecha.length === 1 ? "dato pendiente" : "datos pendientes"} para programar` : "Listo para programar")}</span>
      <button type="button" className="btn" disabled={ocupado || !sucio} onClick={() => void guardar()}>Guardar borrador</button>
      <button type="button" className="btn ghost" disabled={paso === 4} onClick={() => ir((paso + 1) as Paso)}>Siguiente</button>
    </div>
    {msg && sucio && <p className="sq-adm-aviso" role="status">{msg}</p>}
  </div>);
}

// ---------------------------------------------------------------- Paso 1
function PasoDatos(p: { nombre: string; tema: string; bajada: string; portada: string | null; titulos: TituloAlta[];
  setNombre: (v: string) => void; setTema: (v: string) => void; setBajada: (v: string) => void; setPortada: (v: string | null) => void }) {
  const fondos = p.titulos.filter((t) => t.fondo);
  const opcion = (valor: string | null, img: React.ReactNode, texto: string, key: string) => (
    <button key={key} type="button" className={`mua-portada ${p.portada === valor ? "on" : ""}`} aria-pressed={p.portada === valor} onClick={() => p.setPortada(valor)}>
      <span className="mua-portada-img">{img}</span><span className="mua-portada-t">{texto}</span></button>);
  return (<>
    <div className="field"><label htmlFor="mua-en">Nombre del mundial</label><input id="mua-en" value={p.nombre} maxLength={60} onChange={(e) => p.setNombre(e.target.value)} placeholder="Noches de terror" /></div>
    <div className="field"><label htmlFor="mua-eb">Descripción breve <small>(opcional · {p.bajada.length}/160)</small></label>
      <textarea id="mua-eb" rows={2} value={p.bajada} maxLength={160} onChange={(e) => p.setBajada(e.target.value)} placeholder="Las 16 películas de terror que más nos asustaron. ¿Cuál es la peor pesadilla?" /></div>
    <div className="field mua-corto"><label htmlFor="mua-et">Temática <small>(obligatoria · etiqueta corta, hasta 30)</small></label><input id="mua-et" value={p.tema} maxLength={30} onChange={(e) => p.setTema(e.target.value)} placeholder="Terror" /></div>
    <h3 className="mua-h3">Imagen de portada</h3>
    <div className="mua-portadas">
      {opcion(null, <span className="mu-arte-caja"><Arte posters={p.titulos.slice(0, 4).map((t) => t.poster ?? "").filter(Boolean)} /></span>, "Mosaico automático", "mosaico")}
      {opcion("ilustracion", <img src={ILUSTRACION} alt="" />, "Ilustración de Mundialito", "ilus")}
      {fondos.map((t) => opcion(t.fondo!, <img src={urlFondo(t.fondo, 300) ?? undefined} alt="" />, t.titulo, `${t.tipo}:${t.tmdb_id}`))}
    </div>
    {!fondos.length && <p className="sq-adm-ayuda">{p.titulos.length
      ? "Los participantes cargados no traen imagen de fondo. Al sumar o reemplazar uno desde la búsqueda, su fondo de TMDB aparece acá para elegir."
      : "Cuando sumes participantes, acá aparecen sus imágenes de fondo de TMDB para elegir."}</p>}
    <Ayuda t="¿De dónde sale la portada?">
      <p>Con lo que ya tenemos, sin subir archivos ni generar imágenes:</p>
      <ul><li><b>Mosaico automático</b> (por defecto): los primeros cuatro pósters del cuadro, como hoy.</li>
        <li><b>Ilustración de Mundialito:</b> la imagen propia del juego. Sirve para cualquier temática.</li>
        <li><b>Imagen de fondo de un participante:</b> la escena horizontal que TMDB publica para cada título (la misma fuente que los pósters). Queda bien en la tarjeta y la cabecera.</li></ul>
      <p>Si después se quita ese participante, la portada sigue siendo su imagen: conviene revisarla antes de programar.</p>
    </Ayuda>
  </>);
}

// ---------------------------------------------------------------- Paso 2
function PasoParticipantes({ titulos, cambiar, buscarTitulos }: { titulos: TituloAlta[]; cambiar: (t: TituloAlta[]) => void; buscarTitulos: BuscarTitulosMu }) {
  const [reemplazo, setReemplazo] = useState<number | null>(null);
  const lleno = titulos.length >= 16 && reemplazo === null;
  const elegir = (t: TituloAlta) => {
    if (reemplazo !== null) { const r = [...titulos]; r[reemplazo] = t; cambiar(r); setReemplazo(null); }
    else cambiar([...titulos, t]);
  };
  return (<div className="mua-part">
    <Buscador elegidos={titulos} lleno={lleno} reemplazo={reemplazo === null ? null : titulos[reemplazo]?.titulo ?? null} onElegir={elegir} cancelar={() => setReemplazo(null)} buscarTitulos={buscarTitulos} />
    <div><h3 className="mua-h3">Elegidos · {titulos.length}/16</h3>
      <ol className="mua-grilla">{Array.from({ length: 16 }, (_, i) => { const t = titulos[i]; return (<li key={i} className={`mua-ficha ${reemplazo === i ? "on" : ""} ${t ? "" : "vacia"}`}>
        {t ? (<><span className="mua-ficha-img">{urlPoster(t.poster, 185) ? <img src={urlPoster(t.poster, 185)!} alt="" /> : null}<span className="mua-tipo">{tipoTxt(t.tipo)}</span></span>
          <span className="mua-ficha-t"><b>{t.titulo}</b><small>{t.anio ?? "s/año"}</small></span>
          <span className="mua-ficha-acc"><button type="button" className="btn ghost" onClick={() => setReemplazo(reemplazo === i ? null : i)} aria-pressed={reemplazo === i}>{reemplazo === i ? "Cancelar" : "Reemplazar"}</button>
            <button type="button" className="btn ghost" aria-label={`Quitar ${t.titulo}`} onClick={() => { setReemplazo(null); cambiar(titulos.filter((_, x) => x !== i)); }}>Quitar</button></span></>)
          : <span className="mua-ficha-libre">{i + 1}</span>}
      </li>); })}</ol>
      <Ayuda t="Cómo elegir y reemplazar">
        <p>Buscá en TMDB y tocá «Agregar». Un título que ya está no se puede sumar dos veces. Para cambiar uno, tocá «Reemplazar» en su ficha y elegí el nuevo en la búsqueda: queda en el mismo lugar del cuadro.</p>
        <p>Se reemplaza mientras es borrador. Si ya está programado, primero desprogramalo. El orden de los cruces se arma en el paso siguiente.</p>
      </Ayuda>
    </div>
  </div>);
}

function Buscador({ elegidos, lleno, reemplazo, onElegir, cancelar, buscarTitulos }: { elegidos: TituloAlta[]; lleno: boolean; reemplazo: string | null; onElegir: (t: TituloAlta) => void; cancelar: () => void; buscarTitulos: BuscarTitulosMu }) {
  const [q, setQ] = useState(""); const [res, setRes] = useState<Resultado[]>([]); const [estado, setEstado] = useState("");
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); setEstado(""); return; }
    let vivo = true; setEstado("Buscando…");
    const id = setTimeout(() => { buscarTitulos(q.trim()).then((r) => { if (vivo) { setRes(r); setEstado(r.length ? "" : "Sin resultados."); } }, (e) => { if (vivo) setEstado(mensajeError(e)); }); }, 300);
    return () => { vivo = false; clearTimeout(id); };
  }, [q, buscarTitulos]);
  return (<div className="mua-buscar">
    {reemplazo && <p className="mua-reemplazo">Elegí el título que reemplaza a <b>{reemplazo}</b>. <button type="button" className="btn ghost" onClick={cancelar}>Cancelar</button></p>}
    <div className="field"><label htmlFor="mua-q">Buscar película o serie en TMDB</label><input id="mua-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Alien, Breaking Bad…" disabled={lleno} /></div>
    {lleno && <p className="sq-adm-ayuda">Ya están los 16. Para cambiar uno, usá «Reemplazar» en su ficha.</p>}
    <p className="sq-adm-estado-busqueda" role="status">{estado}</p>
    <div className="mua-res">{res.map((r) => {
      const ya = elegidos.some((e) => mismoTitulo(e, { tipo: r.tipo, tmdb_id: r.id }));
      return (<div key={`${r.tipo}:${r.id}`} className="sq-adm-res">
        {r.poster ? <img className="sq-adm-poster mua-res-p" src={r.poster} alt="" /> : <span className="sq-adm-poster mua-res-p" />}
        <span className="sq-adm-res-info"><span className="sq-adm-res-t">{r.titulo}</span><span className="sq-adm-res-m"><span className="mua-tipo-txt">{tipoTxt(r.tipo)}</span>{r.year ? ` · ${r.year}` : " · s/año"}</span></span>
        <button className="btn ghost" disabled={ya || lleno} onClick={() => onElegir({ tipo: r.tipo, tmdb_id: r.id, titulo: r.titulo.slice(0, 120), anio: r.year, poster: pathDePoster(r.poster), fondo: r.fondo ?? null })}>
          {ya ? "Ya está" : reemplazo ? "Usar este" : "Agregar"}</button>
      </div>);
    })}</div>
  </div>);
}

// ---------------------------------------------------------------- Paso 3
function PasoOctavos({ titulos, cambiar }: { titulos: TituloAlta[]; cambiar: (t: TituloAlta[]) => void }) {
  const [marcado, setMarcado] = useState<number | null>(null);
  const tocar = (i: number) => {
    if (!titulos[i]) return;
    if (marcado === null) setMarcado(i);
    else { if (marcado !== i) cambiar(intercambiar(titulos, marcado, i)); setMarcado(null); }
  };
  if (titulos.length < 2) return <p className="sq-adm-vacio">Primero sumá participantes en el paso 2.</p>;
  return (<>
    <div className="mua-modos">
      <div className="mua-modo"><b>Al azar</b><span>Arma los ocho cruces con un sorteo. Podés repetirlo hasta que te guste.</span>
        <button type="button" className="btn" onClick={() => { setMarcado(null); cambiar(mezclar(titulos)); }}>Mezclar al azar</button></div>
      <div className="mua-modo"><b>A mano</b><span>Tocá un título y después otro: intercambian sus lugares.</span>
        <span className="mua-modo-e" role="status">{marcado === null ? "Ningún título elegido." : <>Elegiste <b>{titulos[marcado].titulo}</b>. Tocá otro para intercambiarlo.</>}</span></div>
    </div>
    {titulos.length < 16 && <p className="sq-adm-nota">Hay {titulos.length} de 16: los cruces incompletos quedan con un lugar libre.</p>}
    <ol className="mua-octavos">{Array.from({ length: 8 }, (_, k) => (<li key={k} className="mua-oct"><span className="mua-oct-n">Cruce {k + 1}</span>
      {[k * 2, k * 2 + 1].map((i, lado) => { const t = titulos[i]; return (<span key={i} className="mua-oct-l">
        {lado === 1 && <span className="mua-vs" aria-hidden="true">vs</span>}
        {t ? (<button type="button" className={`mua-oct-t ${marcado === i ? "on" : ""}`} aria-pressed={marcado === i} onClick={() => tocar(i)}>
          {urlPoster(t.poster, 92) ? <img src={urlPoster(t.poster, 92)!} alt="" /> : <span className="mua-oct-sin" />}<span><b>{t.titulo}</b><small>{tipoTxt(t.tipo)}{t.anio ? ` · ${t.anio}` : ""}</small></span></button>)
          : <span className="mua-oct-t vacio">Lugar libre</span>}</span>); })}
    </li>))}</ol>
    <Ayuda t="Cómo se arma el resto del cuadro"><p>Los ganadores avanzan en orden: el del cruce 1 enfrenta al del 2 en cuartos, el del 3 al del 4, y así. Por eso conviene separar los favoritos: si dos títulos fuertes están en cruces vecinos, se cruzarían en cuartos.</p></Ayuda>
  </>);
}

// ---------------------------------------------------------------- Paso 4
function PasoPrevia(p: { nombre: string; tema: string; bajada: string; portada: string | null; titulos: TituloAlta[]; inicio: string }) {
  const inicio = p.inicio || new Date().toISOString();
  const titulos: TituloMu[] = p.titulos.map((t, i) => ({ pos: i + 1, tipo: t.tipo, tmdb_id: t.tmdb_id, titulo: t.titulo, anio: t.anio, poster: t.poster }));
  const cierra = calendario(inicio)!.rondas[0].cierra;
  const cruces: CruceMu[] = Array.from({ length: 8 }, (_, k) => ({
    id: `previa-${k}`, ronda: 1, numero: k + 1, a: titulos[k * 2] ? k * 2 + 1 : null, b: titulos[k * 2 + 1] ? k * 2 + 2 : null, fase: "votacion", abierto: true,
    abre: inicio, cierra, mi_voto: null, pct_a: null, pct_b: null, parcial: false, votos_a: null, votos_b: null, ganador: null, resolucion: null, sorteo: null, resuelto_en: null,
  }));
  const resumen: ResumenMu = { id: "previa", nombre: p.nombre, tema: p.tema, bajada: p.bajada, fase: "en_juego", inicio, terminado_en: null,
    arte: titulos.slice(0, 4).map((t) => t.poster ?? "").filter(Boolean), portada: p.portada, ronda: 1, cierra, total_ronda: 8, votados_ronda: 0, faltan: null, abiertos: 8, campeon: null, final: null };
  const m: MundialMu = { ...resumen, ahora: inicio, sesion: false, titulos, cruces };
  return (<>
    <p className="sq-adm-ayuda">Así lo va a ver el público cuando empiece, con lo que hay ahora en el editor (también lo no guardado). Los botones no funcionan en la vista previa.</p>
    <div className="mua-previa" inert>
      <div className="jt mu mua-previa-pant"><h3 className="mua-previa-k">Tarjeta en la portada de Mundialito</h3>
        <div className="mu-vigentes"><TarjetaVigente m={resumen} ahora={inicio} /></div></div>
      <div className="jt mu mua-previa-pant"><h3 className="mua-previa-k">Cabecera y octavos</h3>
        <header className="mu-cab"><Arte posters={resumen.arte} portada={p.portada} /><div className="mu-cab-in">{p.tema && <span className="jt-kicker">{p.tema}</span>}<h1>{p.nombre}</h1>
          {p.bajada && <p className="mua-previa-bajada">{p.bajada}</p>}<p className="mu-dat"><b>Octavos</b><span><Ico n="reloj" />Cierra en 2 días</span></p></div></header>
        <div className="jt-wrap mu-ancho"><div className="mu-duelos">{cruces.filter((c) => c.a && c.b).map((c) => <Duelo key={c.id} m={m} c={c} />)}</div></div>
      </div>
    </div>
    <Ayuda t="Qué no muestra la vista previa"><p>No muestra votos ni porcentajes (empieza en cero) ni las rondas siguientes, que se arman solas con los ganadores. La descripción breve aparece en la cabecera del mundial y en los resultados de «Ganadores».</p></Ayuda>
  </>);
}

// ---------------------------------------------------------------- Paso 5
function Calendario({ inicio }: { inicio: string }) {
  const c = calendario(inicio);
  if (!c) return null;
  return (<table className="mua-cal"><caption>Calendario (hora de Argentina, UTC−3)</caption><tbody>
    {c.rondas.map((r) => <tr key={r.ronda}><th scope="row">{r.ronda}</th><td>{textoTramo(r)}</td></tr>)}
    <tr className="mua-cal-fin"><th scope="row">Cierre del mundial</th><td>{fechaHora(c.cierre)}</td></tr></tbody></table>);
}

function PasoProgramar({ inicio, setInicio, falta, avisos, irA, ocupado, programar, duplicar, borrar }: {
  inicio: string; setInicio: (v: string) => void; falta: { paso: Paso; texto: string }[]; avisos: string[]; irA: (p: Paso) => void; ocupado: boolean;
  programar: () => void; duplicar: () => void; borrar: () => void }) {
  const iso = inicioIso(inicio);
  return (<>
    <div className="field mua-corto"><label htmlFor="mua-ini">Fecha y hora de inicio — <b>hora de Argentina (UTC−3)</b></label>
      <input id="mua-ini" type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} /></div>
    {iso && <Calendario inicio={iso} />}
    <h3 className="mua-h3">Revisión</h3>
    {falta.length ? (<ul className="mua-falta">{falta.map((f) => (<li key={f.texto}><span>{f.texto}</span>{f.paso !== 4 && <button type="button" className="btn ghost" onClick={() => irA(f.paso)}>Ir a «{PASOS[f.paso]}»</button>}</li>))}</ul>)
      : <p className="mua-ok"><Ico n="check" /> Está todo para programar.</p>}
    {avisos.map((a) => <p key={a} className="sq-adm-ayuda">{a}</p>)}
    <div className="sq-adm-botones">
      <button className="btn" disabled={ocupado || falta.length > 0} onClick={programar}>Programar</button>
      <button className="btn ghost" disabled={ocupado} onClick={duplicar}>Duplicar como borrador</button>
      <button className="btn ghost sq-adm-btn peligro" disabled={ocupado} onClick={borrar}>Borrar borrador</button>
    </div>
    <Ayuda t="Qué pasa al programar">
      <p>El mundial queda listo para empezar solo a esa hora. Hasta entonces nadie lo ve. Ya programado no se edita: para cambiar participantes, orden, textos, portada o fecha, desprogramalo (vuelve a borrador sin fecha) y después volvé a programarlo.</p>
      <p>Al empezar se bloquean los participantes, el cuadro y los votos. Cada ronda dura 48 h, todos sus cruces cierran juntos y la siguiente abre en ese momento; el mundial termina 8 días después del inicio.</p>
      <p>El borrador se puede guardar en cualquier momento sin fecha: la fecha sólo se usa al programar.</p>
    </Ayuda>
  </>);
}

// ================================================================== Acciones fuera del borrador
type Accion = (fn: () => Promise<MundialAdmin | boolean>, ok: string) => Promise<void>;
function AccionesAdmin({ m, api, ocupado, accion, duplicar }: { m: MundialAdmin; api: Api; ocupado: boolean; accion: Accion; duplicar: () => void }) {
  const a = accionesDe(m.fase, m.oculto);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState(""); const [entiendo, setEntiendo] = useState(false);
  const [retirando, setRetirando] = useState(false);
  const enCurso = m.fase === "en_juego";
  return (<section className="sq-adm-panel"><h2 className="sq-adm-h">Acciones</h2>
    <div className="sq-adm-botones">
      {a.desprogramar && <button type="button" className="btn" disabled={ocupado} onClick={() => void accion(() => api.desprogramar(m.id), "Volvió a borrador, sin fecha. Revisalo y volvé a programarlo.")}>Desprogramar para editar</button>}
      {a.cancelar && !cancelando && <button type="button" className="btn ghost sq-adm-btn peligro" disabled={ocupado} onClick={() => setCancelando(true)}>Cancelar mundial…</button>}
      {a.retirar && !retirando && <button type="button" className="btn ghost" disabled={ocupado} onClick={() => setRetirando(true)}>Retirar de la vista pública…</button>}
      {a.restaurar && <button type="button" className="btn" disabled={ocupado} onClick={() => void accion(() => api.retirar(m.id, false), m.fase === "cancelado" ? "Visible otra vez, como cancelado (no se reanuda)." : "Visible otra vez.")}>Volver a mostrar</button>}
      {a.duplicar && <button type="button" className="btn ghost" disabled={ocupado} onClick={duplicar}>Duplicar como borrador</button>}
    </div>
    {m.fase === "en_juego" && <p className="sq-adm-ayuda">Para retirarlo de la vista pública, primero hay que cancelarlo.</p>}
    {cancelando && (<div className="mua-confirma" role="group" aria-label="Cancelar el mundial">
      <p><b>{enCurso ? "Cancelar en curso" : "Cancelar antes de empezar"}.</b> {enCurso
        ? "Se detienen los votos en el acto. Los votos y los cruces cerrados se conservan; el público verá «Cancelado» con este motivo y no habrá campeona."
        : "No hay votos todavía. No se publica ni se puede reprogramar (podés duplicarlo como borrador)."} No se puede deshacer.</p>
      <div className="field"><label htmlFor="mua-motivo">Motivo (público{enCurso ? "" : " si se llega a mostrar"}) <small>{motivo.trim().length}/{MOTIVO_MAX}</small></label>
        <textarea id="mua-motivo" rows={2} maxLength={MOTIVO_MAX} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por un problema con los derechos de uno de los títulos." /></div>
      <label className="mua-check"><input type="checkbox" checked={entiendo} onChange={(e) => setEntiendo(e.target.checked)} /> Entiendo que la cancelación es definitiva.</label>
      <div className="sq-adm-botones">
        <button type="button" className="btn sq-adm-btn peligro" disabled={ocupado || !entiendo || !motivoValido(motivo)} onClick={() => void accion(() => api.cancelar(m.id, motivo), "Cancelado.").then(() => setCancelando(false))}>Confirmar cancelación</button>
        <button type="button" className="btn ghost" onClick={() => { setCancelando(false); setMotivo(""); setEntiendo(false); }}>Volver</button>
      </div></div>)}
    {retirando && (<div className="mua-confirma" role="group" aria-label="Retirar de la vista pública">
      <p><b>Retirar de la vista pública.</b> Deja de aparecer en la portada, «Ganadores», «Mis votos» y el cuadro; el enlace directo dirá «Este mundial no está disponible». Votos, resultados y sorteos se conservan. Se puede volver a mostrar.</p>
      <div className="sq-adm-botones">
        <button type="button" className="btn" disabled={ocupado} onClick={() => void accion(() => api.retirar(m.id, true), "Retirado de la vista pública.").then(() => setRetirando(false))}>Confirmar retiro</button>
        <button type="button" className="btn ghost" onClick={() => setRetirando(false)}>Volver</button>
      </div></div>)}
  </section>);
}

// ================================================================== Ya empezado: sólo lectura
function CuadroAdmin({ m }: { m: MundialAdmin }) {
  const t = (pos: number | null) => (pos == null ? null : m.titulos.find((x) => x.pos === pos) ?? null);
  return (<div className="mua-rondas">{RONDAS.map((nombre, i) => (<div key={nombre} className="mua-ronda"><h3>{nombre}</h3>
    {m.cruces.filter((c) => c.ronda === i + 1).map((c) => (<div key={c.id} className={`mua-c mua-c-${c.fase}`}>
      <div className="mua-c-l">{[c.a, c.b].map((p, k) => { const x = t(p); return (<span key={k} className={c.ganador != null && c.ganador === p ? "mua-gana" : ""}>
        {x ? x.titulo : "A definir"}{x && c.fase !== "espera" && <small> · {k === 0 ? c.votos_a : c.votos_b} votos</small>}</span>); })}</div>
      {c.resolucion === "sorteo" && c.sorteo
        ? <small className="mua-c-f mua-c-pen">Por penales · {MOTIVO[c.sorteo.motivo] ?? c.sorteo.motivo}<br />Sorteo registrado {fechaHora(c.sorteo.en)} · valor {c.sorteo.valor}</small>
        : <small className="mua-c-f">{c.fase === "espera" ? "A definir"
          : c.fase === "votacion" ? (m.fase === "programado" ? `Abre ${c.abre ? fechaHora(c.abre) : ""}` : m.fase === "cancelado" ? "Votación detenida (cancelado)" : `Votación · cierra ${c.cierra ? fechaHora(c.cierra) : ""}`)
          : "Resuelto por votos"}</small>}
    </div>))}</div>))}</div>);
}
