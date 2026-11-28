"use client";
// «Yump Play» · PROTOTIPO de «Mi vitrina» (dueño, 27/11/2026): la colección PERSONAL de
// premios de TODOS los juegos, con un único acceso desde «Mi cuenta».
//   Mi cuenta → Mi vitrina (una tarjeta por juego con premios) → el juego (grupos por tipo
//   de premio, ×N, que se despliegan y listan cada victoria).
// Agrupar es sólo presentación: cada victoria sigue siendo un registro propio
// (lib/vitrina/vitrina-nucleo.ts). La vitrina PÚBLICA de campeones de Trivia Yump no
// cambia: «Mi vitrina» es otra cosa y, por ahora, sólo la ve su dueño.
//
// 🔴 NO ES PRODUCTO. Datos ficticios (./vitrina-datos.ts), sin base ni backend. La persona
// de ejemplo y el juego ficticio se eligen SÓLO en la barra de revisión.
import Link from "next/link";
import { useId, useState } from "react";
import {
  coleccionDeJuego, tarjetasVitrina, textoPremios, textoVictoria,
  type GrupoPremio, type JuegoVitrina, type TipoPremio, type Victoria,
} from "@/lib/vitrina/vitrina-nucleo";
import { avatarSrc } from "@/components/juegos/trivia/RankingPiezas";
import { Cabecera, Envoltura } from "./PrototipoTorneos";

export interface FuenteVitrina { nombre: string; avatar: string; victorias: Victoria[]; juegos: JuegoVitrina[]; tipos: TipoPremio[] }

const Chevron = () => (<svg className="jt-vi-chev" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>);

// ---------------------------------------------------------------- Mi cuenta (simulada)
/** Mi cuenta con el MISMO contenido y orden que el perfil real (components/UserHub.tsx):
 *  saludo, rieles y la cuadrícula de accesos. Corrección del dueño (27/11): «Mi vitrina» NO va
 *  primero ni destacada; ocupa el lugar de «Mis emblemas» (un placeholder sin función) en la
 *  cuadrícula: Yumpeá | Mi vitrina, y abajo Mis amigos (Próximamente). Un solo acceso. */
export function MiCuenta({ f }: { f: FuenteVitrina }) {
  const riel = (titulo: string) => (<div className="shelf" key={titulo}>
    <div className="shelf-head"><h2>{titulo}</h2></div>
    <div className="jt-vi-riel" aria-hidden="true">{Array.from({ length: 6 }, (_, n) => <span key={n} />)}</div>
  </div>);
  return (<Envoltura>
    <div className="hub-head">
      <img src={avatarSrc(f.avatar)} alt="" width={64} height={64} className="hub-av" />
      <div><h1 className="hub-hi">Hola, {f.nombre}</h1></div>
    </div>
    {riel("Mi lista")}
    {riel("Me gustaron")}
    {riel("Vistos recientemente")}
    <div className="hub-tiles">
      <Link href="/sala/nueva" className="hub-tile"><span className="lock" aria-hidden>🍿</span><span>Yumpeá</span></Link>
      <a href="#vitrina" className="hub-tile"><span className="lock" aria-hidden>🏆</span><span>Mi vitrina</span></a>
      <div className="hub-tile off"><span className="lock">🔒</span><span>Mis amigos</span><small>Próximamente</small></div>
    </div>
  </Envoltura>);
}

// ---------------------------------------------------------------- Mi vitrina
export function MiVitrina({ f }: { f: FuenteVitrina }) {
  const tarjetas = tarjetasVitrina(f.victorias, f.juegos);
  return (<>
    <Cabecera migas={["#cuenta", "Mi cuenta"]} kicker="Yump Play" titulo="Mi vitrina" bajada="Tus premios de todos los juegos." ilus="ninguna" />
    <Envoltura>
      {tarjetas.length === 0 ? (
        <section className="jt-card jt-to-vacio jt-sec">
          <img src="/juegos/trivia/tito-telefono.webp" alt="" />
          <h2>Tu primer premio te espera</h2>
          <div className="jt-fila-btn" style={{ justifyContent: "center" }}><Link className="jt-btn jt-btn-yump" href="/jugar">Explorar Yump Play</Link></div>
        </section>
      ) : (
        <ul className="jt-vi-juegos jt-sec" aria-label="Juegos con premios">
          {tarjetas.map(({ juego, total }) => (<li key={juego.id}>
            <a className="jt-vi-juego" href={`#vitrina-juego/${juego.id}`}>
              <span className="jt-vi-juego-arte">{juego.imagen ? <img src={juego.imagen} alt="" /> : <span aria-hidden="true">{juego.icono ?? "🎮"}</span>}</span>
              <span className="jt-vi-juego-t"><b>{juego.nombre}</b><small>{textoPremios(total)}</small></span>
              <Chevron />
            </a></li>))}
        </ul>)}
      <p className="jt-nota">Sólo vos ves tu vitrina.</p>
    </Envoltura></>);
}

// ---------------------------------------------------------------- Los premios de un juego
export function VitrinaJuego({ f, id }: { f: FuenteVitrina; id: string }) {
  const juego = f.juegos.find((j) => j.id === id);
  const grupos = juego ? coleccionDeJuego(f.victorias, juego.id, f.tipos) : [];
  const total = grupos.reduce((n, g) => n + g.cantidad, 0);
  return (<>
    <Cabecera migas={["#vitrina", "Mi vitrina"]} kicker="Mi vitrina" titulo={juego?.nombre ?? "Mi vitrina"} bajada={juego && total ? textoPremios(total) : undefined} ilus="ninguna" />
    <Envoltura>
      {grupos.length === 0
        ? <p className="jt-to-sub jt-sec">No hay premios de este juego en tu vitrina.</p>
        : <div className="jt-vi-grupos jt-sec">{grupos.map((g) => <Grupo key={g.tipo.id} g={g} />)}</div>}
      <div className="jt-to-pie"><a className="jt-btn jt-btn-sec jt-btn-ch" href="#vitrina">‹ Volver a Mi vitrina</a></div>
    </Envoltura></>);
}

/** El ícono distingue la familia: el trofeo dorado es SÓLO del Don Tito de Oro; la medalla
 *  plateada con la claqueta, de los torneos. */
function IconoPremio({ tipo }: { tipo: TipoPremio }) {
  if (tipo.distincion === "oro") return <span className="jt-vi-ic jt-vi-ic-oro"><img src="/juegos/trivia/trofeo-sm.webp" alt="" /></span>;
  if (tipo.distincion === "medalla") return <span className="jt-to-medalla jt-to-medalla-ch" aria-hidden="true"><span>🎬</span></span>;
  return <span className="jt-vi-ic jt-vi-ic-gen" aria-hidden="true">★</span>;
}

/** Un tipo de premio: cerrado muestra «×N»; abierto, cada victoria por separado. */
function Grupo({ g }: { g: GrupoPremio }) {
  const [abierto, setAbierto] = useState(false);
  const panel = useId();
  return (<section className={`jt-vi-grupo${abierto ? " abierto" : ""}`}>
    <button type="button" className="jt-vi-grupo-cab" aria-expanded={abierto} aria-controls={panel} onClick={() => setAbierto((a) => !a)}>
      <IconoPremio tipo={g.tipo} />
      <span className="jt-vi-grupo-t">{g.tipo.nombre}</span>
      <span className="jt-vi-cant" aria-label={`${g.cantidad} ${g.cantidad === 1 ? "vez" : "veces"}`}>×{g.cantidad}</span>
      <svg className="resenas-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    {abierto && (<ul id={panel} className="jt-vi-victorias">
      {g.victorias.map((v) => { const t = textoVictoria(v, g.tipo); return <li key={v.id}><b>{t.principal}</b>{t.secundario && <small>{t.secundario}</small>}</li>; })}
    </ul>)}
  </section>);
}

// ---------------------------------------------------------------- Don Tito de Oro: el texto que reemplaza a la insignia
/** Cómo queda «Qué recibe quien gana» con Mi vitrina (reemplaza «Insignia permanente · En su
 *  perfil, con el mes y el año»). El resto de la pantalla real del premio no cambia. */
export function PremioTexto({ f }: { f: FuenteVitrina }) {
  const mios = f.victorias.filter((v) => v.juego === "trivia" && v.tipo === "don-tito-oro").length;
  return (<>
    <Cabecera migas={["/jugar/trivia", "Trivia Yump"]} kicker="El premio de Trivia Yump" titulo="Don Tito de Oro" ilus="ninguna" />
    <Envoltura>
      <div className="jt-card jt-sec"><h2 style={{ fontFamily: "var(--display)", fontSize: 19, margin: "0 0 12px" }}>Qué recibe quien gana</h2>
        <ul className="jt-recibe">
          <li><span className="jt-ic" aria-hidden="true">🏆</span><span><b>Trofeo digital</b>Con la ilustración del Don Tito de Oro.</span></li>
          <li><span className="jt-ic" aria-hidden="true">🗂️</span><span><b>En su vitrina personal</b>Cada Don Tito de Oro se guarda en Mi vitrina, con el mes y el año.</span></li>
          <li><span className="jt-ic" aria-hidden="true">⭐</span><span><b>Lugar en la vitrina de campeones</b>Junto a los campeones anteriores.</span></li>
          <li><span className="jt-ic" aria-hidden="true">📣</span><span><b>Para compartir</b>Un mensaje con el resultado y el enlace a la vitrina de campeones.</span></li>
        </ul></div>
      <div className="jt-card jt-sec">
        {mios > 0
          ? (<><h3 style={{ margin: "0 0 6px", fontSize: 15 }}>En tu vitrina</h3><p className="jt-to-sub" style={{ margin: "0 0 12px" }}>{mios === 1 ? "Tenés 1 Don Tito de Oro." : `Tenés ${mios} Don Tito de Oro.`}</p>
            <a className="jt-btn jt-btn-sec jt-btn-ch" href="#vitrina-juego/trivia">Ver en Mi vitrina</a></>)
          : <p className="jt-nota" style={{ margin: 0 }}>Cada Don Tito de Oro queda en la vitrina personal de quien lo gana, con el mes y el año.</p>}
      </div>
    </Envoltura></>);
}
