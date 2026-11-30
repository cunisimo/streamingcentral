import MisTorneosPantalla from "@/components/juegos/torneos/MisTorneosPantalla";

// «Yump Play» · etapa 3: Mis torneos (Trivia Yump). Ruta fija (export de Capacitor).
export const metadata = { title: "Mis torneos · Trivia Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <MisTorneosPantalla />;
}
