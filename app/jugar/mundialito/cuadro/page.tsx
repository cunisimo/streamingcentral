import CuadroPantalla from "@/components/juegos/mundialito/CuadroPantalla";

// Mundialito Yump · el cuadro (`?id=`). Ruta FIJA (el export de Capacitor no enumera parámetros).
export const metadata = { title: "Cuadro · Mundialito Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <CuadroPantalla />;
}
