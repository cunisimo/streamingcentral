export type MediaType = "movie" | "tv";

// Códigos internos de plataforma (los que usa la UI para logos).
export type PlatformCode =
  | "n" | "d" | "m" | "p" | "pp" | "at" | "mb" | "cr" | "sp" | "vx"
  | "mv" | "cv" | "dg" | "un" | "ok";

// Título tal como lo consume la UI (shape estable, igual al del prototipo).
export interface UITitle {
  id: number;
  type: MediaType;
  title: string;
  year: number | null;
  runtime: string | null;
  poster: string | null; // URL completa o null
  country: string | null; // ISO 3166-1 (US, KR, ...)
  genres: string[]; // slugs de la UI
  platforms: PlatformCode[]; // dónde está disponible (AR)
  tmdb: number | null; // puntaje TMDB (para cards)
  hasEditorial: boolean;
  votes?: number; // cantidad de "me gusta" (solo en "Lo más votados")
}

export interface EditorialReview {
  texto: string;
  rating: number | null;
  fecha: string;
}

export interface UICastMember {
  id: number;
  name: string;
  character: string | null;
  profile: string | null; // URL de la foto (w185) o null
}

export interface UITitleDetail extends UITitle {
  // Etapa 3.a (#19): qué contenido OPCIONAL de la ficha faltó porque TMDB falló
  // (429, 5xx, timeout). Aditivo: sólo viaja cuando algo falló, así que con
  // TMDB sano el JSON no cambia y un cliente viejo lo ignora. El dato
  // principal (el detalle) no se degrada: si falla, la ruta responde 503/404.
  degradacion?: { proveedores?: boolean; relacionados?: number; trailer?: boolean };
  // ISO YYYY-MM-DD. Lo necesita "Recordarme": la ficha tiene que saber si el
  // título todavía no salió. `year` no alcanza — un estreno de diciembre y uno
  // de enero del mismo año son casos distintos.
  releaseDate: string | null;
  // Solo series: fecha del próximo episodio, si la serie sigue en emisión. En
  // series `releaseDate` es el estreno original y no sirve para "Recordarme".
  nextAirDate: string | null;
  // Estreno DIGITAL en Argentina (tipo 4 de TMDB). Solo películas; null cuando
  // TMDB no lo tiene, que es lo habitual. Hoy se usa únicamente para NO ofrecer
  // "Recordarme" cuando falta: sin este dato la fecha que tenemos es la de cine
  // y el recordatorio puede errarle por meses (issue #5).
  digitalAR: string | null;
  age: string;
  backdrop: string | null;
  synopsis: string;
  cast: UICastMember[];
  directors: string[];
  composers: string[];
  seasons: number | null;
  episodes: number | null;
  links: Partial<Record<PlatformCode, string>>; // por plataforma (todos apuntan al watch link del título)
  watchLink: string | null; // link título-específico de TMDB (agregador AR)
  trailerKey: string | null; // key de YouTube del mejor trailer, o null
  related: UITitle[];
  editorial: EditorialReview | null;

  // --- Ayudas para encontrar el título EN la plataforma ----------------------
  // Medido: el nombre que la app muestra no siempre es el que encuentra la
  // película en el buscador de la plataforma. Caso testigo, movie:12535 en
  // Disney+: ni "Máxima ansiedad" (es-ES), ni "Angustias del Doctor Mel Brooks"
  // (es-MX), ni el alternativo argentino de TMDB, NI SIQUIERA el nombre que
  // Disney+ muestra devuelven nada. Lo único que la encuentra es "High Anxiety".
  //
  // Todo esto se resuelve EN EL SERVIDOR (lib/consultas-verificadas.ts): el
  // componente recibe lo que tiene que pintar y no decide nada.

  /** Título original. Solo viaja si difiere del que se muestra. */
  originalTitle?: string;
  /** Consultas verificadas, una por plataforma. Ausente si no hay ninguna. */
  ayudas?: AyudaBusqueda[];
  /** Respaldo genérico. UNA sola vez para toda la ficha, nunca por plataforma. */
  ayudaOriginal?: string;
}

/** Qué escribir en el buscador de UNA plataforma para encontrar este título. */
export interface AyudaBusqueda {
  plataforma: PlatformCode;
  consulta: string;
}

export interface UIPerson {
  id: number;
  name: string;
  profile: string | null;
  knownFor: string[];
  department?: string; // known_for_department de TMDB: "Acting" | "Directing" | …
}

// Una obra de la filmografía de una persona: DATOS BÁSICOS, sin disponibilidad.
// Salen de `combined_credits` sin ninguna llamada por título; la disponibilidad
// viaja aparte (`FilmografiaPersona.disponibilidad`) y sólo para lo visible.
export interface ObraPersona extends Omit<UITitle, "platforms" | "runtime" | "votes"> {
  fecha: string | null; // YYYY-MM-DD de estreno (o primera emisión), o null
  votos: number; // vote_count de TMDB
  // Dirección: todos sus trabajos de equipo en la obra (Director primero).
  // Actuación: todos sus personajes (voz y "uncredited" incluidos).
  roles: string[];
}

// GET /api/person/[id]?filmografia=v2 — contrato v2 (web y AAB desde el
// issue #25). Ver lib/filmografia-bloques.ts.
// v3 (`filmografia=v3`, CP2D) suma «Música»: `musica`, `inicial.musica` y
// "musica" en `secciones`. v2 NUNCA trae esos campos (AAB instalados).
export interface FilmografiaPersona {
  person: UIPerson;
  secciones: ("direccion" | "actuacion" | "musica")[]; // orden de las no vacías
  direccion: ObraPersona[]; // TODAS, fecha descendente
  actuacion: ObraPersona[];
  musica?: ObraPersona[]; // sólo v3
  inicial: { direccion: number; actuacion: number; musica?: number }; // cuántas se ven al abrir
  disponibilidad: Record<string, PlatformCode[]>; // `tipo:id` del bloque inicial
  sinDisponibilidad: string[]; // del bloque inicial, consulta fallida ("no sé")
}

// GET /api/person/[id]?providers=… SIN `filmografia=v2` — contrato v1, el de
// los bundles Android instalados antes del issue #25: hasta 40 obras evaluadas
// (las mismas que antes, por votos) con los roles ya reparados. `titles` es lo
// disponible en tus plataformas; `hidden`, lo evaluado que no.
export interface FilmografiaLegado {
  person: UIPerson;
  titles: UITitle[];
  hidden: number;
}

// GET /api/person/[id]?filmografia=v2&items=movie:1,tv:2 (máx. 24) — "Ver más".
export interface DisponibilidadObras {
  disponibilidad: Record<string, PlatformCode[]>;
  sinDisponibilidad: string[];
}

// Estreno de la Agenda (upcoming). Shape que consume el read path desde Supabase.
// Para movies los campos de TV van en null. `releaseDate` es ISO YYYY-MM-DD
// (movie: estreno; tv: air_date del próximo episodio).
export interface UIUpcoming {
  id: number; // tmdb_id
  type: MediaType;
  title: string;
  poster: string | null;
  backdrop: string | null;
  overview: string;
  releaseDate: string;
  genres: string[]; // slugs de la UI
  platforms: PlatformCode[]; // códigos internos mapeados (los que tienen logo)
  popularity: number | null;
  voteAverage: number | null;
  seasonNumber: number | null;
  episodeNumber: number | null;
  episodeName: string | null;
  isSeasonPremiere: boolean | null;
  // Idioma original de TMDB ("ja", "en", "ko"…). Lo usa la clasificación de anime
  // de `lib/proximamente.ts`, que es su único consumidor.
  //
  // Es `null` mientras la columna esté vacía —entre la migración y la primera
  // corrida del sync—, y eso NO rompe nada: sin idioma, un título sólo se cuenta
  // como anime si está en Crunchyroll. Ver el comentario de `esAnime`.
  originalLanguage: string | null;
}

// Por qué una lista del recomendador vino vacía. Existe porque el mensaje al
// usuario no puede ser el mismo en los tres casos: "Nada en tus plataformas,
// activá alguna" le pide que arregle algo que a veces no es suyo.
//  - "sin-plataformas": la consulta llegó sin ninguna plataforma. Ahí sí
//                       corresponde pedirle que active una.
//                       NO es alcanzable desde la interfaz: `PlatformsContext`
//                       nunca deja la lista vacía (destildar todo cae a
//                       DEFAULT_PLATFORMS). Sí lo es desde `/api/recomendaciones`
//                       sin `?providers=`, que es una ruta HTTP pública, y se
//                       queda por eso: sin este caso esa llamada devolvería
//                       "sin-catalogo" —"se rompió de nuestro lado"— cuando lo
//                       que pasó es que no le dijeron con qué filtrar. Un motivo
//                       equivocado es peor que uno de más.
//  - "filtro":          había títulos y el filtro de plataformas los sacó a todos.
//                       Es el caso legítimo de "no lo tenés en tus plataformas".
//  - "sin-catalogo":    la consulta volvió vacía ANTES de filtrar. No es del
//                       usuario: es nuestro (o de TMDB), y no hay nada que pueda
//                       activar para arreglarlo.
export type MotivoVacio = "sin-plataformas" | "filtro" | "sin-catalogo";
