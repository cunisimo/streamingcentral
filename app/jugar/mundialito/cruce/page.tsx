import CrucePantalla from "@/components/juegos/mundialito/CrucePantalla";

// Mundialito Yump · votar un cruce (`?m=&c=`). Ruta FIJA (el export de Capacitor no enumera parámetros).
export const metadata = { title: "Cruce · Mundialito Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <CrucePantalla />;
}
