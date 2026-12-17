"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import TopBar from "@/components/TopBar";
import BottomNav from "@/components/BottomNav";
import { useAuth } from "@/components/AuthContext";
import UserHub from "@/components/UserHub";
import PasswordInput from "@/components/PasswordInput";
import SobreYump from "@/components/legal/SobreYump";
import { AVISO_REGISTRO } from "@/lib/legal";
import { destinoTrasLogin } from "@/lib/torneos/torneo-nucleo";
import { guardarVolver, tomarVolver } from "@/lib/torneos/volver";

type Modo = "login" | "registro" | "recuperar";

export default function Cuenta() {
  const { user, ready, signIn, signUp, resetPassword } = useAuth();
  const router = useRouter();
  const [modoInicial, setModoInicial] = useState<Modo>("login");
  const [conVuelta, setConVuelta] = useState<string | null>(null);
  const revisado = useRef(false);
  // Etapa 3: `/cuenta?volver=<invitación a torneo>` (sólo la lista blanca de
  // `destinoTrasLogin`) y `?modo=registro` desde «Crear una cuenta».
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const volver = destinoTrasLogin(q.get("volver"));
    if (volver) { guardarVolver(volver); setConVuelta(volver.startsWith("/jugar/mundialito") ? "Después de entrar volvés al Mundialito para votar." : "Después de entrar volvés a la invitación del torneo."); }
    if (q.get("modo") === "registro") setModoInicial("registro");
  }, []);
  // Quien llega con la sesión ya iniciada (p. ej. tras confirmar el correo) vuelve a la
  // invitación pendiente. Una sola vez: un ingreso en esta pantalla lo resuelve `Acceso`.
  useEffect(() => {
    if (!ready || revisado.current) return;
    revisado.current = true;
    if (user) { const d = tomarVolver(); if (d) router.replace(d); }
  }, [ready, user, router]);

  if (!ready) {
    return (<><TopBar /><main><div className="admin"><p className="loading">Cargando…</p></div></main><BottomNav /></>);
  }

  return (
    <>
      <TopBar />
      <main>
        {user ? (
          <UserHub />
        ) : (
          <div className="admin" style={{ maxWidth: 420 }}>
            <Acceso signIn={signIn} signUp={signUp} resetPassword={resetPassword} modoInicial={modoInicial} conVuelta={conVuelta} />
          </div>
        )}
        {/* La sección legal va acá ADEMÁS de en Perfil, y fuera del `user ?`:
            `/cuenta/perfil` redirige a `/cuenta` sin sesión, así que ésta es la
            única pantalla de la pestaña Cuenta donde alguien sin cuenta puede
            leer las páginas legales, la atribución de TMDB y el aviso de no
            afiliación. Play pide poder consultarlas sin instalar ni entrar. */}
        <div className="admin" style={{ maxWidth: 480 }}>
          <SobreYump />
        </div>
      </main>
      <BottomNav />
    </>
  );
}

function Acceso({
  signIn,
  signUp,
  resetPassword,
  modoInicial,
  conVuelta,
}: {
  modoInicial: Modo;
  conVuelta: string | null;
  signIn: (e: string, p: string) => Promise<{ error?: string }>;
  signUp: (e: string, p: string, n: string) => Promise<{ error?: string; needsConfirm?: boolean }>;
  resetPassword: (e: string) => Promise<{ error?: string }>;
}) {
  const [modo, setModo] = useState<Modo>("login");
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  useEffect(() => { setModo(modoInicial); }, [modoInicial]);

  const esRegistro = modo === "registro";
  const esRecuperar = modo === "recuperar";

  function irA(m: Modo) { setModo(m); setErr(""); setOk(""); }

  async function submit() {
    setBusy(true); setErr(""); setOk("");
    if (esRecuperar) {
      if (!email.trim()) { setBusy(false); setErr("Poné tu email."); return; }
      const { error } = await resetPassword(email.trim());
      setBusy(false);
      if (error) { setErr(error); return; }
      setOk("Si el email está registrado, te llega un enlace para elegir una nueva contraseña. Revisá tu casilla.");
    } else if (esRegistro) {
      if (nombre.trim().length < 2) { setBusy(false); setErr("Poné un nombre para mostrar."); return; }
      const { error, needsConfirm } = await signUp(email, pass, nombre.trim());
      setBusy(false);
      if (error) { setErr(error); return; }
      if (needsConfirm) setOk("Te mandamos un mail para confirmar la cuenta. Revisá tu casilla.");
      // Sin confirmación por mail, ya quedás adentro: a la invitación pendiente o al Home.
      else router.push(tomarVolver() ?? "/");
    } else {
      const { error } = await signIn(email, pass);
      setBusy(false);
      if (error) { setErr(error); return; }
      // Ingreso correcto → a la invitación pendiente (etapa 3) o al Home.
      router.push(tomarVolver() ?? "/");
    }
  }

  const titulo = esRegistro ? "Crear cuenta" : esRecuperar ? "Recuperar contraseña" : "Ingresar";

  return (
    <>
      <h1>{titulo}</h1>
      <p className="section-sub">
        {esRegistro
          ? "Para votar, guardar lo que viste y armar tu grupo familiar."
          : esRecuperar
          ? "Te mandamos un enlace al mail para elegir una nueva contraseña."
          : "Entrá a tu cuenta de Yump."}
      </p>
      {conVuelta && !esRecuperar && <p className="section-sub">{conVuelta}</p>}

      {esRegistro && (
        <div className="field">
          <label>Nombre para mostrar</label>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} type="text" />
        </div>
      )}
      <div className="field">
        <label>Email</label>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          onKeyDown={(e) => e.key === "Enter" && esRecuperar && submit()}
        />
      </div>
      {!esRecuperar && (
        <PasswordInput
          label="Contraseña"
          value={pass}
          onChange={setPass}
          onEnter={submit}
          autoComplete={esRegistro ? "new-password" : "current-password"}
        />
      )}

      {!esRegistro && !esRecuperar && (
        <p style={{ marginTop: 10, fontSize: 13 }}>
          <button
            type="button"
            onClick={() => irA("recuperar")}
            style={{ background: "none", border: "none", color: "var(--dim)", cursor: "pointer", fontSize: 13, fontFamily: "inherit", padding: 0 }}
          >
            ¿Olvidaste tu contraseña?
          </button>
        </p>
      )}

      {err && <p style={{ color: "var(--editorial)", marginTop: 12, fontSize: 14 }}>{err}</p>}
      {ok && <p style={{ color: "var(--accent)", marginTop: 12, fontSize: 14 }}>{ok}</p>}

      {/* El aviso legal del registro (lib/legal.ts). Los enlaces son externos
          con target="_blank", el mismo mecanismo de Sobre Yump: en la web abren
          otra pestaña y en Android salen al navegador del sistema. */}
      {esRegistro && (
        <p className="aviso-registro">
          {AVISO_REGISTRO.ANTES}
          <a href={AVISO_REGISTRO.TERMINOS.href} target="_blank" rel="noopener noreferrer">{AVISO_REGISTRO.TERMINOS.texto}</a>
          {AVISO_REGISTRO.ENTRE}
          <a href={AVISO_REGISTRO.PRIVACIDAD.href} target="_blank" rel="noopener noreferrer">{AVISO_REGISTRO.PRIVACIDAD.texto}</a>
          {AVISO_REGISTRO.DESPUES}
        </p>
      )}

      <div style={{ marginTop: 20 }}>
        <button className="btn" onClick={submit} disabled={busy}>
          {busy ? "Un momento…" : esRegistro ? "Crear cuenta" : esRecuperar ? "Enviar enlace" : "Ingresar"}
        </button>
      </div>

      <p style={{ marginTop: 18, fontSize: 14, color: "var(--dim)" }}>
        {esRecuperar ? (
          <>
            ¿Te acordaste?{" "}
            <button
              type="button"
              onClick={() => irA("login")}
              style={{ background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontSize: 14, fontFamily: "inherit", padding: 0 }}
            >
              Volver a ingresar
            </button>
          </>
        ) : (
          <>
            {esRegistro ? "¿Ya tenés cuenta? " : "¿No tenés cuenta? "}
            <button
              type="button"
              onClick={() => irA(esRegistro ? "login" : "registro")}
              style={{ background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontSize: 14, fontFamily: "inherit", padding: 0 }}
            >
              {esRegistro ? "Ingresá" : "Registrate"}
            </button>
          </>
        )}
      </p>
    </>
  );
}
