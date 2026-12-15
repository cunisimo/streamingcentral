import GanadoresPantalla from "@/components/juegos/mundialito/GanadoresPantalla";

// Mundialito Yump · las campeonas. Ruta FIJA (el export de Capacitor no enumera parámetros).
export const metadata = { title: "Ganadores · Mundialito Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <GanadoresPantalla />;
}
