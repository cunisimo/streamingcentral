import ArchivoPantalla from "@/components/juegos/trivia/ArchivoPantalla";

// «Yump Play» · archivo de la trivia (E-05). Ruta fija (export de Capacitor).
export const metadata = { title: "Archivo · Trivia diaria · Yump Play", robots: { index: false } };

export default function Page() {
  return <ArchivoPantalla />;
}
