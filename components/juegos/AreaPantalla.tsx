"use client";
// «Yump Play» · portada del área. Diseño APROBADO: hero SIN botón de desafío y la
// lista de juegos DISPONIBLES del catálogo. El hero es el header preparado por el
// dueño (23/11/2026), ENTERO en celular y escritorio: ya trae el nombre, la bajada
// y los tres beneficios, así que no se le superpone texto; el h1 queda sólo para
// lectores de pantalla. Lista de juegos DISPONIBLES del
// catálogo (lib/juegos/catalogo.ts), sin tarjetas bloqueadas ni «próximamente».
// Con el interruptor apagado (E-07) el área no se muestra.
// Cada juego contiene su propia competencia (decisión del dueño, 25/11/2026): la
// portada general NO muestra ni consulta el ranking, la racha, los campeones ni el
// premio de la trivia; todo eso vive en la portada de Trivia Yump. «Mis torneos»
// (etapa 3) también vive dentro de Trivia Yump: esta portada sigue siendo catálogo.
// 05/12/2026: el hero es una BANDA a todo el ancho, separada de las tarjetas (sin hover ni
// borde de tarjeta) y la navegación compacta da la salida al Inicio de Yump.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { NOMBRE_AREA, juegosDisponibles } from "@/lib/juegos/catalogo";
import { clienteTrivia } from "@/lib/trivia/cliente";
import NavYump from "./NavYump";

export default function AreaPantalla() {
  const api = useMemo(() => clienteTrivia({ rpc: (fn, args) => supabaseBrowser().rpc(fn, args) }), []);
  const [activa, setActiva] = useState<boolean | null>(null);
  const [mundialito, setMundialito] = useState(false);
  useEffect(() => { api.estadoArea().then((e) => { setActiva(e.yump_play); setMundialito(e.mundialito === true); }).catch(() => setActiva(false)); }, [api]);

  if (activa === null) return <div className="jt"><NavYump volver="/" /><div className="jt-wrap"><p className="jt-nota" role="status">Cargando…</p></div></div>;
  if (!activa) return <div className="jt"><NavYump volver="/" /><div className="jt-wrap" style={{ paddingTop: 16 }}><h1 style={{ fontFamily: "var(--display)" }}>{NOMBRE_AREA}</h1><p className="jt-nota">No está disponible en este momento.</p></div></div>;
  return (
    <div className="jt"><NavYump volver="/" />
      <section className="jt-hero-area-img" aria-labelledby="tit-area">
        <h1 id="tit-area" className="jt-oculto">{NOMBRE_AREA}</h1>
        <img src="/juegos/trivia/hero-area-v2-900.webp" srcSet="/juegos/trivia/hero-area-v2-900.webp 900w, /juegos/trivia/hero-area-v2-1600.webp 1600w" sizes="(min-width: 1100px) 1100px, 100vw" width={1600} height={800} alt={`Don Tito, un control remoto con anteojos, señala y sostiene un teléfono con un joystick. Texto de la imagen: ${NOMBRE_AREA}. Juegos de cine y series para entretenimiento, competir y compartir. Sumá puntos y subí en el ranking. Competí y divertite. Desafíos temáticos.`} />
      </section>
      <div className="jt-wrap" style={{ maxWidth: 1100, paddingBottom: 24 }}>
      <section aria-labelledby="h-juegos" style={{ marginTop: 26 }}>
        <h2 id="h-juegos" className="jt-titulo-juegos">Juegos</h2>
        <div className="jt-juegos">
          {juegosDisponibles(undefined, { mundialito }).map((j) => (
            <Link key={j.id} className="jt-juego" href={j.ruta}>
              <span className="jt-juego-arte"><img src={j.imagen} srcSet={`${j.imagen} 800w, ${j.imagen.replace("-800.", "-1500.")} 1500w`} sizes="(min-width: 900px) 530px, calc(100vw - 32px)" width={1500} height={500} alt="" /></span>
              <span className="jt-juego-cuerpo"><h3>{j.nombre}</h3><p>{j.descripcion}</p></span>
            </Link>))}
        </div>
      </section>
    </div></div>);
}
