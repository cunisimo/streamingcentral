import TriviaPantalla from "@/components/juegos/trivia/TriviaPantalla";

// «Yump Play» · trivia diaria. Ruta FIJA (el export de Capacitor no enumera
// parámetros). No está enlazada desde ningún lado hasta decidir el interruptor
// del área (E-07, docs/YUMP-PLAY.md §12).
export const metadata = { title: "Trivia diaria · Yump Play", robots: { index: false } };

export default function Page() {
  return <TriviaPantalla />;
}
