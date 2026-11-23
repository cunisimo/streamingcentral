"use client";
import BancoPreguntas from "@/components/admin/trivia/BancoPreguntas";

// Panel de la trivia de «Yump Play»: por ahora, el banco de preguntas. El guard
// del layout de /admin es experiencia; quien rechaza de verdad es la base
// (`is_admin_mfa()` en las policies de `trivia_preguntas`, migración 026).
export default function AdminTriviaPage() {
  return <BancoPreguntas />;
}
