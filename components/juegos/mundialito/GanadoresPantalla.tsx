"use client";
// «Mundialito Yump» · «Ganadores» (`/jugar/mundialito/ganadores`): la versión compacta de la placa
// de cada ganadora (título → mundial → resultado de la final), sin repetir el anuncio del triunfo.
import Link from "next/link";
import { useEffect, useState } from "react";
import NavYump from "@/components/juegos/NavYump";
import { RUTA_PORTADA, mensajeError, rutaCruce, rutaMundial, type ResumenMu } from "@/lib/mundialito/nucleo";
import { COPA, Festejo, Poster, useMundialito } from "./Piezas";

function Cab({ titulo, bajada, img }: { titulo: string; bajada: string; img: string }) {
  return (<header className="jt-cab"><img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" srcSet="/juegos/trivia/fondo-760.webp 760w, /juegos/trivia/fondo-1400.webp 1400w" sizes="100vw" alt="" />
    <div className="jt-cab-in"><div className="jt-cab-txt mu-cab-txt"><h1 tabIndex={-1}>{titulo}</h1><p>{bajada}</p></div><img className="jt-cab-ilus" src={img} alt="" /></div></header>);
}
export { Cab };

export default function GanadoresPantalla() {
  const api = useMundialito();
  const [lista, setLista] = useState<ResumenMu[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.portada().then((p) => setLista(p.terminados), (e) => setError(mensajeError(e))); }, [api]);
  return (<div className="jt mu"><NavYump volver={RUTA_PORTADA} />
    <Cab titulo="Ganadores" bajada="Las películas y series que ganaron cada mundial." img={COPA} />
    <div className="jt-wrap mu-ancho">
      {error && <div className="jt-aviso jt-sec" role="alert">{error}</div>}
      {!error && !lista && <p className="jt-nota" role="status">Cargando…</p>}
      {lista && !lista.length && <p className="jt-nota jt-sec">Todavía no terminó ningún mundial. La primera ganadora va a aparecer acá.</p>}
      {lista && lista.length > 0 && <div className="mu-ganadores">{lista.map((m) => {
        const t = m.campeon!, f = m.final!;
        return (<article key={m.id} className="mu-gan">
          <Festejo chico />
          <Link href={rutaMundial(m.id)} className="mu-gan-img" tabIndex={-1} aria-hidden="true"><img className="mu-gan-copa" src={COPA} alt="" /><Poster path={t.poster} ancho={342} /></Link>
          <div className="mu-gan-txt"><h2>{t.titulo}</h2><p className="mu-gan-mundial">{m.nombre}</p>
            <p className="mu-gan-res">{f.resolucion === "sorteo"
              ? <><b>⚽ ¡Por penales!</b> La final contra {f.rival.titulo} {f.motivo_sorteo === "sin_votos" ? "no recibió votos" : "terminó empatada"} y se resolvió por sorteo.</>
              : <>Final: <b>{f.pct_ganador}%</b> a {100 - (f.pct_ganador ?? 0)}% ante {f.rival.titulo}</>}</p></div>
          <div className="mu-gan-acc"><Link href={rutaMundial(m.id, { ver: "recorrido" })} aria-label={`Recorrido de ${t.titulo}`}>Recorrido</Link><Link href={rutaCruce(m.id, f.cruce, "ganadores")} aria-label={`La final de ${m.nombre}`}>La final</Link></div>
        </article>);
      })}</div>}
    </div>
  </div>);
}
