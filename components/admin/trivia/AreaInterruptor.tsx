"use client";
// E-07: interruptor remoto del área «Yump Play» (admin con MFA; lo valida la base
// en juegos_admin_area). Apagada: el acceso del Home y la portada no se ven, no
// empieza ningún intento nuevo (cuenta ni invitado) y el archivo no se juega.
// Las partidas ya empezadas pueden terminarse hasta el cierre de su desafío, y
// cada uno sigue viendo sus resultados.
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";

export default function AreaInterruptor() {
  const [activa, setActiva] = useState<boolean | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    supabaseBrowser().rpc("juegos_estado").then(({ data }) => setActiva(!!(data as { yump_play?: boolean } | null)?.yump_play), () => setActiva(null));
  }, []);
  const cambiar = async (valor: boolean) => {
    const texto = valor
      ? "¿Encender Yump Play? El acceso aparece en el Home y se puede jugar."
      : "¿Apagar Yump Play? Se oculta el acceso y no empiezan intentos nuevos. Las partidas ya empezadas pueden terminarse y los resultados se siguen viendo.";
    if (!confirm(texto)) return;
    const { data, error } = await supabaseBrowser().rpc("juegos_admin_area", { p_activo: valor });
    if (error) { setAviso(/trivia_sin_permiso/.test(error.message) ? "Necesitás entrar con el segundo factor." : error.message); return; }
    setActiva(!!(data as { yump_play?: boolean }).yump_play); setAviso(valor ? "Yump Play encendido." : "Yump Play apagado.");
  };
  return (
    <section className="sq-adm-panel" style={{ marginTop: 12, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div style={{ flex: 1, minWidth: 220 }}>
        <b>Yump Play está {activa === null ? "…" : activa ? "ENCENDIDO" : "APAGADO"}</b>
        <div className="faint" style={{ fontSize: 13 }}>Apagado: sin acceso ni intentos nuevos; lo empezado se termina y los resultados se consultan.</div>
      </div>
      {activa !== null && <button className={`btn sq-adm-btn${activa ? " ghost peligro" : ""}`} style={{ marginTop: 0 }} onClick={() => void cambiar(!activa)}>{activa ? "Apagar" : "Encender"}</button>}
      {aviso && <span className="faint" role="status">{aviso}</span>}
    </section>);
}
