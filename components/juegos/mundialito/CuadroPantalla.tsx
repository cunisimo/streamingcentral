"use client";
// «Mundialito Yump» · el cuadro (`/jugar/mundialito/cuadro/?id=`). En el celular se desliza de a
// una ronda: la que mirás queda compacta y las siguientes se abren a su lado, sin achicar el
// texto (la final se ve junto a sus semifinales). En escritorio entran las cuatro columnas.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import NavYump from "@/components/juegos/NavYump";
import { RONDAS, RUTA_PORTADA, crucesDeRonda, esId, mensajeError, nombreRonda, rutaMundial, textoEstadoRonda, type MundialMu } from "@/lib/mundialito/nucleo";
import { Aviso, COPA, Cargando, Ico, Partido, Poster, Tabs, useMundialito } from "./Piezas";

const ALTO = 136; // alto de un cruce compacto con su aire

export default function CuadroPantalla() {
  return <Suspense fallback={<div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Cargando /></div>}><DesdeQuery /></Suspense>;
}
function DesdeQuery() {
  const id = useSearchParams().get("id");
  if (!esId(id)) return <div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Aviso texto="Este mundial no existe." /></div>;
  return <Cuadro id={id.toLowerCase()} />;
}

function Cuadro({ id }: { id: string }) {
  const api = useMundialito();
  const [m, setM] = useState<MundialMu | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [act, setAct] = useState(1);
  const caja = useRef<HTMLDivElement>(null);
  const dentro = useRef<HTMLDivElement>(null);
  useEffect(() => { api.mundial(id).then(setM, (e) => setError(mensajeError(e))); }, [api, id]);
  const fin = m?.fase === "terminado";
  const inicial = m ? (fin ? 4 : m.ronda ?? 1) : 1;

  useEffect(() => {
    const cj = caja.current, inn = dentro.current;
    if (!m || !cj || !inn) return;
    const cols = [...cj.querySelectorAll<HTMLElement>(".mu-col")];
    let actual = 0, tmr: ReturnType<typeof setTimeout> | undefined;
    const x0 = (i: number) => cols[i].offsetLeft - cols[0].offsetLeft;
    const entero = () => cj.scrollWidth <= cj.clientWidth + 2;
    const enfocar = (r: number) => {
      actual = r;
      const b = entero() ? 0 : Math.min(r, 2);
      cols.forEach((c, i) => { c.style.setProperty("--h", `${ALTO * 2 ** Math.max(0, i - b)}px`); c.classList.toggle("mu-antes", i < b); });
      inn.style.height = `${ALTO * (8 >> b)}px`;
      setAct(r + 1);
    };
    const ir = (r: number, suave: boolean) => {
      enfocar(r);
      cj.scrollTo({ left: x0(r), behavior: suave && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant" as ScrollBehavior });
    };
    ir(inicial - 1, false);
    const alDeslizar = () => {
      clearTimeout(tmr);
      tmr = setTimeout(() => {
        if (entero()) return;
        const x = cj.scrollLeft, alFinal = x >= cj.scrollWidth - cj.clientWidth - 4;
        const r = alFinal ? 3 : cols.reduce((mm, _, i) => (Math.abs(x0(i) - x) < Math.abs(x0(mm) - x) ? i : mm), 0);
        if (r !== actual && !(alFinal && actual >= 2)) enfocar(r);
      }, 110);
    };
    const alRedimensionar = () => enfocar(actual);
    const botones = [...document.querySelectorAll<HTMLButtonElement>(".mu-cuadro-tabs [data-ir]")];
    const clicks = botones.map((bt, i) => { const f = () => ir(i, true); bt.addEventListener("click", f); return f; });
    cj.addEventListener("scroll", alDeslizar, { passive: true });
    addEventListener("resize", alRedimensionar);
    return () => {
      cj.removeEventListener("scroll", alDeslizar); removeEventListener("resize", alRedimensionar); clearTimeout(tmr);
      botones.forEach((bt, i) => bt.removeEventListener("click", clicks[i]));
    };
  }, [m, inicial]);

  if (error) return <div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Aviso texto={error} /></div>;
  if (!m) return <div className="jt mu"><NavYump volver={RUTA_PORTADA} /><Cargando /></div>;
  const t = fin ? m.campeon : null;
  return (<div className="jt mu"><NavYump volver={rutaMundial(m.id)} />
    <div className="mu-cuadro-cab jt-wrap mu-ancho"><h1 tabIndex={-1}>{m.nombre}</h1>
      {t ? (<Link className="mu-cuadro-camp" href={rutaMundial(m.id)}><Poster path={t.poster} ancho={92} /><span><small>Ganadora</small><b>{t.titulo}</b></span><img src={COPA} alt="" /></Link>)
        : <p className="mu-dat"><b>{m.ronda ? nombreRonda(m.ronda) : ""}</b><span><Ico n="reloj" />{textoEstadoRonda(m, m.ahora)}</span></p>}
    </div>
    <div className="mu-cuadro-tabs"><Tabs activa={act} actual={fin ? null : m.ronda} onElegir={() => { /* lo maneja el efecto */ }} clase="jt-wrap mu-ancho" /></div>
    <div className="mu-cuadro" ref={caja}><div className="mu-cuadro-in" ref={dentro}>
      {RONDAS.map((r, i) => (<section key={r} className="mu-col" aria-label={r}>
        {crucesDeRonda(m, i + 1).map((c) => <div key={c.id} className="mu-slot"><div className="mu-slot-in"><Partido m={m} c={c} chico /></div></div>)}
      </section>))}
    </div></div>
  </div>);
}
