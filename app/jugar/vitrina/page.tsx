import VitrinaPantalla from "@/components/juegos/VitrinaPantalla";

// «Yump Play» · vitrina de campeones del Don Tito de Oro (etapa 2). Ruta fija.
export const metadata = { title: "Vitrina de campeones · Yump Play", robots: { index: false } };

export default function Page() {
  return <VitrinaPantalla />;
}
