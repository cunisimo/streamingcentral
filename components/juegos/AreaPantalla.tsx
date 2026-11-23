"use client";
// «Yump Play» · portada del área. Diseño APROBADO: hero SIN botón de desafío (en
// celular, el texto sobre el fondo con Don Tito; en escritorio, el header
// preparado entero con el título debajo) y la lista de juegos DISPONIBLES del
// catálogo (lib/juegos/catalogo.ts), sin tarjetas bloqueadas ni «próximamente».
// Con el interruptor apagado (E-07) el área no se muestra.
// Ranking, Don Tito de Oro y grupos llegan en las etapas 2 y 3.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { BAJADA_AREA, NOMBRE_AREA, juegosDisponibles } from "@/lib/juegos/catalogo";
import { clienteTrivia } from "@/lib/trivia/cliente";

export default function AreaPantalla() {
  const api = useMemo(() => clienteTrivia({ rpc: (fn, args) => supabaseBrowser().rpc(fn, args) }), []);
  const [activa, setActiva] = useState<boolean | null>(null);
  useEffect(() => { api.estadoArea().then((e) => setActiva(e.yump_play)).catch(() => setActiva(false)); }, [api]);

  if (activa === null) return <div className="jt"><div className="jt-wrap"><p className="jt-nota" role="status">Cargando…</p></div></div>;
  if (!activa) return <div className="jt"><div className="jt-wrap" style={{ paddingTop: 16 }}><h1 style={{ fontFamily: "var(--display)" }}>{NOMBRE_AREA}</h1><p className="jt-nota">No está disponible en este momento.</p></div></div>;
  return (
    <div className="jt"><div className="jt-wrap" style={{ maxWidth: 1100, paddingBottom: 24 }}>
      <section className="jt-hero-area" aria-labelledby="tit-area">
        <img className="jt-cab-fondo" src="/juegos/trivia/fondo-760.webp" alt="" />
        <div className="jt-hero-area-txt"><span className="jt-kicker">Yump · Entretenimiento</span><h1 id="tit-area">{NOMBRE_AREA}</h1><p>{BAJADA_AREA}</p></div>
        <img className="jt-hero-area-ilus" src="/juegos/trivia/tito-telefono.webp" alt="" />
      </section>
      <section className="jt-hero-area-desk" aria-label={NOMBRE_AREA}>
        <div className="jt-lienzo"><img src="/juegos/trivia/hero-area-1000.webp" srcSet="/juegos/trivia/hero-area-1000.webp 1000w, /juegos/trivia/hero-area-1600.webp 1600w" sizes="1056px" alt="Don Tito con un teléfono que muestra un joystick. Texto de la imagen: Juegos de cine y series para poner a prueba tu conocimiento." /></div>
        <div className="jt-hero-area-pie"><h1>{NOMBRE_AREA}</h1></div>
      </section>
      <section aria-labelledby="h-juegos" style={{ marginTop: 22 }}>
        <h2 id="h-juegos" style={{ fontFamily: "var(--display)", fontSize: 20 }}>Juegos</h2>
        <div className="jt-juegos">
          {juegosDisponibles().map((j) => (
            <Link key={j.id} className="jt-juego" href={j.ruta}>
              <span className="jt-juego-arte"><img src="/juegos/trivia/hero-trivia-760.webp" srcSet="/juegos/trivia/hero-trivia-760.webp 760w, /juegos/trivia/hero-trivia-1400.webp 1400w" sizes="(min-width: 800px) 540px, 360px" alt="" /></span>
              <span className="jt-juego-cuerpo"><h3>{j.nombre}</h3><p>{j.descripcion}</p></span>
            </Link>))}
        </div>
      </section>
    </div></div>);
}
