import { notFound } from "next/navigation";
import TopBar from "@/components/TopBar";
import BottomNav from "@/components/BottomNav";
import { revisionMusicaHabilitada } from "@/lib/su-musica-revision";
import RevisionMusica from "./RevisionMusica";

// 🔴 PÁGINA DE REVISIÓN LOCAL (CP2), no es producto. Monta el MISMO `SuMusica`
// que la ficha, contra la RPC REAL de una base Supabase local descartable con la
// 023 y fixtures FICTICIOS (scripts/su-musica/fixtures-cp2.sql). La ficha real
// necesita TMDB y acá no se usa `.env.local`. Responde 404 salvo fuera de
// producción y con SU_MUSICA_REVISION_LOCAL=1. No viaja en el AAB: build-capacitor
// excluye `revision-local` entero. Un test fija las dos cosas.
export const dynamic = "force-dynamic";

export default function RevisionLocalMusica({ searchParams }: { searchParams: { lejos?: string } }) {
  if (!revisionMusicaHabilitada()) notFound();
  return (
    <>
      <TopBar />
      <main className="detail-inner">
        <div className="dpad">
          <RevisionMusica lejos={searchParams.lejos === "1"} />
        </div>
      </main>
      <BottomNav />
    </>
  );
}
