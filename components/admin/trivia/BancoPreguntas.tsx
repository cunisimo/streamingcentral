"use client";
// «Yump Play» · panel editorial: BANCO DE PREGUNTAS (etapa 1).
//
// CONECTADO a la base: lee y escribe `trivia_preguntas` con la sesión del admin.
// La base sólo lo permite al admin con MFA (policies `is_admin_mfa()`, migración
// 026); este panel no usa service_role. Las reglas de forma son las de
// lib/trivia/editorial-nucleo.ts, las mismas que valida la base en lo esencial.
//
// Lo que NO hace, porque depende de decisiones abiertas (docs/YUMP-PLAY.md §12):
//   - tandas, revisión, programación y calendario (E-03, E-04);
//   - reuso de preguntas (E-02): no se aplica ninguna ventana;
//   - la fuente es OPCIONAL (E-01, decisión del dueño): sin avisos por su ausencia;
//     si se carga una URL, se valida igual;
//   - fichas vinculadas: búsqueda TMDB con /api/admin-search (admin + MFA); el
//     resultado del jugador enlaza «Ver ficha de …».
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import {
  LIMITES_TRIVIA, REGLAS_RECOMENDADAS, hayErrores, normalizarPregunta, nuevoIdOpcion, validarBorradorPregunta,
  validarPreguntaLista, type CamposPregunta, type ErroresPregunta, type ReglasEditoriales,
} from "@/lib/trivia/editorial-nucleo";

/** Reglas aprobadas: fuente opcional (E-01). El reuso (E-02) se valida al programar la tanda. */
const REGLAS_PANEL: ReglasEditoriales = { ...REGLAS_RECOMENDADAS, fuenteObligatoria: false };
export interface TituloBusqueda { id: number; tipo: "movie" | "tv"; titulo: string; year: number | null }
/** El transporte vive en la página de app/admin (no viaja en el artefacto nativo). */
export type BuscarTitulos = (q: string) => Promise<TituloBusqueda[]>;

interface Fila {
  id: string; texto: string; lista: boolean; actualizada_en: string;
  opciones: { id: string; texto: string }[]; correcta_id: string | null;
  explicacion: string; fuente_nombre: string | null; fuente_url: string | null;
  titulos: CamposPregunta["titulos"] | null;
}

const vacia = (): CamposPregunta => ({
  texto: "", opciones: Array.from({ length: 4 }, () => ({ id: nuevoIdOpcion(), texto: "" })),
  correctaId: "", explicacion: "", fuenteNombre: "", fuenteUrl: "", titulos: [],
});
const deFila = (f: Fila): CamposPregunta => {
  const ops = [...(f.opciones ?? [])];
  while (ops.length < 4) ops.push({ id: nuevoIdOpcion(), texto: "" });
  return { texto: f.texto, opciones: ops, correctaId: f.correcta_id ?? "", explicacion: f.explicacion, fuenteNombre: f.fuente_nombre ?? "", fuenteUrl: f.fuente_url ?? "", titulos: f.titulos ?? [] };
};
const aFila = (c: CamposPregunta, lista: boolean) => ({
  texto: c.texto, opciones: c.opciones.filter((o) => o.texto.trim() || lista), correcta_id: c.correctaId || null,
  explicacion: c.explicacion, fuente_nombre: c.fuenteNombre || null, fuente_url: c.fuenteUrl || null, lista,
  titulos: c.titulos,
});

export default function BancoPreguntas({ buscarTitulos }: { buscarTitulos: BuscarTitulos }) {
  // Se crea al llamarlo (efectos y toques), nunca al renderizar: ver TriviaPantalla.
  const sb = supabaseBrowser;
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<string | "nueva" | null>(null);
  const [campos, setCampos] = useState<CamposPregunta>(vacia);
  const [errores, setErrores] = useState<ErroresPregunta>({});
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const { data, error: e } = await sb().from("trivia_preguntas")
      .select("id, texto, lista, actualizada_en, opciones, correcta_id, explicacion, fuente_nombre, fuente_url, titulos")
      .order("actualizada_en", { ascending: false }).limit(200);
    if (e) { setError("No pudimos leer el banco. ¿Entraste con el segundo factor?"); return; }
    setFilas(data as Fila[]);
  }, [sb]);
  useEffect(() => { void cargar(); }, [cargar]);

  const abrir = (f: Fila | null) => { setSel(f ? f.id : "nueva"); setCampos(f ? deFila(f) : vacia()); setErrores({}); setAviso(null); };
  const cambiar = (p: Partial<CamposPregunta>) => setCampos((c) => ({ ...c, ...p }));

  const guardar = async (lista: boolean) => {
    const c = normalizarPregunta({ ...campos, opciones: lista ? campos.opciones : campos.opciones });
    const e = lista ? validarPreguntaLista(c, REGLAS_PANEL) : validarBorradorPregunta(c);
    setErrores(e);
    if (hayErrores(e)) return;
    setGuardando(true); setAviso(null);
    const fila = aFila(c, lista);
    const r = sel && sel !== "nueva"
      ? await sb().from("trivia_preguntas").update(fila).eq("id", sel).select("id").single()
      : await sb().from("trivia_preguntas").insert(fila).select("id").single();
    setGuardando(false);
    if (r.error) {
      setAviso(/trivia_pregunta_publicada/.test(r.error.message)
        ? "Está en una tanda publicada: no se pueden cambiar el enunciado, las opciones, la correcta ni si está lista. La explicación y la fuente sí."
        : `No se guardó: ${r.error.message}`);
      return;
    }
    setSel(r.data.id); setAviso(lista ? "Guardada como lista." : "Borrador guardado.");
    void cargar();
  };

  const n = (s: string, max: number) => <small className="faint">{s.length}/{max}</small>;
  return (
    <div className="sq-adm-grid">
      <div className="sq-adm-col">
        <section className="sq-adm-panel">
          <h2 className="sq-adm-h">Preguntas</h2>
          <p className="sq-adm-nota aviso">Conectado a la base. Tandas, revisión y calendario esperan decisiones pendientes (E-03, E-04).</p>
          <div className="sq-adm-botones"><button className="btn" onClick={() => abrir(null)}>Nueva pregunta</button></div>
          {error && <p className="sq-adm-error" role="alert">{error}</p>}
          {!filas && !error && <p className="faint">Cargando…</p>}
          {filas?.length === 0 && <p className="sq-adm-vacio">El banco está vacío.</p>}
          <ul className="sq-adm-resultados">
            {filas?.map((f) => (
              <li key={f.id}><button className="sq-adm-fila" aria-current={sel === f.id} onClick={() => abrir(f)}>
                <span className="sq-adm-fila-info"><span className="sq-adm-res-t">{f.texto || "(sin enunciado)"}</span>
                  <span className="sq-adm-res-m faint">{f.lista ? "Lista" : "Borrador"}</span></span>
              </button></li>))}
          </ul>
        </section>
      </div>
      <div className="sq-adm-col">
        {!sel ? <section className="sq-adm-panel sq-adm-placeholder"><p className="faint">Elegí una pregunta o creá una nueva.</p></section> : (
          <section className="sq-adm-panel sq-adm-editor">
            <h3 className="sq-adm-h3">{sel === "nueva" ? "Nueva pregunta" : "Editar pregunta"}</h3>
            <label className="sq-adm-campo"><span>Pregunta {n(campos.texto, LIMITES_TRIVIA.texto)}</span>
              <textarea maxLength={LIMITES_TRIVIA.texto} value={campos.texto} onChange={(e) => cambiar({ texto: e.target.value })} /></label>
            {errores.texto && <p className="sq-adm-error">{errores.texto}</p>}
            <fieldset className="sq-adm-campo" style={{ border: 0, padding: 0, marginTop: 12 }}><legend><span className="faint">Opciones (marcá la correcta)</span></legend>
              {campos.opciones.map((o, i) => (
                <div key={o.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input type="radio" name="correcta" style={{ width: "auto", flex: "none" }} aria-label={`Correcta: opción ${"ABCD"[i]}`} checked={campos.correctaId === o.id} onChange={() => cambiar({ correctaId: o.id })} />
                  <input style={{ flex: 1, minWidth: 0 }} aria-label={`Opción ${"ABCD"[i]}`} maxLength={LIMITES_TRIVIA.opcion} value={o.texto}
                    onChange={(e) => cambiar({ opciones: campos.opciones.map((x) => (x.id === o.id ? { ...x, texto: e.target.value } : x)) })} />
                </div>))}
              <small className="faint">El orden que ve el jugador lo decide D-07 (pendiente). La correcta se guarda por id, no por letra.</small>
            </fieldset>
            {(errores.opciones || errores.correcta) && <p className="sq-adm-error">{errores.opciones ?? errores.correcta}</p>}
            <label className="sq-adm-campo"><span>Explicación (se ve al final) {n(campos.explicacion, LIMITES_TRIVIA.explicacion)}</span>
              <textarea maxLength={LIMITES_TRIVIA.explicacion} value={campos.explicacion} onChange={(e) => cambiar({ explicacion: e.target.value })} /></label>
            {errores.explicacion && <p className="sq-adm-error">{errores.explicacion}</p>}
            <label className="sq-adm-campo"><span>Fuente (nombre)</span>
              <input maxLength={LIMITES_TRIVIA.fuenteNombre} value={campos.fuenteNombre} onChange={(e) => cambiar({ fuenteNombre: e.target.value })} /></label>
            <label className="sq-adm-campo"><span>Fuente (enlace)</span>
              <input maxLength={LIMITES_TRIVIA.fuenteUrl} value={campos.fuenteUrl} placeholder="https://" onChange={(e) => cambiar({ fuenteUrl: e.target.value })} /></label>
            {(errores.fuenteNombre || errores.fuenteUrl) && <p className="sq-adm-error">{errores.fuenteNombre ?? errores.fuenteUrl}</p>}
            <FichasVinculadas titulos={campos.titulos} buscarTitulos={buscarTitulos} alCambiar={(titulos) => cambiar({ titulos })} />
            {errores.titulos && <p className="sq-adm-error">{errores.titulos}</p>}
            <div className="sq-adm-botones">
              <button className="btn ghost sq-adm-btn" disabled={guardando} onClick={() => guardar(false)}>Guardar borrador</button>
              <button className="btn sq-adm-btn" disabled={guardando} onClick={() => guardar(true)}>Guardar como lista</button>
            </div>
            <p className="faint" style={{ fontSize: 13 }}>Si la pregunta está en una tanda revisada o programada (y todavía no publicada), cambiar el enunciado, las opciones o la correcta le quita la revisión y la desprograma (E-03).</p>
            <div>
            </div>
            {aviso && <p className="faint" role="status">{aviso}</p>}
            <h3 className="sq-adm-h3">Así la ve el jugador</h3>
            <div className="jt sq-adm-preview"><div className="jt-juego-pantalla" style={{ borderRadius: 16 }}><div className="jt-jp-cuerpo">
              <div className="jt-enunciado">{campos.texto || "…"}</div>
              <div className="jt-opciones">{campos.opciones.map((o, i) => <div key={o.id} className="jt-op"><span className="jt-letra">{"ABCD"[i]}</span><span>{o.texto || "…"}</span></div>)}</div>
            </div></div></div>
          </section>)}
      </div>
    </div>);
}

// Fichas vinculadas: búsqueda TMDB con la ruta del panel (admin + MFA). Se guardan
// tipo, id, nombre y año: el resultado del jugador enlaza a /titulo/<tipo>/<id>.
function FichasVinculadas({ titulos, buscarTitulos, alCambiar }: { titulos: CamposPregunta["titulos"]; buscarTitulos: BuscarTitulos; alCambiar: (t: CamposPregunta["titulos"]) => void }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<TituloBusqueda[]>([]);
  const [buscando, setBuscando] = useState(false);
  const buscar = async () => {
    if (!q.trim()) return;
    setBuscando(true);
    try { setItems((await buscarTitulos(q.trim())).slice(0, 6)); }
    catch { setItems([]); }
    finally { setBuscando(false); }
  };
  return (
    <div className="sq-adm-campo" style={{ marginTop: 12 }}>
      <span>Fichas vinculadas (hasta 4)</span>
      {titulos.map((t) => (
        <div key={`${t.tipo}:${t.tmdbId}`} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{t.nombre ?? `${t.tipo}/${t.tmdbId}`}{t.anio ? ` (${t.anio})` : ""}</span>
          <button className="btn ghost sq-adm-btn" style={{ marginTop: 0 }} onClick={() => alCambiar(titulos.filter((x) => !(x.tipo === t.tipo && x.tmdbId === t.tmdbId)))}>Quitar</button>
        </div>))}
      {titulos.length < 4 && (<>
        <div style={{ display: "flex", gap: 8 }}>
          <input type="search" aria-label="Buscar película o serie en TMDB" placeholder="Buscar película o serie…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void buscar(); } }} />
          <button className="btn ghost sq-adm-btn" style={{ marginTop: 0 }} disabled={buscando} onClick={() => void buscar()}>Buscar</button>
        </div>
        {items.map((it) => (
          <button key={`${it.tipo}:${it.id}`} className="sq-adm-fila" onClick={() => { alCambiar([...titulos, { tipo: it.tipo, tmdbId: it.id, nombre: it.titulo, anio: it.year }]); setItems([]); setQ(""); }}>
            <span className="sq-adm-fila-info"><span className="sq-adm-res-t">{it.titulo}{it.year ? ` (${it.year})` : ""}</span><span className="sq-adm-res-m faint">{it.tipo === "tv" ? "Serie" : "Película"}</span></span>
          </button>))}
      </>)}
    </div>);
}
