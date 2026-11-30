"use client";
// «Yump Play» · etapa 3: abrir una invitación (`/jugar/torneos/invitacion/?c=<token>`). El
// enlace público `/torneo/<token>` lleva acá (web) o lo traduce el App Link (Android).
// Sin sesión se ve lo justo para decidir y «Iniciar sesión para participar», que guarda la
// vuelta a esta invitación. Con sesión, cada persona CONFIRMA su participación en este
// torneo: no hay grupos ni inscripción en torneos futuros.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import { LIMITES, NOMBRE_JUEGO, TOKEN_INVITACION, fechaCorta, rutaInvitacion, textoPeriodo } from "@/lib/torneos/torneo-nucleo";
import type { EstadoInvitacion, InvitacionTorneo } from "@/lib/torneos/tipos";
import { mensajeTorneo } from "@/lib/torneos/mensajes";
import { guardarVolver } from "@/lib/torneos/volver";
import { useClienteTrivia } from "@/components/juegos/trivia/RankingPiezas";
import { Cabecera, Cargando, Envoltura, nombreDe, rutaTorneo } from "./TorneoPiezas";

const ERRORES: Partial<Record<EstadoInvitacion, [string, string]>> = {
  invalido: ["Este enlace ya no funciona", "Pedile el enlace nuevo a quien organiza el torneo."],
  cancelado: ["Este torneo fue cancelado", "Quien lo organizaba lo canceló antes de empezar."],
  cerradas: ["Las inscripciones están cerradas", "Quien organiza no está sumando gente por ahora."],
  empezado: ["El torneo ya empezó", "Las inscripciones cerraron cuando empezó."],
  lleno: ["El torneo está completo", `Ya tiene ${LIMITES.participantes} participantes.`],
  limite: ["Ya participás en muchos torneos", `Podés estar en ${LIMITES.participaciones} a la vez. Cuando termine alguno, vas a poder entrar.`],
  bloqueado: ["No podés entrar a este torneo", "Quien lo organiza no permite que vuelvas a entrar."],
  terminado: ["El torneo ya terminó", "Ya no suma participantes."],
  ya_estas: ["Ya participás en este torneo", ""],
};

function DesdeQuery() {
  const c = useSearchParams().get("c") ?? "";
  return <Invitacion token={TOKEN_INVITACION.test(c) ? c : null} />;
}
export default function InvitacionPantalla() {
  return <Suspense fallback={<div className="jt"><Envoltura><Cargando /></Envoltura></div>}><DesdeQuery /></Suspense>;
}

function Invitacion({ token }: { token: string | null }) {
  const api = useClienteTrivia();
  const router = useRouter();
  const { user, ready } = useAuth();
  const [inv, setInv] = useState<InvitacionTorneo | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (!token) { setInv({ estado: "invalido", con_sesion: !!user }); return; }
    api.torneoInvitacion(token).then(setInv).catch((e) => setError(mensajeTorneo(e)));
  }, [api, ready, user, token]);

  const irALogin = () => {
    if (!token) return;
    const ruta = rutaInvitacion(token);
    guardarVolver(ruta);
    router.push(`/cuenta?volver=${encodeURIComponent(ruta)}`);
  };
  const participar = async () => {
    if (!token) return;
    setEnviando(true); setError(null);
    try { const r = await api.torneoUnirse(token); router.push(rutaTorneo(r.id)); }
    catch (e) { setError(mensajeTorneo(e)); setEnviando(false); setConfirmar(false); if (token) api.torneoInvitacion(token).then(setInv).catch(() => {}); }
  };

  if (!inv) return <div className="jt"><Envoltura>{error ? <div className="jt-aviso jt-sec" role="alert">{error}</div> : <Cargando />}</Envoltura></div>;
  const t = inv.torneo;
  const err = ERRORES[inv.estado];

  if (confirmar && t && inv.estado === "ok") return (<div className="jt">
    <Cabecera migas={[token ? rutaInvitacion(token) : "/jugar/torneos", "Invitación"]} kicker={`Torneo · ${NOMBRE_JUEGO[t.juego]}`} titulo={t.nombre} bajada={`${textoPeriodo(t)} · organiza ${nombreDe(t.organizador)}`} />
    <Envoltura>
      <section className="jt-card jt-sec">
        <p className="jt-to-sub" style={{ marginTop: 0 }}>Empieza el {fechaCorta(t.inicio)} a las 00:00. Ya hay {t.participantes} anotados.</p>
        <p className="jt-to-sub">Sólo te anota en este torneo. Los demás ven tu nombre, tu avatar y tus resultados del torneo.</p>
        <div className="jt-to-pila">
          <button className="jt-btn jt-btn-yump jt-btn-full" onClick={() => void participar()} disabled={enviando}>{enviando ? "Un momento…" : "Participar en este torneo"}</button>
          <button className="jt-btn jt-btn-sec jt-btn-full" onClick={() => setConfirmar(false)}>Ahora no</button>
        </div>
      </section>
    </Envoltura></div>);

  return (<div className="jt"><Envoltura>
    <nav className="jt-migas jt-to-migas-sueltas" aria-label="Volver"><Link href="/jugar/trivia">‹ Trivia Yump</Link></nav>
    <section className="jt-to-invitacion">
      <img className="jt-to-inv-fondo" src="/juegos/trivia/fondo-760.webp" alt="" />
      <div className="jt-to-inv-in">
        <div className="jt-to-inv-txt">
          <span className="jt-kicker">{t ? `${nombreDe(t.organizador)} te invita a un torneo` : "Invitación a un torneo"}</span>
          <h1 tabIndex={-1}>{t ? t.nombre : "Torneo de Trivia Yump"}</h1>
          {t && <p>{textoPeriodo(t)}</p>}
        </div>
        <img className="jt-to-inv-tito" src="/juegos/trivia/tito-telefono.webp" alt="" />
      </div>
    </section>
    {error && <div className="jt-aviso jt-sec" role="alert">{error}</div>}
    {err ? (
      <section className="jt-card jt-sec" role="alert"><h2 className="jt-to-h2">{err[0]}</h2>{err[1] && <p className="jt-to-sub">{err[1]}</p>}
        <div className="jt-fila-btn">{inv.estado === "ya_estas" && t?.id ? <Link className="jt-btn jt-btn-yump" href={rutaTorneo(t.id)}>Ver el torneo</Link> : <Link className="jt-btn jt-btn-sec" href="/jugar/trivia">Ir a Trivia Yump</Link>}</div></section>
    ) : t && (<>
      <p className="jt-to-sub jt-sec">{NOMBRE_JUEGO[t.juego]} · empieza el {fechaCorta(t.inicio)} · {t.participantes} anotados. Una trivia de cine y series por día, y cada segundo cuenta.</p>
      {user ? (
        <div className="jt-fila-btn"><button className="jt-btn jt-btn-yump jt-btn-full" onClick={() => setConfirmar(true)}>Participar</button></div>
      ) : (<>
        <p className="jt-nota">Para competir necesitás una cuenta. Después de entrar volvés acá.</p>
        <div className="jt-to-pila">
          <button type="button" className="jt-btn jt-btn-yump jt-btn-full" onClick={irALogin}>Iniciar sesión para participar</button>
          <button type="button" className="jt-btn jt-btn-sec jt-btn-full" onClick={irALogin}>Crear una cuenta</button>
        </div>
      </>)}
    </>)}
  </Envoltura></div>);
}
