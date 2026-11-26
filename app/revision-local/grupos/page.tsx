import { notFound } from "next/navigation";
import PrototipoGrupos from "@/components/juegos/grupos/prototipo/PrototipoGrupos";
import { prototipoGruposHabilitado } from "@/lib/grupos/prototipo-habilitado";

// 🔴 PROTOTIPO de la etapa 3 (grupos y torneos privados), no es producto. Datos
// ficticios, sin base y con las reglas PROPUESTAS de docs/YUMP-PLAY-ETAPA3.md, que el
// dueño todavía no aprobó. 404 en un build de producción y fuera del artefacto
// Android (APP_FUERA). Un test fija las dos guardas.
export const dynamic = "force-dynamic";
export const metadata = { title: "Prototipo · Grupos y torneos · Trivia Yump", robots: { index: false } };

export default function Page() {
  if (!prototipoGruposHabilitado()) notFound();
  return <PrototipoGrupos />;
}
