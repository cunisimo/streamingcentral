import MiVitrinaPantalla from "@/components/juegos/vitrina/MiVitrinaPantalla";

// «Yump Play» · Mi vitrina: la colección personal de premios de todos los juegos. Sólo la
// ve su dueño. El juego elegido va en la query (`?juego=`). Ruta fija.
export const metadata = { title: "Mi vitrina · Yump", robots: { index: false, follow: false } };

export default function Page() {
  return <MiVitrinaPantalla />;
}
