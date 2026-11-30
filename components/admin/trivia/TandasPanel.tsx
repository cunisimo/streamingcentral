"use client";
// «Yump Play» · panel editorial: TANDAS (E-03 y E-04, aprobadas el 23/11/2026).
//
// CONECTADO a la base: funciones trivia_admin_* (security definer, cada una
// exige is_admin_mfa()). La base es la que hace cumplir las reglas; este panel
// las muestra y avisa antes:
//   - armar: hasta 5 preguntas LISTAS; editar una tanda revisada o programada le
//     quita la revisión y, si estaba programada, la desprograma (E-03);
//   - programar exige «Marcar revisada» explícito y un día a partir de mañana;
//   - publicada (programada y su día empezó) no se modifica (E-04).
// E-02 (aprobada): una pregunta vuelve a usarse 180 días después de otra
// publicación suya; elegirla es la selección explícita, el panel AVISA dónde se
// usó y la base lo valida al programar. Sin reciclado automático de tandas.
// D-06 (aprobada): 20 s por pregunta; el plazo no cambia dentro de un mes.
// P-05 (aprobada): en una tanda publicada, cada pregunta se puede anular con
// motivo antes del cierre mensual.
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";

type Estado = "borrador" | "revisada" | "programada";
interface PreguntaTanda { orden: number; id: string; texto: string; lista: boolean; usada_en: string[]; anulada_en: string | null; anulada_motivo: string | null }
interface Tanda {
  id: number; estado: Estado; fecha: string | null; plazo_ms: number; revisada_en: string | null;
  publicada: boolean; se_puede_anular: boolean; partidas: number; preguntas: PreguntaTanda[];
}
interface PreguntaBanco { id: string; texto: string; opciones: { id: string; texto: string }[]; correcta_id: string | null }

const MENSAJES: Record<string, string> = {
  trivia_tanda_incompleta: "Para revisarla hacen falta 5 preguntas listas.",
  trivia_tanda_sin_revisar: "Primero marcala como revisada.",
  trivia_tanda_ya_programada: "Ya está programada.",
  trivia_fecha_no_futura: "Elegí un día a partir de mañana.",
  trivia_fecha_ocupada: "Ese día ya tiene una tanda.",
  trivia_tanda_publicada: "Esta tanda ya está publicada: no se puede modificar.",
  trivia_tanda_programada: "Desprogramala antes de borrarla.",
  trivia_tanda_invalida: "Hay preguntas repetidas o más de 5.",
  trivia_pregunta_no_lista: "Sólo se pueden usar preguntas listas.",
  trivia_sin_permiso: "Necesitás entrar con el segundo factor.",
  trivia_reuso_antes_de_180: "Una de las preguntas se publicó hace (o se publicará en) menos de 180 días de esa fecha.",
  trivia_plazo_distinto_en_el_mes: "Ese mes ya tiene tandas con otro plazo: no se cambia dentro de un campeonato.",
  trivia_ya_anulada: "Esa pregunta ya está anulada.",
  trivia_motivo_obligatorio: "Escribí el motivo de la anulación.",
  trivia_mes_cerrado: "El mes de esa tanda ya cerró: no se puede anular.",
  trivia_tanda_no_publicada: "Sólo se anulan preguntas de tandas publicadas.",
};
// El cliente de Supabase se crea al llamar, nunca al renderizar (export estático).
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabaseBrowser().rpc(fn, args);
  if (error) throw new Error(MENSAJES[error.message.match(/trivia_[a-z_]+/)?.[0] ?? ""] ?? error.message);
  return data as T;
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
const sumarDias = (f: string, n: number) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const ETIQUETA: Record<Estado, string> = { borrador: "Borrador", revisada: "Revisada", programada: "Programada" };
const corta = (f: string) => { const [, m, d] = f.split("-"); return `${Number(d)}/${Number(m)}`; };

export default function TandasPanel() {
  const [mes, setMes] = useState<string | null>(null);         // «2026-11»
  const [hoy, setHoy] = useState<string | null>(null);
  const [tandas, setTandas] = useState<Tanda[]>([]);
  const [banco, setBanco] = useState<PreguntaBanco[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [armado, setArmado] = useState<string[]>(["", "", "", "", ""]);
  const [fechaProg, setFechaProg] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async (m: string | null) => {
    try {
      const base = m ?? (await rpc<{ hoy: string }>("trivia_admin_tandas", { p_desde: "2000-01-01", p_hasta: "2000-01-01" })).hoy.slice(0, 7);
      const desde = `${base}-01`, hasta = sumarDias(sumarDias(desde, 31).slice(0, 7) + "-01", -1);
      const r = await rpc<{ hoy: string; tandas: Tanda[] }>("trivia_admin_tandas", { p_desde: desde, p_hasta: hasta });
      setHoy(r.hoy); setTandas(r.tandas); setMes(base); setError(null);
      const { data, error: e } = await supabaseBrowser().from("trivia_preguntas").select("id, texto, opciones, correcta_id").eq("lista", true).order("actualizada_en", { ascending: false }).limit(500);
      if (e) throw new Error(e.message);
      setBanco(data as PreguntaBanco[]);
    } catch (e) { setError(e instanceof Error ? e.message : "No pudimos leer las tandas."); }
  }, []);
  useEffect(() => { void cargar(null); }, [cargar]);

  const tanda = tandas.find((t) => t.id === sel) ?? null;
  const elegir = (id: number) => { setSel(id); setAviso(null); };
  useEffect(() => {
    if (!tanda) return;
    const a = ["", "", "", "", ""]; for (const p of tanda.preguntas) a[p.orden - 1] = p.id;
    setArmado(a); setFechaProg("");
  }, [tanda?.id, tanda?.revisada_en, tanda?.preguntas.map((p) => p.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const accion = async (f: () => Promise<Tanda | void>, ok: string) => {
    setOcupado(true); setAviso(null);
    try { const t = await f(); setAviso(ok); await cargar(mes); if (t && "id" in t) setSel(t.id); }
    catch (e) { setAviso(e instanceof Error ? e.message : "No se pudo."); }
    finally { setOcupado(false); }
  };
  const guardarArmado = () => {
    if (!tanda) return;
    if (tanda.estado !== "borrador" && !confirm("Editar la tanda le quita la revisión y, si estaba programada, la desprograma. ¿Seguir?")) return;
    void accion(() => rpc<Tanda>("trivia_admin_armar", { p_desafio: tanda.id, p_preguntas: armado.filter(Boolean) }), "Armado guardado.");
  };

  // ---------- Calendario del mes ----------
  const programadas = useMemo(() => new Map(tandas.filter((t) => t.fecha).map((t) => [t.fecha!, t])), [tandas]);
  const celdas = useMemo(() => {
    if (!mes) return [];
    const primero = `${mes}-01`;
    const offset = (new Date(`${primero}T12:00:00Z`).getUTCDay() + 6) % 7;   // lunes primero
    const dias: (string | null)[] = Array.from({ length: offset }, () => null);
    for (let f = primero; f.startsWith(mes); f = sumarDias(f, 1)) dias.push(f);
    return dias;
  }, [mes]);
  const sinFecha = tandas.filter((t) => !t.fecha);

  if (error) return <p className="sq-adm-error" role="alert">{error}</p>;
  if (!mes || !hoy) return <p className="faint">Cargando…</p>;
  const listos = armado.filter(Boolean).length;
  const editable = tanda && !tanda.publicada;
  return (
    <div className="sq-adm-grid jt">
      <div className="sq-adm-col">
        <section className="sq-adm-panel">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <button className="btn ghost sq-adm-btn" aria-label="Mes anterior" onClick={() => cargar(sumarDias(`${mes}-01`, -1).slice(0, 7))}>‹</button>
            <h2 className="sq-adm-h" style={{ margin: 0, flex: 1, textAlign: "center" }}>{new Date(`${mes}-15T12:00:00Z`).toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
            <button className="btn ghost sq-adm-btn" aria-label="Mes siguiente" onClick={() => cargar(sumarDias(`${mes}-01`, 32).slice(0, 7))}>›</button>
          </div>
          <div className="jt-cal">
            {["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((d) => <div key={d} className="jt-dow">{d}</div>)}
            {celdas.map((f, i) => {
              if (!f) return <div key={`v${i}`} className="jt-dia jt-vacio" />;
              const t = programadas.get(f);
              const futuro = f > hoy;
              const cls = t ? (t.publicada ? "jt-publicada" : "jt-lista") : f >= hoy ? "jt-falta" : "jt-borrador";
              const lbl = t ? (t.publicada ? "Publicada" : "Programada") : f >= hoy ? "Sin tanda" : "—";
              return (<button key={f} className={`jt-dia ${cls} ${f === hoy ? "jt-hoy" : ""}`} aria-pressed={!!t && t.id === sel}
                aria-label={`${corta(f)}: ${lbl}`}
                onClick={() => { if (t) elegir(t.id); else if (futuro && tanda && tanda.estado === "revisada") setFechaProg(f); }}>
                <span className="jt-n">{Number(f.slice(8))}</span><span className="jt-e">{lbl}</span></button>);
            })}
          </div>
          <div className="jt-leyenda"><span><i style={{ background: "var(--good)" }} />Programada o publicada</span><span><i style={{ background: "var(--jt-bad)" }} />Sin tanda</span></div>
          <p className="faint" style={{ fontSize: 13 }}>Sin tanda, ese día la app dice «Hoy no hay desafío nuevo». Una tanda programada se publica sola al empezar su día.</p>
        </section>
        <section className="sq-adm-panel">
          <h2 className="sq-adm-h">Tandas sin fecha</h2>
          <div className="sq-adm-botones"><button className="btn sq-adm-btn" disabled={ocupado} onClick={() => accion(() => rpc<Tanda>("trivia_admin_crear_tanda"), "Tanda creada.")}>Nueva tanda</button></div>
          {sinFecha.length === 0 && <p className="faint">No hay tandas sin programar.</p>}
          <ul className="sq-adm-lista">{sinFecha.map((t) => (
            <li key={t.id}><button className="sq-adm-fila" aria-current={t.id === sel} onClick={() => elegir(t.id)}>
              <span className="sq-adm-fila-info"><span className="sq-adm-res-t">Tanda #{t.id}</span><span className="sq-adm-res-m faint">{ETIQUETA[t.estado]} · {t.preguntas.length}/5 preguntas</span></span>
            </button></li>))}</ul>
        </section>
      </div>
      <div className="sq-adm-col">
        {!tanda ? <section className="sq-adm-panel"><p className="faint">Elegí una tanda o un día programado.</p></section> : (
          <section className="sq-adm-panel sq-adm-editor">
            <h3 className="sq-adm-h3">Tanda #{tanda.id} · {tanda.publicada ? "Publicada" : ETIQUETA[tanda.estado]}{tanda.fecha ? ` · ${corta(tanda.fecha)}` : ""}</h3>
            {tanda.publicada && <p className="sq-adm-nota aviso">Publicada: sus preguntas, opciones y soluciones ya no se modifican.{tanda.se_puede_anular ? " Una pregunta mal cargada se puede anular (no suma acierto ni tiempo a nadie)." : ""}</p>}
            {tanda.publicada && (
              <ul className="jt-check-list">{tanda.preguntas.map((p) => (
                <li key={p.orden} style={{ alignItems: "center" }}>
                  <span className={p.anulada_en ? "jt-no" : "jt-si"}>{p.anulada_en ? "—" : p.orden}</span>
                  <span style={{ flex: 1 }}>{p.texto}{p.anulada_en ? <><br /><small className="faint">Anulada: {p.anulada_motivo}</small></> : null}</span>
                  {tanda.se_puede_anular && !p.anulada_en && (
                    <button className="btn ghost sq-adm-btn peligro" style={{ marginTop: 0 }} disabled={ocupado} onClick={() => {
                      const motivo = prompt(`Motivo de la anulación de la pregunta ${p.orden} (obligatorio):`);
                      if (motivo === null) return;
                      void accion(() => rpc<Tanda>("trivia_admin_anular", { p_desafio: tanda.id, p_orden: p.orden, p_motivo: motivo }), `Pregunta ${p.orden} anulada.`);
                    }}>Anular</button>)}
                </li>))}</ul>)}
            <div className="jt-slots">
              {armado.map((id, i) => {
                const enTanda = tanda.preguntas.find((p) => p.id === id);
                return (<div key={i} className="jt-slot"><span className="jt-n">{i + 1}</span>
                  <span className="jt-q">
                    <select aria-label={`Pregunta ${i + 1}`} value={id} disabled={!editable} style={{ width: "100%" }}
                      onChange={(e) => setArmado((a) => a.map((x, k) => (k === i ? e.target.value : x)))}>
                      <option value="">— Elegir pregunta lista —</option>
                      {banco.map((q) => <option key={q.id} value={q.id} disabled={armado.includes(q.id) && q.id !== id}>{q.texto.slice(0, 90)}</option>)}
                    </select>
                    {enTanda && enTanda.usada_en.length > 0 && <small>Ya usada el {enTanda.usada_en.map(corta).join(", ")}. Se puede volver a usar a partir de 180 días de cada publicación; al programar se valida.</small>}
                  </span></div>);
              })}
            </div>
            {editable && <div className="sq-adm-botones"><button className="btn ghost sq-adm-btn" disabled={ocupado} onClick={guardarArmado}>Guardar armado</button></div>}
            <h3 className="sq-adm-h3">Antes de programar</h3>
            <ul className="jt-check-list">
              <li><span className={tanda.preguntas.length === 5 ? "jt-si" : "jt-no"}>{tanda.preguntas.length === 5 ? "✓" : "✕"}</span>5 preguntas ({tanda.preguntas.length}/5 guardadas{listos !== tanda.preguntas.length ? `, ${listos} en pantalla sin guardar` : ""})</li>
              <li><span className={tanda.preguntas.every((p) => p.lista) ? "jt-si" : "jt-no"}>{tanda.preguntas.every((p) => p.lista) ? "✓" : "✕"}</span>Todas listas</li>
              <li><span className={tanda.estado !== "borrador" ? "jt-si" : "jt-no"}>{tanda.estado !== "borrador" ? "✓" : "✕"}</span>Revisada{tanda.revisada_en ? ` (${new Date(tanda.revisada_en).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })})` : ""}</li>
            </ul>
            {tanda.estado === "borrador" && tanda.preguntas.length === 5 && (<>
              <h3 className="sq-adm-h3">Revisión: así la ve el jugador</h3>
              <div style={{ display: "grid", gap: 12 }}>{tanda.preguntas.map((p) => {
                const q = banco.find((b) => b.id === p.id);
                return (<div key={p.id} className="jt-juego-pantalla" style={{ borderRadius: 16, padding: 14 }}>
                  <div style={{ fontFamily: "var(--display)", fontWeight: 700, fontSize: 16 }}>{p.orden}. {p.texto}</div>
                  <div style={{ display: "grid", gap: 6, marginTop: 8 }}>{(q?.opciones ?? []).map((o, k) => (
                    <div key={o.id} className="jt-previa-op"><span className="jt-letra">{"ABCD"[k]}</span>{o.texto}{o.id === q?.correcta_id ? " ✓" : ""}</div>))}</div>
                </div>);
              })}</div>
              <p className="faint" style={{ fontSize: 13 }}>El orden de las opciones lo mezcla la app para cada jugador (D-07 pendiente). La ✓ marca la correcta y sólo se ve acá.</p>
              <div className="sq-adm-botones"><button className="btn sq-adm-btn" disabled={ocupado} onClick={() => accion(() => rpc<Tanda>("trivia_admin_marcar_revisada", { p_desafio: tanda.id }), "Marcada como revisada.")}>Marcar revisada</button></div>
            </>)}
            {tanda.estado === "revisada" && (<>
              <h3 className="sq-adm-h3">Programar</h3>
              <label className="sq-adm-campo"><span>Día (a partir de mañana)</span>
                <input type="date" min={sumarDias(hoy, 1)} value={fechaProg} onChange={(e) => setFechaProg(e.target.value)} /></label>
              <div className="sq-adm-botones"><button className="btn sq-adm-btn" disabled={ocupado || !fechaProg} onClick={() => accion(() => rpc<Tanda>("trivia_admin_programar", { p_desafio: tanda.id, p_fecha: fechaProg }), `Programada para el ${corta(fechaProg)}.`)}>Programar</button></div>
            </>)}
            {tanda.estado === "programada" && !tanda.publicada && (
              <div className="sq-adm-botones"><button className="btn ghost sq-adm-btn" disabled={ocupado} onClick={() => accion(() => rpc<Tanda>("trivia_admin_desprogramar", { p_desafio: tanda.id }), "Desprogramada: sigue revisada.")}>Desprogramar</button></div>)}
            {tanda.estado !== "programada" && tanda.partidas === 0 && (
              <div className="sq-adm-botones"><button className="btn ghost sq-adm-btn peligro" disabled={ocupado} onClick={() => { if (confirm("¿Borrar esta tanda? Las preguntas quedan en el banco.")) void accion(async () => { await rpc("trivia_admin_borrar_tanda", { p_desafio: tanda.id }); setSel(null); }, "Tanda borrada."); }}>Borrar tanda</button></div>)}
            {aviso && <p className="faint" role="status">{aviso}</p>}
          </section>)}
      </div>
    </div>);
}
