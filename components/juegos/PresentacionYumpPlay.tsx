"use client";
// «¡Llegó Yump Play!»: presentación de lanzamiento, montada SÓLO en el Home (CatalogView).
// Las reglas viven en lib/juegos/presentacion.ts (puro y probado). Acá: leer el estado
// compartido (sin pedidos nuevos), esperar a que el Home se dibuje, y marcarla como vista al
// cerrar con la × o al tocar el botón. Sin «Ahora no».
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { supabaseBrowser } from "@/lib/supabase";
import { registrarCierreConAtras } from "@/lib/atras-dialogo";
import {
  CLAVE_DISPOSITIVO, CLAVE_ENTRADA, CLAVE_ENTRADA_EXTERNA, ESPERA_MS, TEXTOS,
  debeMostrarse, entroPorHome, modoPrueba,
} from "@/lib/juegos/presentacion";
import { olvidarEstadoJuegos, useEstadoJuegos } from "./estado-juegos";

// Bandera de BUILD: sólo la compilación de prueba de Android la trae («prueba»).
const PRUEBA = modoPrueba(process.env.NEXT_PUBLIC_YUMP_PLAY_PRESENTACION);

function leer(almacen: "local" | "session", clave: string): string | null {
  try {
    return (almacen === "local" ? localStorage : sessionStorage).getItem(clave);
  } catch {
    return null;
  }
}

export default function PresentacionYumpPlay() {
  const { user, ready } = useAuth();
  const uid = user?.id ?? null;
  const estado = useEstadoJuegos(ready, uid);
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const boton = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!ready) return;
    const mostrar = debeMostrarse({
      estado,
      conCuenta: uid != null,
      vistaEnDispositivo: leer("local", CLAVE_DISPOSITIVO) != null,
      prueba: PRUEBA,
      entradaPorHome: entroPorHome(leer("session", CLAVE_ENTRADA), leer("session", CLAVE_ENTRADA_EXTERNA) != null),
    });
    if (!mostrar) { setVisible(false); return; }
    const t = setTimeout(() => setVisible(true), ESPERA_MS);
    return () => clearTimeout(t);
  }, [ready, uid, estado]);

  // Foco en el botón principal al abrir; Escape y Atrás de Android cierran (= vista, como la ×).
  useEffect(() => {
    if (!visible) return;
    boton.current?.focus();
    const alTeclear = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); };
    window.addEventListener("keydown", alTeclear);
    // Atrás de Android la cierra (y cuenta como vista, igual que la ×).
    const quitarAtras = registrarCierreConAtras(cerrar);
    return () => { window.removeEventListener("keydown", alTeclear); quitarAtras(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  function marcarVista() {
    try { localStorage.setItem(CLAVE_DISPOSITIVO, new Date().toISOString()); } catch { /* noop */ }
    if (uid) {
      olvidarEstadoJuegos();
      Promise.resolve(supabaseBrowser().rpc("juegos_presentacion_vista")).catch(() => {});
    }
  }
  function cerrar() {
    marcarVista();
    setVisible(false);
  }
  function descubrir(e: React.MouseEvent) {
    e.preventDefault();
    marcarVista();
    setVisible(false);
    router.push(TEXTOS.destino);
  }

  return (
    <div className="yp-pres-fondo" role="presentation">
      <div className="yp-pres" role="dialog" aria-modal="true" aria-labelledby="yp-pres-t" aria-describedby="yp-pres-d">
        <button type="button" className="yp-pres-x" onClick={cerrar} aria-label={TEXTOS.cerrar}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <div className="yp-pres-arte" aria-hidden>
          <img className="yp-pres-arte-fondo" src="/juegos/trivia/fondo-760.webp" alt="" />
          <img className="yp-pres-arte-tito" src="/juegos/trivia/tito-telefono.webp" alt="" />
        </div>
        <div className="yp-pres-cuerpo">
          <h2 id="yp-pres-t">{TEXTOS.titulo}</h2>
          <p id="yp-pres-d">{TEXTOS.texto}</p>
        </div>
        <div className="yp-pres-pie">
          <a ref={boton} className="btn yp-pres-btn" href={TEXTOS.destino} onClick={descubrir}>{TEXTOS.boton}</a>
        </div>
      </div>
    </div>
  );
}
