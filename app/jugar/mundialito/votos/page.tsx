import MisVotosPantalla from "@/components/juegos/mundialito/MisVotosPantalla";

// Mundialito Yump · lo que votaste. Ruta FIJA (el export de Capacitor no enumera parámetros).
export const metadata = { title: "Mis votos · Mundialito Yump · Yump Play", robots: { index: false } };

export default function Page() {
  return <MisVotosPantalla />;
}
