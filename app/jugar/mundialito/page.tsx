import PortadaPantalla from "@/components/juegos/mundialito/PortadaPantalla";

// Mundialito Yump · portada. Ruta FIJA (export de Capacitor).
export const metadata = { title: "Mundialito Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <PortadaPantalla />;
}
