// «Yump Play» · Trivia diaria: reglas PURAS del panel editorial (sin red, sin
// Supabase). Las comparten el panel (cliente), las API (servidor) y los tests.
//
// Lo que está acá es lo ACORDADO por el dueño (docs/YUMP-PLAY.md §3.2 y §3.8):
// 5 preguntas por tanda, 4 opciones, una sola correcta, explicación y vínculo
// opcional con fichas. Lo que todavía no está decidido entra como PARÁMETRO
// (`ReglasEditoriales`) con la recomendación como valor por defecto, para no
// fijar en código una decisión pendiente (E-01 y E-02 del documento).
//
// La base va a repetir estas reglas (CHECK y la función que programa una
// tanda): acá están para dar un error que se entiende y para que el panel
// deshabilite «Programar» mientras falte algo. La base es la última palabra.

import { normalizarTexto, urlFuenteValida } from "../curiosidades-nucleo.ts";

export const PREGUNTAS_POR_TANDA = 5;
export const OPCIONES_POR_PREGUNTA = 4;

export const LIMITES_TRIVIA = {
  texto: 220,
  opcion: 90,
  explicacion: 400,
  fuenteNombre: 120,
  fuenteUrl: 500,
  titulos: 4,
} as const;

export type TipoTitulo = "movie" | "tv";

export interface OpcionPregunta {
  /**
   * Identificador OPACO y aleatorio, nunca la posición ni una letra: las
   * opciones se mezclan por partida (D-07) y un id «a» que casi siempre es la
   * correcta delataría la respuesta en el payload.
   */
  id: string;
  texto: string;
}

export interface TituloVinculado {
  tipo: TipoTitulo;
  tmdbId: number;
  /** Para el enlace «Ver ficha de …» del resultado; se guarda al vincular. */
  nombre?: string;
  anio?: number | null;
}

/** Lo que el panel edita. El borrador puede estar incompleto. */
export interface CamposPregunta {
  texto: string;
  opciones: OpcionPregunta[];
  correctaId: string;
  explicacion: string;
  fuenteNombre: string;
  fuenteUrl: string;
  titulos: TituloVinculado[];
}

/** Reglas editoriales parametrizadas. */
export interface ReglasEditoriales {
  /** E-01: ¿cada pregunta necesita una fuente (nombre o URL)? */
  fuenteObligatoria: boolean;
  /**
   * E-02: días que tienen que pasar desde la última publicación para volver a
   * usar una pregunta en una tanda diaria. `null` = nunca se reutiliza.
   */
  ventanaReusoDias: number | null;
}

/** Decididas por el dueño (docs/YUMP-PLAY.md §15): E-01 la fuente es OPCIONAL
 *  (si hay URL, se valida igual); E-02 una pregunta vuelve a usarse recién 180 días
 *  después de su última publicación, por selección editorial explícita. */
export const REGLAS_APROBADAS: ReglasEditoriales = {
  fuenteObligatoria: false,
  ventanaReusoDias: 180,
};
/** Nombre anterior, conservado para no romper importaciones. */
export const REGLAS_RECOMENDADAS = REGLAS_APROBADAS;

export type ErroresPregunta = Partial<Record<
  "texto" | "opciones" | "correcta" | "explicacion" | "fuenteNombre" | "fuenteUrl" | "titulos",
  string
>>;

const RE_ID_OPCION = /^[a-z0-9]{8,16}$/;
const ALFABETO_ID = "abcdefghijklmnopqrstuvwxyz0123456789";

/** Id aleatorio para una opción nueva (10 caracteres). */
export function nuevoIdOpcion(aleatorio: (n: number) => Uint8Array = bytesAleatorios): string {
  const b = aleatorio(10);
  let s = "";
  for (let i = 0; i < 10; i++) s += ALFABETO_ID[b[i] % ALFABETO_ID.length];
  return s;
}

function bytesAleatorios(n: number): Uint8Array {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

const linea = (s: unknown) => normalizarTexto(s).replace(/\s*\n+\s*/g, " ").replace(/ {2,}/g, " ");

/** Normaliza lo que llega del panel o de la API a una forma estable. */
export function normalizarPregunta(c: Partial<Record<keyof CamposPregunta, unknown>>): CamposPregunta {
  const opciones = Array.isArray(c.opciones) ? c.opciones : [];
  const titulos = Array.isArray(c.titulos) ? c.titulos : [];
  return {
    texto: linea(c.texto),
    opciones: opciones.map((o) => ({
      id: typeof o?.id === "string" ? o.id.trim() : "",
      texto: linea(o?.texto),
    })),
    correctaId: typeof c.correctaId === "string" ? c.correctaId.trim() : "",
    explicacion: normalizarTexto(c.explicacion),
    fuenteNombre: linea(c.fuenteNombre),
    fuenteUrl: linea(c.fuenteUrl),
    titulos: titulos.map((t) => {
      const v: TituloVinculado = {
        tipo: t?.tipo === "tv" ? "tv" : t?.tipo === "movie" ? "movie" : ("" as TipoTitulo),
        tmdbId: Number(t?.tmdbId),
      };
      const nombre = linea(t?.nombre).slice(0, 120);
      if (nombre) v.nombre = nombre;
      const anio = Number(t?.anio);
      if (Number.isInteger(anio) && anio > 1800 && anio < 2200) v.anio = anio;
      return v;
    }),
  };
}

/** Para comparar opciones: sin mayúsculas, tildes ni espacios de más. */
export function claveComparacion(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Errores de forma que impiden GUARDAR un borrador (largos, ids, tipos). */
export function validarBorradorPregunta(c: CamposPregunta): ErroresPregunta {
  const e: ErroresPregunta = {};
  if (c.texto.length > LIMITES_TRIVIA.texto) e.texto = `Máximo ${LIMITES_TRIVIA.texto} caracteres.`;
  if (c.opciones.length > OPCIONES_POR_PREGUNTA) e.opciones = `Son ${OPCIONES_POR_PREGUNTA} opciones.`;
  else if (c.opciones.some((o) => o.texto.length > LIMITES_TRIVIA.opcion)) {
    e.opciones = `Cada opción tiene un máximo de ${LIMITES_TRIVIA.opcion} caracteres.`;
  } else if (c.opciones.some((o) => !RE_ID_OPCION.test(o.id))) {
    e.opciones = "Hay una opción con un identificador inválido.";
  } else if (new Set(c.opciones.map((o) => o.id)).size !== c.opciones.length) {
    e.opciones = "Hay dos opciones con el mismo identificador.";
  }
  if (c.correctaId && !c.opciones.some((o) => o.id === c.correctaId)) {
    e.correcta = "La respuesta correcta tiene que ser una de las opciones.";
  }
  if (c.explicacion.length > LIMITES_TRIVIA.explicacion) e.explicacion = `Máximo ${LIMITES_TRIVIA.explicacion} caracteres.`;
  if (c.fuenteNombre.length > LIMITES_TRIVIA.fuenteNombre) e.fuenteNombre = `Máximo ${LIMITES_TRIVIA.fuenteNombre} caracteres.`;
  if (c.fuenteUrl.length > LIMITES_TRIVIA.fuenteUrl) e.fuenteUrl = `Máximo ${LIMITES_TRIVIA.fuenteUrl} caracteres.`;
  else if (c.fuenteUrl && !urlFuenteValida(c.fuenteUrl)) {
    e.fuenteUrl = "La URL tiene que empezar con http:// o https:// y apuntar a un sitio público.";
  }
  if (c.titulos.length > LIMITES_TRIVIA.titulos) e.titulos = `Hasta ${LIMITES_TRIVIA.titulos} títulos.`;
  else if (c.titulos.some((t) => (t.tipo !== "movie" && t.tipo !== "tv") || !Number.isInteger(t.tmdbId) || t.tmdbId <= 0)) {
    e.titulos = "Hay un título vinculado inválido.";
  } else if (new Set(c.titulos.map((t) => `${t.tipo}:${t.tmdbId}`)).size !== c.titulos.length) {
    e.titulos = "Hay un título vinculado dos veces.";
  }
  return e;
}

/** Errores que impiden marcar la pregunta como LISTA para usar en una tanda. */
export function validarPreguntaLista(c: CamposPregunta, reglas: ReglasEditoriales = REGLAS_RECOMENDADAS): ErroresPregunta {
  const e = validarBorradorPregunta(c);
  if (!e.texto && !c.texto) e.texto = "Escribí la pregunta.";
  if (!e.opciones) {
    if (c.opciones.length !== OPCIONES_POR_PREGUNTA || c.opciones.some((o) => !o.texto)) {
      e.opciones = `Completá las ${OPCIONES_POR_PREGUNTA} opciones.`;
    } else if (new Set(c.opciones.map((o) => claveComparacion(o.texto))).size !== OPCIONES_POR_PREGUNTA) {
      e.opciones = "Hay dos opciones iguales.";
    }
  }
  if (!e.correcta && !c.correctaId) e.correcta = "Marcá la respuesta correcta.";
  if (!e.explicacion && !c.explicacion) e.explicacion = "Escribí la explicación breve que se ve en el resultado.";
  if (reglas.fuenteObligatoria && !e.fuenteNombre && !e.fuenteUrl && !c.fuenteNombre && !c.fuenteUrl) {
    e.fuenteNombre = "Indicá la fuente (nombre o URL).";
  }
  return e;
}

export const hayErrores = (e: object) => Object.keys(e).length > 0;

// ---------------------------------------------------------------------------
// Tanda del día
// ---------------------------------------------------------------------------

export interface PreguntaEnTanda {
  id: string;
  campos: CamposPregunta;
  /** Fechas (YYYY-MM-DD, día argentino) de OTRAS tandas programadas o publicadas que la usan. */
  usadaEn: string[];
}

export interface TandaParaProgramar {
  /** Día argentino del desafío, YYYY-MM-DD. */
  fecha: string;
  preguntas: PreguntaEnTanda[];
  revisada: boolean;
}

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Días entre dos fechas YYYY-MM-DD (b − a), sin zonas horarias de por medio. */
export function diasEntre(a: string, b: string): number {
  const ms = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10))
    - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  return Math.round(ms / 86_400_000);
}

/**
 * Lo que impide PROGRAMAR una tanda. `hoy` es el día argentino (`hoyAR()`):
 * no se programa el día en curso ni uno pasado, porque desde las 00:00 la
 * tanda ya está a la vista (regla de publicación pendiente, E-04).
 */
export function validarTanda(t: TandaParaProgramar, hoy: string, reglas: ReglasEditoriales = REGLAS_RECOMENDADAS): string[] {
  const e: string[] = [];
  if (!RE_FECHA.test(t.fecha)) e.push("La fecha es inválida.");
  else if (diasEntre(hoy, t.fecha) < 1) e.push("Sólo se programan días futuros.");
  if (t.preguntas.length !== PREGUNTAS_POR_TANDA) e.push(`La tanda lleva exactamente ${PREGUNTAS_POR_TANDA} preguntas.`);
  if (new Set(t.preguntas.map((p) => p.id)).size !== t.preguntas.length) e.push("Hay una pregunta repetida en la tanda.");
  t.preguntas.forEach((p, i) => {
    if (hayErrores(validarPreguntaLista(p.campos, reglas))) e.push(`La pregunta ${i + 1} no está lista.`);
    const otras = p.usadaEn.filter((f) => f !== t.fecha);
    if (reglas.ventanaReusoDias === null) {
      if (otras.length) e.push(`La pregunta ${i + 1} ya se usó en la tanda del ${otras[0]}.`);
    } else if (RE_FECHA.test(t.fecha)) {
      const cerca = otras.find((f) => Math.abs(diasEntre(f, t.fecha)) < reglas.ventanaReusoDias!);
      if (cerca) e.push(`La pregunta ${i + 1} se usó el ${cerca}, hace menos de ${reglas.ventanaReusoDias} días.`);
    }
  });
  if (!t.revisada) e.push("Falta marcar la tanda como revisada.");
  return e;
}

/** Días SIN tanda programada entre `desde` y `hasta` inclusive (calendario del panel). */
export function diasSinTanda(desde: string, hasta: string, fechasConTanda: Iterable<string>): string[] {
  const con = new Set(fechasConTanda);
  const out: string[] = [];
  const n = diasEntre(desde, hasta);
  for (let i = 0; i <= n; i++) {
    const d = new Date(Date.UTC(+desde.slice(0, 4), +desde.slice(5, 7) - 1, +desde.slice(8, 10) + i));
    const f = d.toISOString().slice(0, 10); // aritmética de calendario pura, no «qué día es hoy»
    if (!con.has(f)) out.push(f);
  }
  return out;
}
