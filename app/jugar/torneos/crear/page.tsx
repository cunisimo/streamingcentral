import CrearTorneoPantalla from "@/components/juegos/torneos/CrearTorneoPantalla";

// «Yump Play» · etapa 3: crear un torneo. Ruta fija (export de Capacitor).
export const metadata = { title: "Crear torneo · Trivia Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <CrearTorneoPantalla />;
}
