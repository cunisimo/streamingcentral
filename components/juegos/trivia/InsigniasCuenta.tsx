"use client";
// «Yump Play» · insignias permanentes del Don Tito de Oro en el área de la cuenta
// (etapa 2). Sólo aparecen si la cuenta ganó alguna; si la base todavía no tiene
// la migración 027 (Producción, hasta que se aplique) la llamada falla y no se
// muestra nada.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import type { PremioPropio } from "@/lib/trivia/ranking-nucleo";
import { Insignia, useClienteTrivia } from "./RankingPiezas";

export default function InsigniasCuenta() {
  const api = useClienteTrivia();
  const { user, ready } = useAuth();
  const [p, setP] = useState<PremioPropio[]>([]);
  useEffect(() => {
    if (!ready || !user) { setP([]); return; }
    api.misPremios().then(setP).catch(() => setP([]));
  }, [api, ready, user]);
  if (p.length === 0) return null;
  return (<section className="jt" aria-label="Tus insignias" style={{ margin: "4px 0 18px", minHeight: 0 }}>
    <Link href="/jugar/trivia/premio" className="jt-insignias" style={{ textDecoration: "none" }}>
      {p.map((x) => <Insignia key={x.mes} mes={x.mes} />)}
    </Link>
  </section>);
}
