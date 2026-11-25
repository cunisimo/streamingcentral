import VitrinaPantalla from "@/components/juegos/VitrinaPantalla";

// «Yump Play» · ALIAS de la vitrina de Trivia Yump (/jugar/trivia/vitrina). Se
// conserva para no romper enlaces anteriores; el export estático no permite
// redirigir desde el servidor, así que muestra la misma pantalla.
export const metadata = { title: "Vitrina de campeones · Trivia Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <VitrinaPantalla />;
}
