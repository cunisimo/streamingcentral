"use client";
// Una sola consulta a `juegos_estado` por cuenta y montaje del Home, compartida entre el
// banner de Yump Play y la presentación de lanzamiento: sumar el popup no agrega pedidos.
// La promesa se reusa mientras la cuenta no cambie; `olvidarEstadoJuegos` la descarta
// (al marcar la presentación como vista) y vence sola a los 30 s.
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import type { EstadoJuegos } from "@/lib/juegos/acceso-home";

/** Vida de la respuesta compartida: alcanza para el montaje del Home y no congela un cambio. */
const VIDA_MS = 30_000;
let enCurso: { uid: string | null; en: number; promesa: Promise<EstadoJuegos | null> } | null = null;

function consultar(uid: string | null): Promise<EstadoJuegos | null> {
  if (enCurso && enCurso.uid === uid && Date.now() - enCurso.en < VIDA_MS) return enCurso.promesa;
  const promesa = Promise.resolve(supabaseBrowser().rpc("juegos_estado")).then(
    ({ data, error }) => (error ? null : ((data as EstadoJuegos | null) ?? null)),
    () => null,
  );
  enCurso = { uid, en: Date.now(), promesa };
  return promesa;
}

export function olvidarEstadoJuegos(): void {
  enCurso = null;
}

/** `null` mientras consulta o si falla. Se recalcula al cambiar la cuenta. */
export function useEstadoJuegos(ready: boolean, uid: string | null): EstadoJuegos | null {
  const [estado, setEstado] = useState<EstadoJuegos | null>(null);
  useEffect(() => {
    if (!ready) return;
    let vivo = true;
    consultar(uid).then((d) => { if (vivo) setEstado(d); });
    return () => { vivo = false; };
  }, [ready, uid]);
  return estado;
}
