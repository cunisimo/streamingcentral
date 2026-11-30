import AreaPantalla from "@/components/juegos/AreaPantalla";

// «Yump Play» · portada del área. Ruta fija (export de Capacitor).
export const metadata = { title: "Yump Play", robots: { index: false } };

export default function Page() {
  return <AreaPantalla />;
}
