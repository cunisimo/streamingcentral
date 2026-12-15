// «Yump Play»: catálogo de juegos del área. PURO y apto para el cliente.
//
// La portada del área lista SÓLO los juegos disponibles, sin tarjetas
// bloqueadas ni anuncios sin fecha (regla acordada, docs/YUMP-PLAY.md §3.1).
// Sumar un juego futuro es sumar una entrada acá: la portada no se rehace.
// Cada juego tiene su propia entrada, instrucciones, recorrido, puntuación,
// ranking y premio; el área comparte sólo la identidad, las cuentas y los grupos.
//
// Este módulo no decide si el área está habilitada en Producción: eso es una
// decisión pendiente (E-07 en docs/YUMP-PLAY.md) y va a vivir en la base.

/** Nombre público de la sección (decisión del dueño, 21/11/2026). */
export const NOMBRE_AREA = "Yump Play";

/** Bajada del acceso del Home y de la portada (acordada). */
export const BAJADA_AREA = "Trivias, desafíos y mucho más para poner a prueba tu lado cinéfilo.";

/** Anfitrión del área. Se mantiene aunque el área ya no lleve su nombre. */
export const ANFITRION = "Don Tito";

/** Identificador estable de un juego: se usa en rutas, tablas y premios. */
export type IdJuego = "trivia" | "mundialito";

export interface Juego {
  id: IdJuego;
  nombre: string;
  /** Una línea para la tarjeta de la portada. */
  descripcion: string;
  /** Ruta interna fija (el export de Capacitor no enumera parámetros). */
  ruta: string;
  /** Si no está disponible, la portada no lo muestra. Nunca «próximamente». */
  disponible: boolean;
  /** Premio propio del juego, si tiene. No se comparte con otros juegos. */
  premio: string | null;
  /** Arte del juego (3:1), para la portada y la tarjeta de «Mi vitrina». */
  imagen: string;
  /** Interruptor PÚBLICO propio en la base (clave de `juegos_estado()`): sin él encendido, la
   *  portada no lo lista. Mundialito nace apagado (migración 034). */
  interruptor?: "mundialito";
}

export const JUEGOS: readonly Juego[] = [
  {
    id: "trivia",
    nombre: "Trivia Yump",
    descripcion: "Cinco preguntas de cine y series. Una tanda nueva cada día.",
    ruta: "/jugar/trivia",
    disponible: true,
    premio: "Don Tito de Oro",
    imagen: "/juegos/trivia/hero-trivia-v2-800.webp",
  },
  {
    // Ganan las películas y series: sin premio para las personas (reglas del 13/12/2026).
    id: "mundialito",
    nombre: "Mundialito Yump",
    descripcion: "Elegí tus favoritas. Llevá tu película o serie hasta la final.",
    ruta: "/jugar/mundialito",
    disponible: true,
    premio: null,
    imagen: "/juegos/mundialito/hero-mundialito-800.webp",
    interruptor: "mundialito",
  },
];

/** Lo que muestra la portada: los disponibles, en el orden del catálogo. */
export function juegosDisponibles(catalogo: readonly Juego[] = JUEGOS, encendidos: Partial<Record<NonNullable<Juego["interruptor"]>, boolean>> = {}): Juego[] {
  return catalogo.filter((j) => j.disponible && (!j.interruptor || encendidos[j.interruptor] === true));
}

export function juegoPorId(id: string, catalogo: readonly Juego[] = JUEGOS): Juego | null {
  return catalogo.find((j) => j.id === id) ?? null;
}
