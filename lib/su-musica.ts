// «Su música» (CP2): lógica PURA de la sección. Sin React ni red, para poder
// probarla entera con `node --test`.
//
// La única fuente es la RPC `musica_de_titulo`: máximo 8 filas, sólo vínculos
// publicados de álbumes verificados. Con la 024 trae `artistas_tmdb` (mapa nombre
// → id de persona) y `canciones` (título e ids VERIFICADOS); con la 023 traía
// `destacadas` (sólo títulos). Se aceptan las DOS formas, así el orden entre
// aplicar la 024 y desplegar el frontend no importa.
//
// Lo que llega se trata como dato NO confiable: cada fila se valida acá y, si algo
// no cierra, se descarta esa fila o ese campo, nunca la ficha. Los enlaces NUNCA se
// toman de la base: se guardan identificadores y la URL se arma acá, con host fijo
// y ruta por formato.
import type { MediaType } from "./types";

export type ClaseAlbum = "score" | "canciones" | "mixto";
export type RelacionAlbum = "oficial" | "inspirado";

/** Un artista del álbum. `tmdbId` sólo si la persona tiene ficha identificada. */
export type ArtistaMusica = { nombre: string; tmdbId: number | null };

export type CancionMusica = {
  clave: string;
  titulo: string;
  spotifyUrl: string | null;
  youtubeMusicUrl: string | null;
};

export type AlbumMusica = {
  /** Clave estable para React dentro de una respuesta (posición + título). */
  clave: string;
  titulo: string;
  edicion: string | null;
  etiqueta: string;
  artistas: ArtistaMusica[];
  anio: number | null;
  canciones: CancionMusica[];
  temporada: number | null;
  spotifyUrl: string | null;
  youtubeMusicUrl: string | null;
};

/** Tope de la RPC (`limit 8`); se respeta también acá por si cambiara. */
export const MAX_ALBUMES = 8;
/** Tope de la base (posición 1–5). El catálogo inicial usa 3, sin imponerlo acá. */
export const MAX_CANCIONES = 5;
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

/**
 * Spotify, CANCIÓN: id de pista (base62, 22). Tiene la misma forma que un id de
 * álbum: lo que lo hace pista es de dónde viene (`spotify_track_id`), nunca el
 * formato. Verificado el 10/11/2026: `open.spotify.com/track/<id>` abre la pista
 * («Night on Arrakis» por oEmbed); un id de pista en `/album/` da 404.
 */
export function urlSpotifyPista(id: unknown): string | null {
  if (typeof id !== "string" || !SPOTIFY_ALBUM.test(id)) return null;
  return `https://open.spotify.com/track/${id}`;
}

/**
 * YouTube Music, CANCIÓN: id de video (11). Verificado el 10/11/2026:
 * `music.youtube.com/watch?v=7GlsxNI4LVI` es «Cornfield Chase» (Hans Zimmer -
 * Topic); un id inventado da la portada genérica. Sólo el id: ni `list=` ni otro
 * parámetro sale de la base.
 */
const YOUTUBE_VIDEO = /^[A-Za-z0-9_-]{11}$/;
export function urlYoutubeMusicCancion(id: unknown): string | null {
  if (typeof id !== "string" || !YOUTUBE_VIDEO.test(id)) return null;
  return `https://music.youtube.com/watch?v=${id}`;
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

/** Subtítulo del acordeón «SU MÚSICA». */
export function subtituloMusica(tipo: MediaType): string {
  return `Bandas sonoras y canciones de ${tipo === "tv" ? "la serie" : "la película"}`;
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
 * Artistas + su mapa nombre → id. La asociación es por NOMBRE (como en la base):
 * el orden de `artistas` no puede cruzar ids. Sólo cuentan las claves PROPIAS del
 * objeto (nada de `__proto__` ni `toString` heredados) con un entero positivo.
 */
export function normalizarArtistas(nombres: unknown, mapa: unknown): ArtistaMusica[] {
  const tabla = mapa && typeof mapa === "object" && !Array.isArray(mapa) ? (mapa as Record<string, unknown>) : {};
  return textos(nombres, MAX_ARTISTAS, 200).map((nombre) => ({
    nombre,
    tmdbId: Object.prototype.hasOwnProperty.call(tabla, nombre) ? entero(tabla[nombre], 1, 2147483647) : null,
  }));
}

/**
 * Canciones de la 024 (objetos con título e ids) o, si la RPC todavía es la de la
 * 023, sus `destacadas` (sólo títulos, sin enlaces). Hasta `MAX_CANCIONES`, en el
 * orden recibido (la RPC ya ordena por posición).
 */
export function normalizarCanciones(canciones: unknown, destacadas: unknown): CancionMusica[] {
  const out: CancionMusica[] = [];
  if (Array.isArray(canciones)) {
    for (const c of canciones) {
      if (out.length === MAX_CANCIONES) break;
      if (!c || typeof c !== "object") continue;
      const f = c as Record<string, unknown>;
      const titulo = texto(f.titulo, 200);
      if (!titulo) continue;
      out.push({ clave: `${out.length}:${titulo}`, titulo, spotifyUrl: urlSpotifyPista(f.spotify_track_id), youtubeMusicUrl: urlYoutubeMusicCancion(f.youtube_video_id) });
    }
    return out;
  }
  return textos(destacadas, MAX_CANCIONES, 200).map((titulo, i) => ({ clave: `${i}:${titulo}`, titulo, spotifyUrl: null, youtubeMusicUrl: null }));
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
      artistas: normalizarArtistas(f.artistas, f.artistas_tmdb),
      anio: entero(f.anio, 1900, 2100),
      canciones: normalizarCanciones(f.canciones, f.destacadas),
      // La temporada sólo tiene sentido en series (la base ya lo exige).
      temporada: tipo === "tv" ? entero(f.temporada, 0, 1000) : null,
      spotifyUrl: urlSpotify(f.spotify_album_id),
      youtubeMusicUrl: urlYoutubeMusic(f.youtube_music_id),
    });
  }
  return out;
}


/** Parámetros de la RPC, o null si el título no es consultable. */
export function parametrosRpc(tipo: unknown, id: unknown): { p_tmdb_id: number; p_tipo: MediaType } | null {
  if (tipo !== "movie" && tipo !== "tv") return null;
  const n = typeof id === "string" ? Number(id) : id;
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n <= 0 || n > 2147483647) return null;
  return { p_tmdb_id: n, p_tipo: tipo };
}
