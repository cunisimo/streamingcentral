import VitrinaPantalla from "@/components/juegos/VitrinaPantalla";

// «Yump Play» · vitrina de campeones del Don Tito de Oro de Trivia Yump. Ruta fija.
export const metadata = { title: "Vitrina de campeones · Trivia Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <VitrinaPantalla />;
}
