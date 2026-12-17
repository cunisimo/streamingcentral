// «Mundialito Yump» · reglas PURAS del panel editorial (`/admin/mundialito`): calendario de las
// rondas, qué falta para programar, intercambio y mezcla del cuadro. Apto para el cliente.
// Circuito APROBADO por el dueño el 13/12/2026 (docs/yump-play/MUNDIALITO.md §6). La base vuelve
// a validar todo al guardar y al programar.
import { RONDAS, fechaHora } from "./nucleo.ts";

export const PASOS = ["Datos y portada", "Participantes", "Octavos", "Vista previa", "Programar"] as const;
export type Paso = 0 | 1 | 2 | 3 | 4;

const HORA = 3600_000;
export const DURACION_RONDA_H = 48;
/** Argentina no tiene horario de verano: siempre UTC−3. */
export const HUSO_AR = "-03:00";

/** `datetime-local` (hora de Argentina) → ISO con huso. "" si está vacío o es inválido. */
export function inicioIso(v: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return "";
  const iso = `${v}:00${HUSO_AR}`;
  return Number.isNaN(Date.parse(iso)) ? "" : iso;
}
/** ISO → valor de `datetime-local` en hora de Argentina. */
export function localAR(iso: string | number): string {
  const d = new Date((typeof iso === "number" ? iso : Date.parse(iso)) - 3 * HORA);
  return d.toISOString().slice(0, 16);
}
/** Mañana a una hora redonda, en hora de Argentina (valor inicial del selector). */
export const mananaA = (h: number, ahora = Date.now()) => `${localAR(ahora + 24 * HORA).slice(0, 10)}T${String(h).padStart(2, "0")}:00`;

export interface TramoCalendario { ronda: string; abre: string; cierra: string }
/** Las cuatro rondas de 48 h y el cierre del mundial, desde el comienzo. */
export function calendario(inicio: string): { rondas: TramoCalendario[]; cierre: string } | null {
  const t0 = Date.parse(inicio);
  if (Number.isNaN(t0)) return null;
  const en = (h: number) => new Date(t0 + h * HORA).toISOString();
  const rondas = RONDAS.map((ronda, i) => ({ ronda, abre: en(i * DURACION_RONDA_H), cierra: en((i + 1) * DURACION_RONDA_H) }));
  return { rondas, cierre: rondas[3].cierra };
}
export const textoTramo = (t: TramoCalendario) => `${fechaHora(t.abre)} → ${fechaHora(t.cierra)}`;

export interface ParticipanteBorrador { tipo: "movie" | "tv"; tmdb_id: number; titulo: string; anio: number | null; poster: string | null; fondo?: string | null }
export interface DatosBorrador { nombre: string; tema: string; bajada: string; portada: string | null; titulos: ParticipanteBorrador[] }
export interface Falta { paso: Paso; texto: string }

/** Lo que impide programar, con el paso donde se arregla. Vacío = se puede programar. */
export function faltantes(b: DatosBorrador, o: { sucio: boolean; inicio: string; ahora?: number }): Falta[] {
  const f: Falta[] = [];
  const ahora = o.ahora ?? Date.now();
  if (b.nombre.trim().length < 3) f.push({ paso: 0, texto: "Falta el nombre (de 3 a 60 caracteres)." });
  if (!b.tema.trim()) f.push({ paso: 0, texto: "Falta la temática." });
  const n = b.titulos.length;
  if (n < 16) f.push({ paso: 1, texto: n === 15 ? "Falta 1 participante." : `Faltan ${16 - n} participantes.` });
  const iso = inicioIso(o.inicio);
  if (!iso) f.push({ paso: 4, texto: "Falta la fecha y hora de inicio." });
  else if (Date.parse(iso) <= ahora) f.push({ paso: 4, texto: "La fecha de inicio ya pasó." });
  else if (Date.parse(iso) > ahora + 180 * 24 * HORA) f.push({ paso: 4, texto: "El inicio no puede estar a más de 180 días." });
  if (o.sucio) f.push({ paso: 4, texto: "Hay cambios sin guardar." });
  return f;
}
/** Avisos que NO impiden programar. */
export function avisos(b: DatosBorrador): string[] {
  const r: string[] = [];
  if (!b.bajada.trim()) r.push("Sin descripción breve (es opcional).");
  if (!b.portada) r.push("Portada: mosaico con los primeros pósters (la opción predeterminada).");
  return r;
}

/** ¿El paso tiene todo lo suyo? (marca del paso en el panel). */
export function pasoListo(p: Paso, b: DatosBorrador): boolean {
  if (p === 0) return b.nombre.trim().length >= 3 && !!b.tema.trim();
  if (p === 1 || p === 2) return b.titulos.length === 16;
  return false;
}

export function intercambiar<T>(a: readonly T[], i: number, j: number): T[] {
  if (i === j || i < 0 || j < 0 || i >= a.length || j >= a.length) return [...a];
  const r = [...a];
  [r[i], r[j]] = [r[j], r[i]];
  return r;
}
/** Fisher-Yates. `azar` inyectable para probarlo. */
export function mezclar<T>(a: readonly T[], azar: () => number = Math.random): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
export const mismoTitulo = (x: { tipo: string; tmdb_id: number }, y: { tipo: string; tmdb_id: number }) => x.tipo === y.tipo && x.tmdb_id === y.tmdb_id;

/** Grupo de la lista del panel. */
export type Grupo = "borradores" | "programados" | "en_curso" | "terminados" | "cancelados" | "retirados";
export const GRUPOS: { id: Grupo; texto: string }[] = [
  { id: "borradores", texto: "Borradores" }, { id: "programados", texto: "Programados" }, { id: "en_curso", texto: "En curso" },
  { id: "terminados", texto: "Terminados" }, { id: "cancelados", texto: "Cancelados" }, { id: "retirados", texto: "Retirados" },
];
/** Un retirado de la vista pública va a «Retirados», sea terminado o cancelado. */
export function grupoDe(fase: "borrador" | "programado" | "en_juego" | "terminado" | "cancelado", oculto = false): Grupo {
  if (oculto) return "retirados";
  return ({ borrador: "borradores", programado: "programados", en_juego: "en_curso", terminado: "terminados", cancelado: "cancelados" } as const)[fase];
}

/** Acciones de administración que admite cada estado (la base vuelve a decidir). */
export interface Acciones { editar: boolean; programar: boolean; desprogramar: boolean; cancelar: boolean; retirar: boolean; restaurar: boolean; duplicar: boolean; borrar: boolean }
export function accionesDe(fase: "borrador" | "programado" | "en_juego" | "terminado" | "cancelado", oculto: boolean): Acciones {
  return {
    editar: fase === "borrador", programar: fase === "borrador", borrar: fase === "borrador",
    desprogramar: fase === "programado",
    cancelar: fase === "programado" || fase === "en_juego",
    retirar: !oculto && (fase === "terminado" || fase === "cancelado"),
    restaurar: oculto,
    duplicar: true,
  };
}
export const MOTIVO_MIN = 3, MOTIVO_MAX = 200;
export const motivoValido = (m: string) => { const n = m.trim().replace(/\s+/g, " ").length; return n >= MOTIVO_MIN && n <= MOTIVO_MAX; };
