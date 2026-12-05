"use client";
// «Yump Play» · etapa 3: abrir una invitación (`/jugar/torneos/invitacion/?c=<token>`). El
// enlace público `/torneo/<token>` lleva acá (web) o lo traduce el App Link (Android).
// Sin sesión se ve lo justo para decidir y «Iniciar sesión para participar», que guarda la
// vuelta a esta invitación. Con sesión, cada persona CONFIRMA su participación en este
// torneo: no hay grupos ni inscripción en torneos futuros. Se puede entrar hasta el final del
// último día (031); con el torneo empezado, la confirmación avisa que suma desde hoy.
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
import NavYump from "@/components/juegos/NavYump";

const ERRORES: Partial<Record<EstadoInvitacion, [string, string]>> = {
  invalido: ["Este enlace ya no funciona", "Pedile el enlace nuevo a quien organiza el torneo."],
  cancelado: ["Este torneo fue cancelado", "Quien lo organizaba lo canceló antes de empezar."],
  cerradas: ["Las inscripciones están cerradas", "Quien organiza no está sumando gente por ahora."],
  empezado: ["Este torneo ya no admite incorporaciones", ""],
  finalizando: ["El torneo está finalizando", "Ya no suma participantes."],
  salio: ["No podés volver a este torneo", "Saliste después del inicio y la salida es definitiva."],
  lleno: ["El torneo está completo", `Ya tiene ${LIMITES.participantes} participantes.`],
  limite: ["Ya participás en muchos torneos", `Podés estar en ${LIMITES.participaciones} a la vez. Cuando termine alguno, vas a poder entrar.`],
  bloqueado: ["No podés entrar a este torneo", "Quien lo organiza no permite que vuelvas a entrar."],
  terminado: ["El torneo ya terminó", "Ya no suma participantes."],
  ya_estas: ["Ya participás en este torneo", ""],
};

/** Texto del dueño (05/12), antes de confirmar con el torneo empezado. La explicación
 *  completa vive sólo en el acordeón de reglas del torneo. */
export const AVISO_EMPEZADO = "El torneo ya empezó. Sumás desde hoy y tenés menos días para acumular aciertos.";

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

  if (!inv) return <div className="jt"><NavYump volver="/jugar/torneos" /><Envoltura>{error ? <div className="jt-aviso jt-sec" role="alert">{error}</div> : <Cargando />}</Envoltura></div>;
  const t = inv.torneo;
  const err = ERRORES[inv.estado];

  if (confirmar && t && inv.estado === "ok") return (<div className="jt"><NavYump volver="/jugar/torneos" />
    <Cabecera kicker={`Torneo · ${NOMBRE_JUEGO[t.juego]}`} titulo={t.nombre} bajada={`${textoPeriodo(t)} · organiza ${nombreDe(t.organizador)}`} />
    <Envoltura>
      <section className="jt-card jt-sec" aria-labelledby="h-confirmar">
        <h2 className="jt-to-h2" id="h-confirmar">¿Confirmás tu participación?</h2>
        {t.empezo
          ? <p className="jt-aviso" role="note">{AVISO_EMPEZADO}</p>
          : <p className="jt-to-sub">Empieza el {fechaCorta(t.inicio)} a las 00:00. Ya hay {t.participantes} anotados.</p>}
        <p className="jt-to-sub">Sólo te anota en este torneo. Los demás ven tu nombre, tu avatar y tus resultados del torneo.</p>
        <div className="jt-to-pila">
          <button className="jt-btn jt-btn-yump jt-btn-full" onClick={() => void participar()} disabled={enviando}>{enviando ? "Un momento…" : "Participar en este torneo"}</button>
          <button className="jt-btn jt-btn-sec jt-btn-full" onClick={() => setConfirmar(false)}>Ahora no</button>
        </div>
      </section>
    </Envoltura></div>);

  return (<div className="jt"><NavYump volver="/jugar/torneos" /><Envoltura>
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
      <p className="jt-to-sub jt-sec">{NOMBRE_JUEGO[t.juego]} · {t.empezo ? `en juego hasta el ${fechaCorta(t.fin)}` : `empieza el ${fechaCorta(t.inicio)}`} · {t.participantes} anotados.</p>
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
