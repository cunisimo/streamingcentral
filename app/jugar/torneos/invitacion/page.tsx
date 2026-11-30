import InvitacionPantalla from "@/components/juegos/torneos/InvitacionPantalla";

// «Yump Play» · etapa 3: abrir una invitación a un torneo (`?c=<token>`). A esta ruta lleva
// el enlace público `/torneo/<token>` (web) y el App Link en Android.
export const metadata = { title: "Invitación a un torneo · Trivia Yump · Yump Play", robots: { index: false, follow: false } };

export default function Page() {
  return <InvitacionPantalla />;
}
