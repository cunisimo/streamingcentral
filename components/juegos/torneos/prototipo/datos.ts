// «Yump Play» · etapa 3 · DATOS FICTICIOS del prototipo de torneos privados.
// No sale de la base ni escribe en ella. Nombres inventados (los mismos del
// recorrido local de la etapa 2) y avatares del catálogo propio de Yump.
// La fecha del prototipo está FIJA para que los estados se puedan revisar
// siempre igual: jueves 26/11/2026, 18:30 (hora argentina).
//
// Cada torneo es independiente: tiene sus participantes, su enlace, su
// administración y su campeón. No hay grupos.
import type { Duracion, EstadoTorneo, JuegoTorneo, Periodo, TotalJugador } from "@/lib/torneos/torneo-nucleo";

export const HOY = "2026-11-26";
export const AHORA = "2026-11-26T18:30";

export interface Persona { id: string; nombre: string; avatar: string; yo?: boolean }
export interface TorneoProto {
  id: string;
  juego: JuegoTorneo;
  nombre: string;
  duracion: Duracion;
  periodo: Periodo;
  estado: EstadoTorneo;
  organizador: Persona;
  token: string;
  inscripcionAbierta: boolean;
  /** Participantes con sus totales del período (organizador incluido). */
  totales: TotalJugador[];
  bloqueados: Persona[];
}

const P = (id: string, nombre: string, avatar: string, extra: Partial<Persona> = {}): Persona => ({ id, nombre, avatar, ...extra });
export const YO = P("yo", "Alex M.", "dontito", { yo: true });
const MARTINA = P("martina", "Martina R.", "fini");
const LUCHO = P("lucho", "Lucho", "rico");
const CAMI = P("cami", "Cami Cinéfila", "claqueta");
const FEDE = P("fede", "Fede", "astronauta");
const SOL = P("sol", "Sol", "lola");
const NICO = P("nico", "Nico", "bot");
const VALE = P("vale", "Vale", "witch");
const TOMI = P("tomi", "Tomi", "monster");
const JULI = P("juli", "Juli", "cat");
const PILI = P("pili", "Pili", "jipi");
const BRUNO = P("bruno", "Bruno", "tv");
const ROCIO = P("rocio", "Rocío", "coco");
const DIEGO = P("diego", "Diego", "pocho");

const t = (i: Persona, aciertos: number, decimas: number, partidas: number): TotalJugador =>
  ({ id: i.id, nombre: i.nombre, avatar: i.avatar, aciertos, decimas, partidas, yo: i.yo });

export const TORNEOS: TorneoProto[] = [
  {
    id: "semana-cine", juego: "trivia", nombre: "Semana de cine", duracion: "semana",
    periodo: { inicio: "2026-11-23", fin: "2026-11-29", dias: 7 }, estado: "activo",
    organizador: YO, token: "Hk2v9QpLx7cT", inscripcionAbierta: true,
    totales: [t(MARTINA, 18, 1789, 4), t(YO, 17, 1924, 4), t(LUCHO, 17, 2011, 4), t(CAMI, 15, 1702, 3), t(FEDE, 13, 2230, 4),
      t(SOL, 12, 1555, 3), t(NICO, 9, 1320, 2), t(VALE, 4, 611, 1), t(TOMI, 0, 0, 0)],
    bloqueados: [P("ex", "Gonza", "reproductor")],
  },
  {
    id: "diciembre-series", juego: "trivia", nombre: "Diciembre de series", duracion: "mes",
    periodo: { inicio: "2026-12-01", fin: "2026-12-31", dias: 31 }, estado: "pendiente",
    organizador: YO, token: "Zr8mW1yQe4Ka", inscripcionAbierta: true,
    totales: [t(YO, 0, 0, 0), t(JULI, 0, 0, 0), t(PILI, 0, 0, 0), t(BRUNO, 0, 0, 0)],
    bloqueados: [],
  },
  {
    id: "maraton", juego: "trivia", nombre: "Maratón de noviembre", duracion: "quincena",
    periodo: { inicio: "2026-11-20", fin: "2026-12-04", dias: 15 }, estado: "activo",
    organizador: MARTINA, token: "Cv6tH3mZq9Lr", inscripcionAbierta: true,
    totales: [t(MARTINA, 25, 2410, 6), t(LUCHO, 22, 2650, 6), t(CAMI, 19, 1980, 5), t(SOL, 17, 2101, 5), t(YO, 16, 1632, 4),
      t(FEDE, 15, 2470, 6), t(NICO, 12, 1301, 3), t(PILI, 11, 1720, 4), t(VALE, 8, 990, 2), t(JULI, 6, 1102, 3), t(TOMI, 0, 0, 0), t(BRUNO, 0, 0, 0)],
    bloqueados: [],
  },
  {
    id: "quincena-estrenos", juego: "trivia", nombre: "Quincena de estrenos", duracion: "quincena",
    periodo: { inicio: "2026-11-11", fin: "2026-11-25", dias: 15 }, estado: "en_revision",
    organizador: DIEGO, token: "Pq5nB7uJd2Ws", inscripcionAbierta: false,
    totales: [t(ROCIO, 58, 6120, 14), t(YO, 58, 6377, 15), t(DIEGO, 55, 5893, 15), t(BRUNO, 51, 7012, 15), t(NICO, 47, 4480, 11),
      t(FEDE, 44, 6630, 15), t(CAMI, 41, 4102, 10), t(TOMI, 33, 3910, 9), t(PILI, 30, 5120, 13), t(JULI, 21, 2511, 6),
      t(LUCHO, 12, 1405, 4), t(SOL, 5, 702, 2), t(VALE, 0, 0, 0), t(MARTINA, 0, 0, 0)],
    bloqueados: [],
  },
  {
    id: "semana-terror", juego: "trivia", nombre: "Semana de terror", duracion: "semana",
    periodo: { inicio: "2026-11-02", fin: "2026-11-08", dias: 7 }, estado: "terminado",
    organizador: YO, token: "Tr3eK8wLm5Qa", inscripcionAbierta: false,
    totales: [t(MARTINA, 23, 3012, 7), t(LUCHO, 22, 2788, 7), t(YO, 22, 2950, 7), t(CAMI, 20, 2401, 6), t(SOL, 17, 2650, 6),
      t(FEDE, 15, 3100, 7), t(NICO, 11, 1688, 4), t(VALE, 0, 0, 0), t(TOMI, 0, 0, 0)],
    bloqueados: [],
  },
  {
    id: "octubre-fondo", juego: "trivia", nombre: "Octubre a fondo", duracion: "mes",
    periodo: { inicio: "2026-10-01", fin: "2026-10-31", dias: 31 }, estado: "terminado",
    organizador: SOL, token: "Oc1tB4fNd6Ze", inscripcionAbierta: false,
    totales: [t(LUCHO, 101, 12044, 29), t(SOL, 101, 12044, 28), t(YO, 97, 11590, 30), t(MARTINA, 95, 10302, 27), t(CAMI, 80, 9877, 24)],
    bloqueados: [],
  },
  {
    id: "prueba-sept", juego: "trivia", nombre: "Prueba de septiembre", duracion: "semana",
    periodo: { inicio: "2026-09-21", fin: "2026-09-27", dias: 7 }, estado: "terminado",
    organizador: YO, token: "Ps9eR2hJk7Vb", inscripcionAbierta: false,
    totales: [t(YO, 19, 2420, 6), t(MARTINA, 0, 0, 0), t(LUCHO, 0, 0, 0)],
    bloqueados: [],
  },
];

/** El torneo de la invitación que recibe «vos» (todavía no participás). */
export const ID_INVITACION = "maraton";

/** Tus partidas de la trivia diaria en las fechas del torneo invitado (las mismas del
 *  ranking general: no se juegan de nuevo ni se copian). */
export const MIAS_INVITACION: { fecha: string; aciertos: number | null; decimas: number | null }[] = [
  { fecha: "2026-11-20", aciertos: 4, decimas: 384 },
  { fecha: "2026-11-21", aciertos: null, decimas: null },
  { fecha: "2026-11-22", aciertos: 3, decimas: 510 },
  { fecha: "2026-11-23", aciertos: 5, decimas: 297 },
  { fecha: "2026-11-24", aciertos: null, decimas: null },
  { fecha: "2026-11-25", aciertos: 4, decimas: 441 },
];

export function torneo(id: string): TorneoProto {
  return TORNEOS.find((x) => x.id === id) ?? TORNEOS[0];
}
/** Participantes sin «vos» cuando todavía no entraste (la invitación). */
export function sinMi(x: TorneoProto): TorneoProto {
  return { ...x, totales: x.totales.filter((j) => !j.yo) };
}
export const TORNEO_POR_ESTADO: Record<EstadoTorneo, string> = {
  pendiente: "diciembre-series", activo: "semana-cine", en_revision: "quincena-estrenos", terminado: "semana-terror",
};
