import RankingPantalla from "@/components/juegos/trivia/RankingPantalla";

// «Yump Play» · ranking mensual de la trivia (etapa 2). Ruta fija (export de Capacitor).
export const metadata = { title: "Ranking del mes · Trivia diaria · Yump Play", robots: { index: false } };

export default function Page() {
  return <RankingPantalla />;
}
