// «Mundialito Yump» · núcleo PURO y apto para el cliente: tipos de lo que devuelve la base
// (migración 034), rutas, enlaces públicos, mensajes para compartir y textos de estado.
// Reglas aprobadas el 13/12/2026, con la resolución por sorteo (docs/yump-play/MUNDIALITO.md).
import { SITIO_PUBLICO, type MensajeCompartir } from "../compartir.ts";

export type Lado = "a" | "b";
export type FaseCruce = "espera" | "votacion" | "resuelto";
export type FaseMundial = "borrador" | "programado" | "en_juego" | "terminado" | "cancelado";
export type Resolucion = "votos" | "sorteo";
/** Por qué se sorteó: votos iguales (empate) o ningún voto. */
export type MotivoSorteo = "empate" | "sin_votos";

export interface TituloMu { pos: number; tipo: "movie" | "tv"; tmdb_id: number; titulo: string; anio: number | null; poster: string | null }

export interface CruceMu {
  id: string; ronda: number; numero: number; a: number | null; b: number | null;
  fase: FaseCruce; abierto: boolean; abre: string | null; cierra: string | null;
  mi_voto: Lado | null;
  /** Porcentajes: finales si está resuelto; parciales sólo para quien ya votó. */
  pct_a: number | null; pct_b: number | null; parcial: boolean;
  /** Cantidades: sólo con el cruce resuelto. */
  votos_a: number | null; votos_b: number | null;
  ganador: number | null; resolucion: Resolucion | null;
  sorteo: { motivo: MotivoSorteo; valor: number; regla: string; en: string } | null;
  resuelto_en: string | null;
}

export interface FinalMu {
  cruce: string; rival: TituloMu; pct_ganador: number | null; votos_ganador: number; votos_rival: number;
  resolucion: Resolucion; motivo_sorteo: MotivoSorteo | null;
}

export interface ResumenMu {
  id: string; nombre: string; tema: string; bajada: string; fase: FaseMundial;
  inicio: string; terminado_en: string | null; arte: string[];
  /** null = mosaico de pósters; "ilustracion" = la de Mundialito; o el path de un fondo de TMDB. */
  portada?: string | null;
  /** Sólo si se canceló en curso: cuándo y por qué (público). */
  cancelado_en?: string | null; motivo_cancelacion?: string | null;
  ronda: number | null; cierra: string | null;
  total_ronda: number | null; votados_ronda: number | null; faltan: number | null; abiertos?: number;
  campeon: TituloMu | null; final: FinalMu | null;
}

export interface MundialMu extends ResumenMu { ahora: string; sesion: boolean; titulos: TituloMu[]; cruces: CruceMu[] }
export interface PortadaMu { activo: boolean; ahora: string; sesion: boolean; vigentes: ResumenMu[]; terminados: ResumenMu[]; cancelados?: ResumenMu[] }
export interface VotoMu { cruce: CruceMu; elegido: TituloMu; rival: TituloMu }
export interface GrupoVotosMu extends ResumenMu { ultimo: string; votos: VotoMu[] }
export interface MisVotosMu { sesion: boolean; mundiales: GrupoVotosMu[] }

// ------------------------------------------------------------------ Rondas y cuadro
export const RONDAS = ["Octavos", "Cuartos", "Semifinales", "Final"] as const;
export const nombreRonda = (r: number) => RONDAS[r - 1] ?? "";
/** «Se define cuando cierren …» para una ronda futura. */
export const PREVIA = ["", "los octavos", "los cuartos", "las semifinales"] as const;

export const cruceDe = (m: { cruces: CruceMu[] }, ronda: number, numero: number) => m.cruces.find((c) => c.ronda === ronda && c.numero === numero) ?? null;
export const crucesDeRonda = (m: { cruces: CruceMu[] }, ronda: number) => m.cruces.filter((c) => c.ronda === ronda);
export const tituloEn = (m: { titulos: TituloMu[] }, pos: number | null) => (pos == null ? null : m.titulos.find((t) => t.pos === pos) ?? null);
export const ladoDe = (c: CruceMu, pos: number | null): Lado | null => (pos == null ? null : c.a === pos ? "a" : c.b === pos ? "b" : null);
export const pctDe = (c: CruceMu, l: Lado) => (l === "a" ? c.pct_a : c.pct_b);
export const votosDe = (c: CruceMu, l: Lado) => (l === "a" ? c.votos_a : c.votos_b);
export const posDe = (c: CruceMu, l: Lado) => (l === "a" ? c.a : c.b);

/** Puede votar ahora quien no votó: lados definidos, ventana abierta y sin voto previo. */
export const pendiente = (c: CruceMu) => c.abierto && c.mi_voto === null;

/** El recorrido de la campeona: un cruce por ronda, del primero a la final. */
export function recorrido(m: MundialMu): CruceMu[] {
  const pos = m.campeon?.pos;
  if (pos == null) return [];
  return [1, 2, 3, 4].map((r) => m.cruces.find((c) => c.ronda === r && (c.a === pos || c.b === pos))).filter((c): c is CruceMu => !!c);
}

// ------------------------------------------------------------------ Pósters
const TMDB_IMG = "https://image.tmdb.org/t/p";
/** URL del póster de TMDB (el path se guarda sin tamaño). null si no hay. */
export function urlPoster(path: string | null | undefined, ancho: 92 | 185 | 342 | 500 = 185): string | null {
  if (!path || !/^\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(path)) return null;
  return `${TMDB_IMG}/w${ancho}${path}`;
}
/** URL de una imagen de fondo de TMDB (portada de un mundial). */
export function urlFondo(path: string | null | undefined, ancho: 300 | 780 | 1280 = 780): string | null {
  if (!path || !/^\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(path)) return null;
  return `${TMDB_IMG}/w${ancho}${path}`;
}
export const ILUSTRACION = "/juegos/mundialito/hero-mundialito-800.webp";
/** Del póster que devuelve la búsqueda del panel (URL completa) al path que guarda la base. */
export function pathDePoster(url: string | null | undefined): string | null {
  const m = url ? /\/(?:w\d+|original)(\/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp))$/.exec(url) : null;
  if (m) return m[1];
  return url && /^\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(url) ? url : null;
}

// ------------------------------------------------------------------ Rutas (fijas: export de Capacitor)
export const RUTA_PORTADA = "/jugar/mundialito";
export const RUTA_GANADORES = "/jugar/mundialito/ganadores";
export const RUTA_VOTOS = "/jugar/mundialito/votos";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esId = (s: string | null | undefined): s is string => !!s && UUID.test(s);

export function rutaMundial(id: string, extra: { ronda?: number; ver?: string } = {}): string {
  const q = new URLSearchParams({ id });
  if (extra.ronda) q.set("ronda", String(extra.ronda));
  if (extra.ver) q.set("ver", extra.ver);
  return `/jugar/mundialito/mundial/?${q}`;
}
export type Desde = "votos" | "ganadores";
export function rutaCruce(mundial: string, cruce: string, desde?: Desde): string {
  const q = new URLSearchParams({ m: mundial, c: cruce });
  if (desde) q.set("desde", desde);
  return `/jugar/mundialito/cruce/?${q}`;
}
export const rutaCuadro = (id: string) => `/jugar/mundialito/cuadro/?id=${encodeURIComponent(id)}`;

/** A dónde vuelve la flecha de un cruce: el origen si vino de «Mis votos» o «Ganadores»; si
 *  no, el mundial (en la ronda del cruce si no es la actual). */
export function volverDeCruce(m: { id: string; ronda: number | null; fase: FaseMundial }, ronda: number, desde: string | null): string {
  if (desde === "votos") return RUTA_VOTOS;
  if (desde === "ganadores") return RUTA_GANADORES;
  const actual = m.fase === "terminado" ? 1 : m.ronda;
  return rutaMundial(m.id, ronda === actual ? {} : { ronda });
}

/** Rutas a las que se vuelve después de iniciar sesión (lista blanca; ver torneo-nucleo). */
export function destinoMundialito(volver: string): string | null {
  let u: URL;
  try { u = new URL(volver, "https://x.invalid"); } catch { return null; }
  if (u.origin !== "https://x.invalid" || !volver.startsWith("/jugar/mundialito")) return null;
  const ruta = u.pathname.replace(/\/$/, "");
  const q = u.searchParams;
  if (ruta === "/jugar/mundialito/cruce" && esId(q.get("m")) && esId(q.get("c")) && [...q.keys()].every((k) => k === "m" || k === "c")) return rutaCruce(q.get("m")!, q.get("c")!);
  if (ruta === "/jugar/mundialito/votos" && [...q.keys()].length === 0) return RUTA_VOTOS;
  if (ruta === "/jugar/mundialito/mundial" && esId(q.get("id")) && [...q.keys()].every((k) => k === "id")) return rutaMundial(q.get("id")!);
  return null;
}

// ------------------------------------------------------------------ Compartir
/** Enlaces públicos (siempre app.yump.ar, también desde el contenedor: lib/compartir.ts). */
export const urlMundial = (id: string) => `${SITIO_PUBLICO}${rutaMundial(id)}`;
export const urlCruce = (mundial: string, cruce: string) => `${SITIO_PUBLICO}${rutaCruce(mundial, cruce)}`;

const A_LA_RONDA = ["cuartos", "semifinales", "la final"];
const LA_RONDA = ["los octavos", "los cuartos", "las semifinales", "la final"];

// Mensajes para WhatsApp (15/12): pocas líneas, cada una con un emoji con intención, y el enlace
// en su propia línea al final (lo agrega `enlaceWhatsapp`). Títulos, etapa y resultados reales.
const lineas = (...l: string[]) => l.join("\n");

/** Invitar a votar un cruce abierto. */
export function mensajeCruce(m: { id: string; nombre: string }, c: CruceMu, a: TituloMu, b: TituloMu): MensajeCompartir {
  const pregunta = c.ronda === 4 ? "¿cuál gana la final?" : `¿cuál pasa a ${A_LA_RONDA[c.ronda - 1]}?`;
  return {
    titulo: `${a.titulo} vs. ${b.titulo}`,
    texto: lineas(`🔥 ${a.titulo} vs. ${b.titulo}: ${pregunta}`, `🗳️ Elegí tu favorita en «${m.nombre}» de Mundialito Yump.`, "👇 Votá acá"),
    url: urlCruce(m.id, c.id),
  };
}

/** Compartir la ganadora. Una final sorteada NUNCA se presenta como una victoria por votos: no
 *  dice «ganó», no muestra porcentajes y explica si hubo empate o ningún voto. */
export function mensajeCampeona(m: { id: string; nombre: string; campeon: TituloMu | null; final: FinalMu | null }): MensajeCompartir | null {
  if (!m.campeon || !m.final) return null;
  const { campeon: c, final: f } = m;
  const pg = f.pct_ganador ?? 0;
  const texto = f.resolucion === "sorteo"
    ? lineas(
      `⚽ ¡Por penales! ${c.titulo} se quedó con «${m.nombre}» en Mundialito Yump.`,
      f.motivo_sorteo === "sin_votos"
        ? `🎲 La final ante ${f.rival.titulo} no recibió votos y se definió por sorteo.`
        : `🤝 La final ante ${f.rival.titulo} terminó empatada (${f.votos_ganador} a ${f.votos_rival}) y se definió por sorteo.`,
      "👇 Mirá su recorrido")
    : lineas(
      `🏆 ¡${c.titulo} ganó «${m.nombre}»!`,
      "🎬 La comunidad la eligió en Mundialito Yump.",
      `📊 Final: ${pg} % contra ${100 - pg} % ante ${f.rival.titulo}.`,
      "👇 Mirá su recorrido");
  return { titulo: `${c.titulo} · «${m.nombre}»`, texto, url: urlMundial(m.id) };
}

/** Invitar a un mundial en juego, con la etapa que se está jugando. */
export function mensajeMundial(m: { id: string; nombre: string; ronda: number | null }): MensajeCompartir {
  const r = m.ronda ?? 1;
  const texto = r === 4
    ? lineas(`🎬 ¡Se juega la final de «${m.nombre}» en Mundialito Yump!`, "🏆 Quedan dos: elegí cuál se queda con el título.", "🗳️ Votá acá 👇")
    : lineas(`🎬 ¡Se juega «${m.nombre}» en Mundialito Yump!`, `🏆 Van ${LA_RONDA[r - 1]}: elegí tus favoritas y llevalas hasta la final.`, "🗳️ Votá acá 👇");
  return { titulo: `«${m.nombre}» en Mundialito Yump`, texto, url: urlMundial(m.id) };
}

// ------------------------------------------------------------------ Tiempos y textos
const HORA = 3600_000;
/** «Cierra en 1 día y 4 h» / «Cierra en 5 h» / «Cierra en 20 min» / «Cerrando…». */
export function textoCierre(cierra: string | null, ahora: string | number): string {
  if (!cierra) return "";
  const ms = Date.parse(cierra) - (typeof ahora === "number" ? ahora : Date.parse(ahora));
  if (ms <= 0) return "Cerrando…";
  if (ms < HORA) return `Cierra en ${Math.max(1, Math.ceil(ms / 60_000))} min`;
  const h = Math.floor(ms / HORA);
  if (h < 24) return `Cierra en ${h} h`;
  const d = Math.floor(h / 24), r = h % 24;
  return `Cierra en ${d} ${d === 1 ? "día" : "días"}${r ? ` y ${r} h` : ""}`;
}

const FECHA = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "long", year: "numeric" });
const FECHA_HORA = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
export const fechaLarga = (iso: string) => FECHA.format(new Date(iso));
export const fechaHora = (iso: string) => FECHA_HORA.format(new Date(iso)).replace(",", "");
export const textoTerminado = (iso: string | null) => (iso ? `Terminó el ${fechaLarga(iso)}` : "");

/** Estado de la ronda para la tarjeta y la cabecera: cuándo cierra (todos sus cruces juntos). */
export const textoEstadoRonda = (r: ResumenMu, ahora: string): string => (r.fase === "cancelado" ? "Cancelado" : textoCierre(r.cierra, ahora));
/** Un mundial cancelado en curso: dónde se detuvo y qué se conserva (sin campeona). */
export function textoCancelado(r: ResumenMu): { titulo: string; motivo: string; detalle: string } {
  return {
    titulo: "Cancelado",
    motivo: r.motivo_cancelacion ?? "",
    detalle: `La votación se detuvo${r.ronda ? ` en ${nombreRonda(r.ronda).toLowerCase()}` : ""}. Los votos y los resultados hasta ese momento se conservan. No hay campeona.`,
  };
}

/** Progreso de quien mira en la ronda actual (tarjeta de la portada). */
export function textoAvance(r: ResumenMu): string {
  const total = r.total_ronda ?? 0, faltan = r.faltan ?? 0, hechos = r.votados_ronda ?? 0, abiertos = r.abiertos ?? 0;
  if (!total) return "";
  if (!abiertos) return "Nada para votar ahora";
  if (r.faltan === null) {
    if (total === 1) return "La final está abierta";
    return `${abiertos} ${abiertos === 1 ? "cruce" : "cruces"} para votar`;
  }
  if (!faltan) return total === 1 ? "Ya votaste la final" : "Votaste todo";
  if (hechos && abiertos === total) return `Votaste ${hechos} de ${total}`;
  return total === 1 ? "Te falta votar la final" : `${faltan} ${faltan === 1 ? "cruce" : "cruces"} para votar`;
}

/** ¿La tarjeta invita a votar? Sin sesión, si hay algo abierto; con sesión, si te falta algo. */
export const invitaAVotar = (r: ResumenMu) => (r.faltan === null ? (r.abiertos ?? 0) > 0 : r.faltan > 0);

/** Cómo le fue a tu voto (pie del cruce y «Mis votos»). */
export type Suerte = "abierta" | "avanzo" | "campeona" | "eliminada";
export function suerte(c: CruceMu): Suerte | null {
  if (!c.mi_voto) return null;
  if (c.fase !== "resuelto") return "abierta";
  if (ladoDe(c, c.ganador) === c.mi_voto) return c.ronda === 4 ? "campeona" : "avanzo";
  return "eliminada";
}
export const TEXTO_SUERTE: Record<Suerte, string> = {
  abierta: "Sigue abierto", avanzo: "Tu elegida avanzó", campeona: "Tu elegida salió campeona", eliminada: "Tu elegida quedó eliminada",
};
export const PILDORA_SUERTE: Record<Suerte, string> = { abierta: "Abierta", avanzo: "Avanzó", campeona: "Campeona", eliminada: "Eliminada" };

/** Explicación de un sorteo, según su motivo. */
export const DETALLE_SORTEO: Record<MotivoSorteo, string> = {
  empate: "El cruce terminó empatado y se resolvió por sorteo.",
  sin_votos: "El cruce no recibió votos y se resolvió por sorteo.",
};
/** En la final se nombra «la final» (aprobado el 13/12/2026). */
export const DETALLE_SORTEO_FINAL: Record<MotivoSorteo, string> = {
  empate: "La final terminó empatada y se resolvió por sorteo.",
  sin_votos: "La final no recibió votos y se resolvió por sorteo.",
};
/** Resultado de un cruce definido por sorteo: «⚽ ¡Por penales! …» y su explicación. null si
 *  el cruce se ganó por votos o todavía no cerró. */
export function penales(c: CruceMu, ganadora: string | null | undefined): { titular: string; detalle: string } | null {
  if (c.fase !== "resuelto" || c.resolucion !== "sorteo" || !c.sorteo || !ganadora) return null;
  return {
    titular: c.ronda === 4 ? `⚽ ¡Por penales! ${ganadora} es la campeona.` : `⚽ ¡Por penales! Avanza ${ganadora}.`,
    detalle: (c.ronda === 4 ? DETALLE_SORTEO_FINAL : DETALLE_SORTEO)[c.sorteo.motivo],
  };
}

// ------------------------------------------------------------------ Errores de la base
const ERRORES: Record<string, string> = {
  mundialito_sin_sesion: "Para votar necesitás iniciar sesión.",
  mundialito_cruce_cerrado: "Este cruce ya cerró.",
  mundialito_inexistente: "Este mundial no está disponible.",
  mundialito_no_disponible: "Este mundial no está disponible.",
  mundialito_cancelado: "Este mundial fue cancelado: la votación está cerrada.",
  mundialito_ya_cancelado: "Este mundial ya estaba cancelado.",
  mundialito_terminado: "Este mundial ya terminó: conserva su resultado y no se puede cancelar.",
  mundialito_en_curso: "Está en curso: para retirarlo primero hay que cancelarlo.",
  mundialito_no_retirable: "Sólo se retira de la vista pública un mundial terminado o cancelado.",
  mundialito_motivo_invalido: "Escribí el motivo de la cancelación (de 3 a 200 caracteres).",
  mundialito_lado_invalido: "Elegí una de las dos.",
  mundialito_sin_permiso: "No tenés permisos para esto.",
  mundialito_congelado: "Este mundial no admite ese cambio: sólo se edita en borrador y, una vez empezado, el cuadro y los votos quedan fijos.",
  mundialito_faltan_titulos: "Faltan títulos: un mundial necesita exactamente 16.",
  mundialito_falta_tema: "Falta la temática.",
  mundialito_portada_invalida: "La imagen de portada no es válida.",
  mundialito_demasiados_titulos: "Un mundial tiene 16 títulos, no más.",
  mundialito_titulo_repetido: "Hay un título repetido.",
  mundialito_titulos_invalidos: "Hay un título con datos inválidos.",
  mundialito_inicio_pasado: "El comienzo tiene que ser una fecha futura.",
  mundialito_inicio_lejano: "El comienzo no puede estar a más de 180 días.",
  mundialito_nombre_invalido: "El nombre tiene que tener entre 3 y 60 caracteres.",
  mundialito_tema_invalido: "El tema admite hasta 30 caracteres.",
  mundialito_bajada_invalida: "La bajada admite hasta 160 caracteres.",
};
export function mensajeError(e: unknown): string {
  const t = String((e as { message?: string })?.message ?? e ?? "");
  const k = Object.keys(ERRORES).find((x) => t.includes(x));
  if (k) return ERRORES[k];
  if (/fetch|network|Failed/i.test(t)) return "No hay conexión. Probá de nuevo.";
  return "Algo salió mal. Probá de nuevo.";
}
export const codigoError = (e: unknown) => Object.keys(ERRORES).find((x) => String((e as { message?: string })?.message ?? e).includes(x)) ?? null;
