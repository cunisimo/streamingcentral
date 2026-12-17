"use client";
import MundialitoAdmin, { type BuscarTitulosMu, type Resultado } from "@/components/admin/mundialito/MundialitoAdmin";
import { supabaseBrowser } from "@/lib/supabase";

// Panel «Mundialito Yump». El guard del layout de /admin es experiencia; quien rechaza de verdad
// es la base (`is_admin_mfa()` dentro de cada función mundialito_admin_*, migración 034).
// Búsqueda TMDB relativa a propósito, sin apiUrl: app/admin NO viaja en el artefacto nativo
// (mismo criterio que la trivia; ver lib/api-base.test.ts).
const buscarTitulos: BuscarTitulosMu = async (q) => {
  const { data } = await supabaseBrowser().auth.getSession();
  const r = await fetch(`/api/admin-search?q=${encodeURIComponent(q)}`, { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
  const j = (await r.json()) as { items?: Resultado[]; error?: string };
  if (!r.ok) throw new Error(j.error ?? `error ${r.status}`);
  return j.items ?? [];
};

export default function AdminMundialitoPage() {
  return <MundialitoAdmin buscarTitulos={buscarTitulos} />;
}
