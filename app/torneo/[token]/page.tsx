import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ParametrosInvalidos from "@/components/ParametrosInvalidos";
import { TOKEN_INVITACION, rutaInvitacion } from "@/lib/torneos/torneo-nucleo";

// «Yump Play» · etapa 3: el ENLACE PÚBLICO de invitación a un torneo, el que viaja por
// WhatsApp (`https://app.yump.ar/torneo/<token>`). Ruta DINÁMICA, sólo web: queda fuera
// del artefacto Android (APP_FUERA), donde el App Link la traduce a la ruta fija
// (`lib/enlaces-app.ts`). La vista previa es genérica y NO consulta la base: el nombre del
// torneo ya va en el texto del mensaje.
export const metadata: Metadata = {
  title: "Te invitaron a un torneo · Trivia Yump",
  description: "Preguntas rápidas de cine y series, una vez al día. Sumate al torneo en Yump Play.",
  robots: { index: false, follow: false },
  openGraph: { title: "Te invitaron a un torneo · Trivia Yump", description: "Preguntas rápidas de cine y series, una vez al día. Sumate al torneo en Yump Play." },
};

export default function Page({ params }: { params: { token: string } }) {
  if (!TOKEN_INVITACION.test(params.token)) return <ParametrosInvalidos />;
  redirect(rutaInvitacion(params.token));
}
