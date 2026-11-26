import { notFound } from "next/navigation";
import PrototipoTorneos from "@/components/juegos/torneos/prototipo/PrototipoTorneos";
import { prototipoTorneosHabilitado } from "@/lib/torneos/prototipo-habilitado";

// 🔴 PROTOTIPO de la etapa 3 (torneos privados de Trivia Yump), no es producto. Datos
// ficticios, sin base y con las reglas PROPUESTAS de docs/YUMP-PLAY-ETAPA3.md, que el
// dueño todavía no aprobó. 404 en un build de producción y fuera del artefacto
// Android (APP_FUERA). Un test fija las dos guardas.
export const dynamic = "force-dynamic";
export const metadata = { title: "Prototipo · Torneos · Trivia Yump", robots: { index: false } };

export default function Page() {
  if (!prototipoTorneosHabilitado()) notFound();
  return <PrototipoTorneos />;
}
