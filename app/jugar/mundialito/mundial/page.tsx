import MundialPantalla from "@/components/juegos/mundialito/MundialPantalla";

// Mundialito Yump · un mundial (`?id=`). Ruta FIJA (el export de Capacitor no enumera parámetros).
export const metadata = { title: "Mundial · Mundialito Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <MundialPantalla />;
}
