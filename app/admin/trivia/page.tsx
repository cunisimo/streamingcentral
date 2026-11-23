"use client";
import { useState } from "react";
import BancoPreguntas, { type BuscarTitulos, type TituloBusqueda } from "@/components/admin/trivia/BancoPreguntas";
import { supabaseBrowser } from "@/lib/supabase";
import TandasPanel from "@/components/admin/trivia/TandasPanel";
import AreaInterruptor from "@/components/admin/trivia/AreaInterruptor";

// Panel de la trivia de «Yump Play»: banco de preguntas y tandas (armado,
// revisión, programación y calendario). El guard del layout de /admin es
// experiencia; quien rechaza de verdad es la base (`is_admin_mfa()` en las
// policies del banco y dentro de cada función trivia_admin_*, migración 026).
// Transporte de la búsqueda TMDB para vincular fichas: relativa a propósito, sin
// apiUrl, porque app/admin NO viaja en el artefacto nativo (mismo criterio que
// las demás pantallas del panel; ver lib/api-base.test.ts).
const buscarTitulos: BuscarTitulos = async (q) => {
  const { data } = await supabaseBrowser().auth.getSession();
  const r = await fetch(`/api/admin-search?q=${encodeURIComponent(q)}`, { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
  const j = (await r.json()) as { items?: TituloBusqueda[] };
  return j.items ?? [];
};

export default function AdminTriviaPage() {
  const [vista, setVista] = useState<"banco" | "tandas">("tandas");
  return (
    <div className="admin admin-sq">
      <h1 className="section-title">Trivia</h1>
      <AreaInterruptor />
      <div className="jt-ed-tabs" style={{ marginLeft: 0, marginTop: 8 }} role="tablist">
        <button role="tab" aria-selected={vista === "tandas"} aria-current={vista === "tandas" ? "page" : undefined} onClick={() => setVista("tandas")}>Tandas y calendario</button>
        <button role="tab" aria-selected={vista === "banco"} aria-current={vista === "banco" ? "page" : undefined} onClick={() => setVista("banco")}>Banco de preguntas</button>
      </div>
      {vista === "tandas" ? <TandasPanel /> : <BancoPreguntas buscarTitulos={buscarTitulos} />}
    </div>
  );
}
