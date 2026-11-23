import PremioPantalla from "@/components/juegos/trivia/PremioPantalla";

// «Yump Play» · Don Tito de Oro (etapa 2). Ruta fija (export de Capacitor).
export const metadata = { title: "Don Tito de Oro · Trivia diaria · Yump Play", robots: { index: false } };

export default function Page() {
  return <PremioPantalla />;
}
