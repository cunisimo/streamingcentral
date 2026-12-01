"use client";
// Acceso a «Yump Play» en el Home, inmediatamente debajo de «Ruleta Yump»
// (diseño aprobado): mismo banner que los demás (.dsmp-banner). La bajada usa
// .dsmp-banner-sub, que ya se oculta en pantallas angostas: visible en
// escritorio y oculta en celular. Aparece si el área está activa PARA QUIEN
// MIRA (`acceso` de `juegos_estado`, 029): el interruptor público (E-07) o,
// durante la prueba restringida, una cuenta autorizada. Mientras consulta, no
// dibuja nada. Se vuelve a consultar al cambiar la cuenta (entrar o salir).
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { BAJADA_AREA, NOMBRE_AREA } from "@/lib/juegos/catalogo";
import { useAuth } from "@/components/AuthContext";
import { bannerVisible, type EstadoJuegos } from "@/lib/juegos/acceso-home";

export default function YumpPlayBanner() {
  const { user, ready } = useAuth();
  const uid = user?.id ?? null;
  const [activa, setActiva] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let vivo = true;
    supabaseBrowser().rpc("juegos_estado").then(
      ({ data }) => { if (vivo) setActiva(bannerVisible(data as EstadoJuegos | null)); },
      () => {},
    );
    return () => { vivo = false; };
  }, [ready, uid]);
  if (!activa) return null;
  return (
    <div className="dsmp">
      <Link className="dsmp-banner" href="/jugar">
        <span className="dsmp-banner-ico" aria-hidden>🎮</span>
        <span className="dsmp-banner-txt">
          <span className="dsmp-banner-title">{NOMBRE_AREA}</span>
          <span className="dsmp-banner-sub">{BAJADA_AREA}</span>
        </span>
        <span className="dsmp-banner-cta">Jugá
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </span>
      </Link>
    </div>
  );
}
