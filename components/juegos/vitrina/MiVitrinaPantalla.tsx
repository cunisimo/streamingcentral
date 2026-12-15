"use client";
// «Yump Play» · «Mi vitrina» (aprobada por el dueño, 27/11/2026): la colección PERSONAL de
// premios de TODOS los juegos, visible por ahora sólo para su dueño.
//   /cuenta/vitrina            → una tarjeta por juego con premios
//   /cuenta/vitrina/?juego=…   → los premios del juego, agrupados por tipo (×N), que se
//                                despliegan y listan cada victoria.
// Agrupar es sólo presentación: cada victoria es un registro propio de la base
// (`yump_mi_vitrina`, migración 028) y se muestra una vez. La vitrina PÚBLICA de campeones
// de Trivia Yump es otra cosa y no cambia. Se lee al abrir; nada en segundo plano.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
import TopBar from "@/components/TopBar";
import BottomNav from "@/components/BottomNav";
import { useAuth } from "@/components/AuthContext";
import NavYump from "@/components/juegos/NavYump";
import { JUEGOS, NOMBRE_AREA } from "@/lib/juegos/catalogo";
import {
  TIPOS_PREMIO, coleccionDeJuego, tarjetasVitrina, textoPremios, textoVictoria,
  type GrupoPremio, type JuegoVitrina, type TipoPremio, type Victoria,
} from "@/lib/vitrina/vitrina-nucleo";
import { mensajeTorneo } from "@/lib/torneos/mensajes";
import { useClienteTrivia } from "@/components/juegos/trivia/RankingPiezas";
import { Cabecera, Cargando, Envoltura } from "@/components/juegos/torneos/TorneoPiezas";

/** Los juegos del catálogo, en su orden: sumar uno con premios no rediseña la vitrina. */
// Sólo los juegos con premio para las personas (Mundialito no tiene: ganan los títulos).
const JUEGOS_VITRINA: JuegoVitrina[] = JUEGOS.filter((j) => j.premio !== null).map((j) => ({ id: j.id, nombre: j.nombre, imagen: j.imagen }));
const rutaJuego = (id: string) => `/cuenta/vitrina/?juego=${encodeURIComponent(id)}`;
const Chevron = () => (<svg className="jt-vi-chev" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>);

export default function MiVitrinaPantalla() {
  return (<><TopBar /><main>
    <Suspense fallback={<div className="jt"><Envoltura><Cargando /></Envoltura></div>}><DesdeQuery /></Suspense>
  </main><BottomNav /></>);
}

function DesdeQuery() {
  const juego = useSearchParams().get("juego");
  return <Vitrina juego={juego} />;
}

function Vitrina({ juego }: { juego: string | null }) {
  const api = useClienteTrivia();
  const router = useRouter();
  const { user, ready } = useAuth();
  const [victorias, setVictorias] = useState<Victoria[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (ready && !user) router.replace("/cuenta"); }, [ready, user, router]);
  useEffect(() => {
    if (!ready || !user) return;
    api.miVitrina().then(setVictorias).catch((e) => setError(mensajeTorneo(e)));
  }, [api, ready, user]);

  if (error) return <div className="jt"><NavYump volver="/cuenta" /><Envoltura><div className="jt-aviso jt-sec" role="alert">{error}</div></Envoltura></div>;
  if (!victorias) return <div className="jt"><NavYump volver="/cuenta" /><Envoltura><Cargando /></Envoltura></div>;
  if (juego) return <PremiosDeJuego victorias={victorias} id={juego} />;

  const tarjetas = tarjetasVitrina(victorias, JUEGOS_VITRINA);
  return (<div className="jt"><NavYump volver="/cuenta" />
    <Cabecera kicker={NOMBRE_AREA} titulo="Mi vitrina" bajada="Tus premios de todos los juegos." ilus="ninguna" />
    <Envoltura>
      {tarjetas.length === 0 ? (
        <section className="jt-card jt-to-vacio jt-sec">
          <img src="/juegos/trivia/tito-telefono.webp" alt="" />
          <h2>Tu primer premio te espera</h2>
          <div className="jt-fila-btn" style={{ justifyContent: "center" }}><Link className="jt-btn jt-btn-yump" href="/jugar">Explorar Yump Play</Link></div>
        </section>
      ) : (
        <ul className="jt-vi-juegos jt-sec" aria-label="Juegos con premios">
          {tarjetas.map(({ juego: j, total }) => (<li key={j.id}>
            <Link className="jt-vi-juego" href={rutaJuego(j.id)}>
              <span className="jt-vi-juego-arte">{j.imagen ? <img src={j.imagen} alt="" /> : <span aria-hidden="true">{j.icono ?? "🎮"}</span>}</span>
              <span className="jt-vi-juego-t"><b>{j.nombre}</b><small>{textoPremios(total)}</small></span>
              <Chevron />
            </Link></li>))}
        </ul>)}
      <p className="jt-nota">Sólo vos ves tu vitrina.</p>
    </Envoltura>
  </div>);
}

function PremiosDeJuego({ victorias, id }: { victorias: Victoria[]; id: string }) {
  const juego = JUEGOS_VITRINA.find((j) => j.id === id);
  const grupos = juego ? coleccionDeJuego(victorias, juego.id, TIPOS_PREMIO) : [];
  const total = grupos.reduce((n, g) => n + g.cantidad, 0);
  return (<div className="jt"><NavYump volver="/cuenta/vitrina" />
    <Cabecera kicker="Mi vitrina" titulo={juego?.nombre ?? "Mi vitrina"} bajada={total ? textoPremios(total) : undefined} ilus="ninguna" />
    <Envoltura>
      {grupos.length === 0
        ? <p className="jt-to-sub jt-sec">No hay premios de este juego en tu vitrina.</p>
        : <div className="jt-vi-grupos jt-sec">{grupos.map((g) => <Grupo key={g.tipo.id} g={g} />)}</div>}
    </Envoltura>
  </div>);
}

/** El ícono distingue la familia: el trofeo dorado es SÓLO del Don Tito de Oro; la medalla
 *  plateada con la claqueta, de los torneos (aunque duren un mes completo). */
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
