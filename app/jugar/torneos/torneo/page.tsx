import TorneoPantalla from "@/components/juegos/torneos/TorneoPantalla";

// «Yump Play» · etapa 3: la pantalla de un torneo. El id va en la query (`?id=`): es un
// uuid de la base y el export de Capacitor no puede enumerarlo.
export const metadata = { title: "Torneo · Trivia Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <TorneoPantalla />;
}
