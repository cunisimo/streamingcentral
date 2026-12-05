"use client";
// «Yump Play» · ARCHIVO (E-05): tandas cuyo período competitivo terminó. Se
// juegan en el dispositivo, con las mismas reglas de tiempo y de anulación, sin
// escribir en la base y sin sumar al ranking. CONECTADO: la lista y las tandas
// salen de la base (trivia_archivo_lista / trivia_archivo_tanda).
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { clienteTrivia } from "@/lib/trivia/cliente";
import { desafioPedido } from "@/lib/trivia/juego-nucleo";
import { juegoDeArchivo, type Juego } from "@/lib/trivia/juegos-motor";
import Recorrido, { Boleto, Marco, fechaCorta, mensajeDe } from "./Recorrido";
import NavYump from "@/components/juegos/NavYump";

const INICIO = { tipo: "entregar", orden: 1, reanuda: false } as const;

export default function ArchivoPantalla() {
  const api = useMemo(() => clienteTrivia({ rpc: (fn, args) => supabaseBrowser().rpc(fn, args) }), []);
  const [lista, setLista] = useState<{ desafio: number; fecha: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [juego, setJuego] = useState<Juego | null>(null);

  const jugar = useCallback(async (desafio: number) => {
    try { setJuego(juegoDeArchivo(await api.archivoTanda(desafio))); }
    catch (e) { setError(mensajeDe(e)); }
  }, [api]);

  // `?desafio=<id>`: viene de «Jugar como práctica» de un enlace compartido. Se
  // juega esa tanda (la base sólo la entrega si ya cerró); una sola vez por montaje.
  const pedido = useRef(false);
  useEffect(() => {
    api.archivoLista().then(setLista).catch((e) => setError(mensajeDe(e)));
    const d = desafioPedido(location.search);
    if (d && !pedido.current) { pedido.current = true; void jugar(d); }
  }, [api, jugar]);

  if (juego) return <><div className="jt"><NavYump /></div><Recorrido juego={juego} inicio={INICIO} extra={{ acciones: <button className="jt-btn jt-btn-yump" onClick={() => { history.replaceState(history.state, "", location.pathname); setJuego(null); }}>Volver al archivo</button> }} /></>;
  return (<><div className="jt"><NavYump /></div>
    <Marco>
      <Link className="jt-btn jt-btn-sec jt-btn-ch jt-volver-hoy" href="/jugar/trivia"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>Volver a Trivia Yump</Link>
      <Boleto kicker="Trivia Yump"><h1>Archivo</h1>
        <p className="jt-nota">Desafíos anteriores. Se juegan por gusto: no suman al ranking, a los grupos ni a la racha.</p></Boleto>
      {error && <div className="jt-aviso" role="alert">{error}</div>}
      {!lista && !error && <p className="jt-nota" role="status">Cargando…</p>}
      {lista?.length === 0 && <p className="jt-nota">Todavía no hay desafíos cerrados.</p>}
      <div style={{ display: "grid", gap: 10 }}>
        {lista?.map((t) => (
          <button key={t.desafio} className="jt-slot" style={{ cursor: "pointer", textAlign: "left", color: "var(--text)" }} onClick={() => jugar(t.desafio)}>
            <span className="jt-n">▶</span><span className="jt-q"><b>Desafío del {fechaCorta(t.fecha)}</b><small>Práctica · 5 preguntas</small></span>
          </button>))}
      </div>
    </Marco></>);
}
