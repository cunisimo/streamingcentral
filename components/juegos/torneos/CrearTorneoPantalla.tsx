"use client";
// «Yump Play» · etapa 3: crear un torneo e invitar directamente, sin grupos. Las fechas
// exactas se muestran antes de confirmar; la base vuelve a validarlas (día argentino,
// mañana o dentro de 14 días, mes siguiente completo) y aplica los límites.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { LIMITES, NOMBRE_JUEGO, fechaCorta, iniciosPosibles, nombreMes, periodoTorneo, textoPeriodo, type Duracion } from "@/lib/torneos/torneo-nucleo";
import type { MisTorneos } from "@/lib/torneos/tipos";
import { mensajeTorneo } from "@/lib/torneos/mensajes";
import { useClienteTrivia } from "@/components/juegos/trivia/RankingPiezas";
import { Cabecera, Cargando, Envoltura, rutaTorneo } from "./TorneoPiezas";
import NavYump from "@/components/juegos/NavYump";

const DURACION_TXT: Record<Duracion, string> = { semana: "7 días", quincena: "15 días", mes: "Un mes completo" };

export default function CrearTorneoPantalla() {
  const api = useClienteTrivia();
  const router = useRouter();
  const { user, ready } = useAuth();
  const [m, setM] = useState<MisTorneos | null>(null);
  const [nombre, setNombre] = useState("");
  const [duracion, setDuracion] = useState<Duracion>("semana");
  const [inicio, setInicio] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idNombre = useId();
  const idInicio = useId();
  useEffect(() => { if (ready && !user) router.replace("/jugar/torneos"); }, [ready, user, router]);
  useEffect(() => {
    if (!ready || !user) return;
    api.torneosMios().then((x) => { setM(x); setInicio(iniciosPosibles(x.hoy)[0]); }).catch((e) => setError(mensajeTorneo(e)));
  }, [api, ready, user]);

  if (!m || !inicio) return (<div className="jt"><NavYump /><Cabecera migas={["/jugar/torneos", "Mis torneos"]} kicker={NOMBRE_JUEGO.trivia} titulo="Crear torneo" ilus="claqueta" />
    <Envoltura>{error ? <div className="jt-aviso jt-sec" role="alert">{error}</div> : <Cargando />}</Envoltura></div>);

  const opciones = iniciosPosibles(m.hoy);
  const p = periodoTorneo(duracion, m.hoy, inicio);
  const mes = periodoTorneo("mes", m.hoy);
  const limpio = nombre.trim();
  const limite = m.organizados_abiertos >= m.limites.organizados ? `Ya organizás ${m.limites.organizados} torneos sin terminar.`
    : m.participaciones_abiertas >= m.limites.participaciones ? `Ya participás en ${m.limites.participaciones} torneos sin terminar.` : null;
  const crear = async () => {
    setEnviando(true); setError(null);
    try {
      const r = await api.torneoCrear(limpio, duracion, duracion === "mes" ? null : inicio);
      router.push(rutaTorneo(r.id));
    } catch (e) { setError(mensajeTorneo(e)); setEnviando(false); }
  };
  return (<div className="jt"><NavYump />
    <Cabecera migas={["/jugar/torneos", "Mis torneos"]} kicker={NOMBRE_JUEGO.trivia} titulo="Crear torneo" ilus="claqueta" />
    <Envoltura>
      <form className="jt-card jt-sec" onSubmit={(e) => { e.preventDefault(); if (limpio && !limite && !enviando) void crear(); }}>
        <div className="jt-to-campo" style={{ marginTop: 0 }}><label htmlFor={idNombre}>Nombre</label>
          <input id={idNombre} maxLength={LIMITES.nombre} value={nombre} placeholder="Ej.: Semana de cine" onChange={(e) => setNombre(e.target.value)} required /></div>
        <fieldset className="jt-to-campo"><legend>Duración</legend>
          <div className="jt-to-opciones">
            {(["semana", "quincena", "mes"] as Duracion[]).map((d) => (
              <label key={d} className="jt-to-opcion"><input type="radio" name="duracion" checked={duracion === d} onChange={() => setDuracion(d)} />
                <span><b>{DURACION_TXT[d]}</b><small>{d === "mes" ? nombreMes(mes) : d === "semana" ? "Una semana" : "Medio mes"}</small></span></label>))}
          </div></fieldset>
        {duracion !== "mes" && (
          <div className="jt-to-campo"><label htmlFor={idInicio}>Empieza</label>
            <select id={idInicio} value={inicio} onChange={(e) => setInicio(e.target.value)}>
              {opciones.map((o, i) => <option key={o} value={o}>{fechaCorta(o)}{i === 0 ? " (mañana)" : ""}</option>)}
            </select></div>)}
        <p className="jt-to-resumen-linea" aria-live="polite">{textoPeriodo(p)}</p>
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump" type="submit" disabled={!limpio || !!limite || enviando}>{enviando ? "Creando…" : "Crear torneo"}</button><Link className="jt-btn jt-btn-sec" href="/jugar/torneos">Cancelar</Link></div>
        {limite && <p className="jt-nota">{limite} Cuando termine alguno, vas a poder crear otro.</p>}
        {error && <p className="jt-aviso" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      </form>
    </Envoltura>
  </div>);
}
