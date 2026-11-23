"use client";
import { useState } from "react";
import BancoPreguntas from "@/components/admin/trivia/BancoPreguntas";
import TandasPanel from "@/components/admin/trivia/TandasPanel";

// Panel de la trivia de «Yump Play»: banco de preguntas y tandas (armado,
// revisión, programación y calendario). El guard del layout de /admin es
// experiencia; quien rechaza de verdad es la base (`is_admin_mfa()` en las
// policies del banco y dentro de cada función trivia_admin_*, migración 026).
export default function AdminTriviaPage() {
  const [vista, setVista] = useState<"banco" | "tandas">("tandas");
  return (
    <div className="admin admin-sq">
      <h1 className="section-title">Trivia</h1>
      <div className="jt-ed-tabs" style={{ marginLeft: 0, marginTop: 8 }} role="tablist">
        <button role="tab" aria-selected={vista === "tandas"} aria-current={vista === "tandas" ? "page" : undefined} onClick={() => setVista("tandas")}>Tandas y calendario</button>
        <button role="tab" aria-selected={vista === "banco"} aria-current={vista === "banco" ? "page" : undefined} onClick={() => setVista("banco")}>Banco de preguntas</button>
      </div>
      {vista === "tandas" ? <TandasPanel /> : <BancoPreguntas />}
    </div>
  );
}
