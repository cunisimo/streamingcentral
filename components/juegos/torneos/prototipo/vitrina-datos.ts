// «Yump Play» · «Mi vitrina» · DATOS FICTICIOS del prototipo (no salen de la base).
// Tres personas para revisar el recorrido: sin premios, con un premio y con muchas
// victorias. El «Juego B» es SÓLO para comprobar que la estructura admite otro juego
// sin rediseñar: no es un juego anunciado ni sus premios son reglas. Se activa y se
// identifica únicamente desde la barra de revisión.
import type { JuegoVitrina, TipoPremio, Victoria } from "@/lib/vitrina/vitrina-nucleo";

export type PersonaVitrina = "muchas" | "una" | "ninguna";

export const JUEGOS_VITRINA: JuegoVitrina[] = [
  { id: "trivia", nombre: "Trivia Yump", imagen: "/juegos/trivia/hero-trivia-v2-800.webp" },
];

/** Sólo para la revisión de la estructura: un segundo juego con un tipo de premio neutro. */
export const JUEGO_FICTICIO: JuegoVitrina = { id: "juego-b", nombre: "Juego B", icono: "🎲" };
export const TIPOS_FICTICIOS: TipoPremio[] = [
  { juego: "juego-b", id: "premio-b", nombre: "Premio B", distincion: "generica", forma: "evento" },
];

const dt = (mes: string, fecha: string, compartido = false): Victoria =>
  ({ id: `dt-${mes}`, juego: "trivia", tipo: "don-tito-oro", fecha, mes, compartido });
const to = (id: string, evento: string, fecha: string, compartido = false): Victoria =>
  ({ id: `to-${id}`, juego: "trivia", tipo: "torneo", fecha, evento, compartido });

const MUCHAS: Victoria[] = [
  dt("2026-10", "2026-11-02"), dt("2026-08", "2026-09-02", true), dt("2026-06", "2026-07-02"),
  to("semana-oscar", "Semana de los Oscar", "2026-11-17"),
  to("maraton-anime", "Maratón de anime", "2026-10-21"),
  to("copa-sillon", "Copa del sillón", "2026-10-07", true),
  to("agosto-series", "Agosto de series", "2026-09-02"),
  to("semana-clasicos", "Semana de clásicos", "2026-07-14"),
];
const UNA: Victoria[] = [to("semana-cine-oct", "Semana de cine", "2026-10-13")];

export const FICTICIAS_JUEGO_B: Victoria[] = [
  { id: "b-1", juego: "juego-b", tipo: "premio-b", fecha: "2026-11-10", evento: "Ejemplo 1" },
  { id: "b-2", juego: "juego-b", tipo: "premio-b", fecha: "2026-09-22", evento: "Ejemplo 2" },
];

export const VICTORIAS_POR_PERSONA: Record<PersonaVitrina, Victoria[]> = { muchas: MUCHAS, una: UNA, ninguna: [] };
export const NOMBRE_PERSONA: Record<PersonaVitrina, string> = { muchas: "Alex M.", una: "Martina R.", ninguna: "Juli" };
export const AVATAR_PERSONA: Record<PersonaVitrina, string> = { muchas: "dontito", una: "fini", ninguna: "cat" };
