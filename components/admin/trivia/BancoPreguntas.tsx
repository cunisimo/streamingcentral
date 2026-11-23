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
//   - fuente obligatoria (E-01): se AVISA si falta, no se bloquea;
//   - vincular fichas de TMDB (pendiente de construir: usará /api/admin-search).
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import {
  LIMITES_TRIVIA, REGLAS_RECOMENDADAS, hayErrores, normalizarPregunta, nuevoIdOpcion, validarBorradorPregunta,
  validarPreguntaLista, type CamposPregunta, type ErroresPregunta, type ReglasEditoriales,
} from "@/lib/trivia/editorial-nucleo";

/** E-01 y E-02 pendientes: el panel no las impone. */
const REGLAS_PANEL: ReglasEditoriales = { ...REGLAS_RECOMENDADAS, fuenteObligatoria: false, ventanaReusoDias: null };

interface Fila {
  id: string; texto: string; lista: boolean; actualizada_en: string;
  opciones: { id: string; texto: string }[]; correcta_id: string | null;
  explicacion: string; fuente_nombre: string | null; fuente_url: string | null;
}

const vacia = (): CamposPregunta => ({
  texto: "", opciones: Array.from({ length: 4 }, () => ({ id: nuevoIdOpcion(), texto: "" })),
  correctaId: "", explicacion: "", fuenteNombre: "", fuenteUrl: "", titulos: [],
});
const deFila = (f: Fila): CamposPregunta => {
  const ops = [...(f.opciones ?? [])];
  while (ops.length < 4) ops.push({ id: nuevoIdOpcion(), texto: "" });
  return { texto: f.texto, opciones: ops, correctaId: f.correcta_id ?? "", explicacion: f.explicacion, fuenteNombre: f.fuente_nombre ?? "", fuenteUrl: f.fuente_url ?? "", titulos: [] };
};
const aFila = (c: CamposPregunta, lista: boolean) => ({
  texto: c.texto, opciones: c.opciones.filter((o) => o.texto.trim() || lista), correcta_id: c.correctaId || null,
  explicacion: c.explicacion, fuente_nombre: c.fuenteNombre || null, fuente_url: c.fuenteUrl || null, lista,
});

export default function BancoPreguntas() {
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
      .select("id, texto, lista, actualizada_en, opciones, correcta_id, explicacion, fuente_nombre, fuente_url")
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
                  <span className="sq-adm-res-m faint">{f.lista ? "Lista" : "Borrador"}{!f.fuente_nombre && !f.fuente_url ? " · sin fuente" : ""}</span></span>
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
            {!campos.fuenteNombre.trim() && !campos.fuenteUrl.trim() && <p className="sq-adm-nota aviso">Sin fuente. Si se aprueba E-01, será obligatoria para marcarla lista.</p>}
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
