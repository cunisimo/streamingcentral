// «Su música» (CP2): lógica PURA de la sección. Sin React ni red, para poder
// probarla entera con `node --test`.
//
// La única fuente es la RPC `musica_de_titulo` (supabase/migrations/023): 10
// columnas públicas, máximo 8 filas, sólo vínculos publicados de álbumes
// verificados. Lo que llega se trata igual como dato NO confiable: cada fila se
// valida acá y, si algo no cierra, se descarta esa fila o ese campo, nunca la
// ficha. Los enlaces NUNCA se toman de la base: se guardan identificadores y la
// URL se arma acá, con host fijo y ruta por formato.
import type { MediaType } from "./types";

export type ClaseAlbum = "score" | "canciones" | "mixto";
export type RelacionAlbum = "oficial" | "inspirado";

export type AlbumMusica = {
  /** Clave estable para React dentro de una respuesta (posición + título). */
  clave: string;
  titulo: string;
  edicion: string | null;
  etiqueta: string;
  artistas: string[];
  anio: number | null;
  destacadas: string[];
  temporada: number | null;
  spotifyUrl: string | null;
  youtubeMusicUrl: string | null;
};

/** Cuántos álbumes se ven antes de «Ver N más». */
export const ALBUMES_INICIALES = 2;
/** Tope de la RPC (`limit 8`); se respeta también acá por si cambiara. */
export const MAX_ALBUMES = 8;
export const MAX_DESTACADAS = 5;
export const MAX_ARTISTAS = 8;

// ---------------------------------------------------------------------------
// Enlaces
// ---------------------------------------------------------------------------

/** Spotify: id de ÁLBUM, base62 de 22 caracteres. Nada más. */
const SPOTIFY_ALBUM = /^[0-9A-Za-z]{22}$/;

export function urlSpotify(id: unknown): string | null {
  if (typeof id !== "string" || !SPOTIFY_ALBUM.test(id)) return null;
  return `https://open.spotify.com/album/${id}`;
}

/**
 * YouTube Music: lista EXPLÍCITA de formatos de álbum y la ruta de cada uno.
 * Verificado contra music.youtube.com el 7/11/2026 con un mismo álbum real
 * (Nueve Reinas, OST): las dos rutas devuelven la página del álbum, y cruzarlas
 * (un `MPREb_` en `/playlist?list=` o un `OLAK5uy_` en `/browse/`) devuelve la
 * portada genérica de YouTube Music. La ruta depende del formato.
 *
 * Fuera a propósito (la base los admite, el botón no se muestra):
 * - `PL…`: playlists de USUARIO. La de ejemplo de Interstellar es de un tercero
 *   y su dueño puede cambiarla o borrarla; no es el álbum.
 * - `RDCLAK5uy_…`: listas armadas por YouTube, tampoco son el álbum.
 * - `VL…`, `UC…`, ids de video y cualquier URL.
 * Sumar un formato es sumar una fila acá con su ruta verificada y su test.
 */
export const FORMATOS_YOUTUBE_MUSIC = [
  { prefijo: "OLAK5uy_", patron: /^OLAK5uy_[A-Za-z0-9_-]{33}$/, url: (id: string) => `https://music.youtube.com/playlist?list=${id}` },
  { prefijo: "MPREb_", patron: /^MPREb_[A-Za-z0-9_-]{11}$/, url: (id: string) => `https://music.youtube.com/browse/${id}` },
] as const;

export function urlYoutubeMusic(id: unknown): string | null {
  if (typeof id !== "string") return null;
  for (const f of FORMATOS_YOUTUBE_MUSIC) {
    if (f.patron.test(id)) return f.url(id);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Etiquetas
// ---------------------------------------------------------------------------

/**
 * UNA sola etiqueta por álbum, para no mostrar dos que se contradigan: un
 * álbum «inspirado» no es «Canciones de la película», así que la relación
 * manda sobre la clase. En series dice «de la serie».
 */
export function etiquetaAlbum(clase: ClaseAlbum, relacion: RelacionAlbum, tipo: MediaType): string {
  const obra = tipo === "tv" ? "la serie" : "la película";
  if (relacion === "inspirado") return `Inspirado en ${obra}`;
  if (clase === "score") return "Música original";
  if (clase === "canciones") return `Canciones de ${obra}`;
  return "Canciones y música original";
}

export function textoTemporada(temporada: number | null): string | null {
  if (temporada == null) return null;
  return temporada === 0 ? "Especiales" : `Temporada ${temporada}`;
}

// ---------------------------------------------------------------------------
// Validación de lo que devuelve la RPC
// ---------------------------------------------------------------------------

const CLASES: readonly ClaseAlbum[] = ["score", "canciones", "mixto"];
const RELACIONES: readonly RelacionAlbum[] = ["oficial", "inspirado"];

function texto(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

function textos(v: unknown, tope: number, max: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    const t = texto(x, max);
    if (t) out.push(t);
    if (out.length === tope) break;
  }
  return out;
}

function entero(v: unknown, min: number, max: number): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

/**
 * Filas de la RPC → álbumes listos para pintar. Una fila sin título o con
 * clase/relación desconocida se descarta; un campo inválido se omite. Nunca
 * lanza: cualquier forma inesperada da `[]`, y la sección no aparece.
 */
export function normalizarAlbumes(data: unknown, tipo: MediaType): AlbumMusica[] {
  if (!Array.isArray(data)) return [];
  const out: AlbumMusica[] = [];
  // El tope se aplica sobre los VÁLIDOS: recortar antes dejaría que filas rotas
  // delante escondan álbumes buenos.
  for (const fila of data) {
    if (out.length === MAX_ALBUMES) break;
    if (!fila || typeof fila !== "object") continue;
    const f = fila as Record<string, unknown>;
    const titulo = texto(f.titulo, 300);
    const clase = CLASES.find((c) => c === f.clase);
    const relacion = RELACIONES.find((r) => r === f.relacion);
    if (!titulo || !clase || !relacion) continue;
    out.push({
      clave: `${out.length}:${titulo}`,
      titulo,
      edicion: texto(f.edicion, 120),
      etiqueta: etiquetaAlbum(clase, relacion, tipo),
      artistas: textos(f.artistas, MAX_ARTISTAS, 200),
      anio: entero(f.anio, 1900, 2100),
      destacadas: textos(f.destacadas, MAX_DESTACADAS, 200),
      // La temporada sólo tiene sentido en series (la base ya lo exige).
      temporada: tipo === "tv" ? entero(f.temporada, 0, 1000) : null,
      spotifyUrl: urlSpotify(f.spotify_album_id),
      youtubeMusicUrl: urlYoutubeMusic(f.youtube_music_id),
    });
  }
  return out;
}

/** Qué álbumes se ven y cuántos quedan detrás de «Ver N más». */
export function albumesVisibles(albumes: AlbumMusica[], expandido: boolean): { visibles: AlbumMusica[]; ocultos: number } {
  if (expandido || albumes.length <= ALBUMES_INICIALES) return { visibles: albumes, ocultos: 0 };
  return { visibles: albumes.slice(0, ALBUMES_INICIALES), ocultos: albumes.length - ALBUMES_INICIALES };
}

/** Parámetros de la RPC, o null si el título no es consultable. */
export function parametrosRpc(tipo: unknown, id: unknown): { p_tmdb_id: number; p_tipo: MediaType } | null {
  if (tipo !== "movie" && tipo !== "tv") return null;
  const n = typeof id === "string" ? Number(id) : id;
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n <= 0 || n > 2147483647) return null;
  return { p_tmdb_id: n, p_tipo: tipo };
}
