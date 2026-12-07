// Home Composer — pipeline que arma TODO el Home en un solo lugar.
//
//   TMDB → Audience Filter (lib/audience.ts, ya existente)
//        → Compose (orden + prioridad)
//        → Dedup (tmdb_id + media_type)
//        → [rotate: reservado, hoy identidad]
//        → [personalize: reservado, hoy identidad]
//        → HomePayload
//
// Reglas (ver docs/superpowers/plans/2026-08-06-home-composer.md):
//  - Un título aparece UNA sola vez en todo el Home.
//  - La prioridad es el orden visual: lo que toma un riel se lo quita a los de abajo.
//  - "Para vos hoy" (hero) tiene la prioridad más alta y reserva sus títulos.
//  - "Próximamente" y "Desempatá" NO participan (no reservan ni se filtran):
//    no se construyen acá, siguen siendo sus propios componentes.
//  - Si un riel pierde ítems por dedup, se rellena con más candidatos hasta
//    completar VISIBLE_CARDS. Página extra de TMDB solo como fallback.
//
// FETCH EN PARALELO / TAKE EN SERIE
// El dedup (`used`) condiciona QUÉ se toma, no QUÉ se pide: ninguna de las
// fuentes lee `used` para armar su request. Por eso todas se piden a la vez
// (etapa 1) y recién después se aplica `take()` una por una en el orden visual
// del Home (etapa 2). El resultado es idéntico a hacerlo secuencial — está
// verificado comparando la salida byte a byte — pero el Home pasó de ~6 s a
// ~2-4 s de tiempo de servidor.
// La ÚNICA excepción es el enriquecido de los rieles de género: ahí sí importa
// `used`, porque `providersOf` cuesta 1 request por título y no tiene sentido
// pagarlo por títulos que un riel de más arriba ya se llevó.
import "server-only";
import {
  categoryCandidates, candidatosDeSuperficie, enrichRaw, latestReleases, mostVoted, mostPanned,
  audienceTitles, recommendations, VOTED_ROWS, VOTED_DAYS, type RawTitle,
} from "./enrich";
// HOME_GENRES / defaultTypeFor viven en components/data.ts (módulo client-safe):
// el cliente los necesita para el estado de los toggles, y si los importara de
// acá arrastraría lib/enrich → lib/cache → Upstash Redis al bundle del navegador.
import { HOME_GENRES, defaultTypeFor } from "@/components/data";
import { soloAnimePlatform } from "./audience";
import { excluidosDelRiel, filtrarRiel } from "./categories";
import { backendCache, conPlazoRedis, dailySeed, leerAcotadasHome, leerVarias, opsTurnoAcotadoHome, opsTurnoHome, pausaTmdb, pickDaily, TTL, withMetricas } from "./cache";
import { canonizarProviders, canonizarTipos, claveDeTipos } from "./canonizar-home";
import { crearVueloHome } from "./home-vuelo";
// Etapa 3.a (#19, H2): el contexto compuesto —disponibilidad + descartes de
// causa TMDB— y el registro de la causa en `safe()`.
import { registrarDescarteTmdb, withFallosDeFuentes } from "./fallos-tmdb";
import type { ClaveLocalizada } from "./claves";
import { clavesDelHome, instanteHome, type ClavesDelHome } from "./home-instante";
import { CONSTANTES, plazosDelFondo, servirConTurno, type MotivoVacio } from "./home-servir";
import { pausaActiva } from "./tmdb-pausa";
import { CLAVES_PAUSA } from "./pausa-lua";
import { crearProgramadorDeFondo, estadoDelFondo } from "./home-fondo";
import { compuertaDeFondo } from "./fondo-frontera";
// La API PÚBLICA de Vercel para sostener trabajo más allá de la respuesta (Next
// anterior a 15.1). Sin contexto de solicitud (local, banco) devuelve sin hacer
// nada: por eso la disponibilidad se decide antes, en `estadoDelFondo`.
import { waitUntil } from "@vercel/functions";
import { conSenal, senalActual } from "./senal-solicitud";
import { crearTurno } from "./turno";
import { randomUUID } from "node:crypto";
import { metricasIdiomaActuales, withMetricasIdioma } from "./idioma";
import { anotar, lineaHome } from "./metricas";
import { conRegistroDeEjes, type Eje } from "./pools";
import {
  aplicarPisoDescubrimientos, cfgDescubrimientos, contarSupervivencia, descubrimientosActivos,
  idsDescubrimiento, pisoDescubrimientos, supervivenciaVacia, type Supervivencia,
} from "./descubrimientos";
import { hoyAR } from "./fecha";
import {
  MINISERIES_KEY, MINISERIES_LISTA_HREF, MINISERIES_PISO, MINISERIES_TITULO, alcanzaElPiso,
  consultaMiniseries, rielMiniseriesActivo, soloMiniseries,
} from "./miniseries";
import type { MediaType, PlatformCode, UITitle } from "./types";

export const VISIBLE_CARDS = 20;
// Los rieles de audiencia (family / adult-anime) mergean movie+tv (~40 títulos) y
// siempre se mostraron completos. Cortarlos a VISIBLE_CARDS reduciría tarjetas
// visibles, así que el composer los recorta con su propio límite.
export const AUDIENCE_CARDS = 40;
// Páginas de discover que se piden de entrada (20 por página). Con 2 (=40
// candidatos) se cubría el peor solapamiento medido (7 de 20), pero el riel
// tomaba casi siempre los 20 primeros por popularidad y eso es exactamente lo
// que llenaba Sci-fi de Marvel: TMDB ordena por popularidad y las franquicias
// ganan siempre. Con 3 páginas (=60) hay de dónde elegir después de mezclar.
// Cuesta 1 discover más por riel de género, 6 por rearmado, contra los ~230
// requests que ya cuesta: es barato y se cachea igual.
export const FETCH_BUFFER = 3;

export interface HomeRail {
  key: string;
  title?: string;
  genre?: string;
  items: UITitle[];
  seeAllHref?: string;
  typeToggle?: "refetch" | "filter";
  shelfKey?: string;
  activeType?: MediaType;
}

export interface HomePayload {
  hero: UITitle[];
  rails: HomeRail[];
  // true SOLO cuando el usuario no eligió ninguna plataforma. Un Home vacío por
  // esta razón no es un fallo de carga y no se arregla reintentando: el cliente
  // tiene que invitar a elegir plataformas, no ofrecer un botón inútil.
  sinPlataformas?: boolean;
  // Cuántas fuentes se cayeron (`safe` las degradó a vacío) y el booleano
  // derivado. Con todo envuelto en `safe`, composeHome NO puede rechazar: sin
  // esto una caída total de TMDB llegaba al cliente como un 200 con 11 rieles
  // vacíos, indistinguible de "no hay nada en tus plataformas" — mensaje falso y
  // sin forma de reintentar.
  fallos: number;
  degradado: boolean;
  // Sólo en los finales SIN contenido (lib/home-servir.ts): la espera sin
  // último bueno se agotó, la solicitud se canceló por presupuesto, o —Etapa
  // 3.c.1— la pausa ante 429 está vigente y no hay último bueno (`pausa`,
  // `pausa-indeterminada`, `presupuesto-insuficiente`: la ruta los responde
  // como 503 + Retry-After, lib/home-http.ts). Un payload con `motivo` es
  // vacío, degradado y NUNCA se publica ni se cachea; por eso no cambia el
  // contrato de lo cacheado ni la versión de la clave.
  motivo?: MotivoVacio;
  /** Con los motivos de la pausa: cuánto sugerir reintentar (el PTTL de la pausa, o el fallback conservador). */
  reintentarEnMs?: number;
}

const keyOf = (t: { id: number; type: MediaType }) => `${t.type}:${t.id}`;
const rawKey = (t: RawTitle, tipo: MediaType) => `${tipo}:${t.id}`;

// --- Tolerancia a fallos -----------------------------------------------------
// Un riel que se cae devuelve [] y se auto-oculta; el resto del Home sobrevive.
// Antes, con ~316 llamadas a TMDB por request, un solo 429 rechazaba
// composeHome entero → 500 → pantalla sin un solo riel. Nunca en silencio: lo
// que se cayó queda logueado en server Y contado en `Contador`, que viaja en el
// payload: degradar sin decirlo convertía una caída de TMDB en el mensaje
// "Nada en tus plataformas", que es mentira y no ofrece reintentar.
interface Contador { fallos: number }

// El "vacío" con el que `safe` degrada los candidatos de un riel. Tiene que ser
// la forma completa y no `[]`: desde que la etapa 1 devuelve también el eje, un
// riel caído tiene que seguir siendo consumible por `genreRail`.
const vacioDeSuperficie = {
  candidatos: [] as RawTitle[], startPage: 1, eje: null as Eje | null, degradado: false,
};

// --- Gasto de cada riel ------------------------------------------------------
// Cuántas tandas de enriquecido consumió un riel y cuántos títulos pagó. Sin
// esto `MAX_VUELTAS` no se puede calibrar: medido contando llamadas a
// /watch/providers daban 366 para seis rieles, pero ese número incluye el hero,
// los votos y los dos carruseles de audiencia, así que no dice nada del riel.
//
// Viaja como valor de retorno y NO en un objeto de módulo: en Vercel conviven
// varios requests en la misma instancia y un contador global mezclaría los
// números de todos (el mismo motivo por el que las métricas de cache y el
// registro de ejes usan AsyncLocalStorage).
interface GastoRiel {
  vueltas: number;
  pagados: number;
  // Sólo en los rieles de género (piso de descubrimientos, lib/descubrimientos.ts).
  // `antes`: descubrimientos con el armado de siempre; `agregados`: los que sumó
  // el piso; `pagadosPiso`: enriquecidos extra que costó; `sup`: cuántos
  // normales y descubrimientos pagados sobrevivieron al filtro de plataformas.
  desc?: { antes: number; agregados: number; pagadosPiso: number; sup: Supervivencia };
}

async function safe<T>(c: Contador, etiqueta: string, vacio: T, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    c.fallos++;
    // Etapa 3.a (S1): si la causa fue TMDB, queda registrada en el contexto
    // de descartes además del contador de fuentes caídas de siempre.
    registrarDescarteTmdb(e, `home:${etiqueta}`);
    // El error COMPLETO (con stack): con solo `.message`, un TypeError propio
    // era indistinguible de un 429 de TMDB.
    console.error(`[home] "${etiqueta}" falló, se degrada a vacío —`, e);
    // Fuera de producción se re-lanza: un bug propio tiene que verse en
    // desarrollo (500 + stack), no esconderse detrás de un riel vacío.
    if (process.env.NODE_ENV !== "production") throw e;
    return vacio;
  }
}

// --- Etapa: Dedup -----------------------------------------------------------
// Reserva las claves de `items` en `used` y devuelve solo las no vistas.
// `admite` se consulta DESPUÉS del dedup y solo sobre lo que realmente entraría,
// así que puede llevar cuenta de lo aceptado (lo usa el tope por saga). Un
// título rechazado no se reserva en `used`: queda libre para otro riel, que es
// lo que se quiere — cuatro Spider-Man en Sci-fi sobran, uno en Acción no.
function take(
  items: UITitle[], used: Set<string>, limit = VISIBLE_CARDS, admite?: (t: UITitle) => boolean,
): UITitle[] {
  const out: UITitle[] = [];
  if (limit <= 0) return out;
  for (const t of items) {
    const k = keyOf(t);
    if (used.has(k)) continue;
    if (admite && !admite(t)) continue;
    used.add(k);
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

// --- Etapa: variedad ---------------------------------------------------------
// Tope de títulos de la misma saga por riel. Con 20 lugares, Sci-fi mostraba 7
// Spider-Man y 3 Vengadores: el dedup del Home usa `type:id` y siete Spider-Man
// son siete ids distintos, así que nada los frenaba.
//
// La saga se deduce del título y NO de `belongs_to_collection`, que sería el
// dato correcto: discover no lo devuelve y pedirlo costaría un request de
// detalle por candidato (~230 más por rearmado). Es una heurística; el precio
// de equivocarse es mostrar una película menos de una saga, no un error.
const TOPE_SAGA = 2;

// Desplaza la semilla diaria por riel: si todos mezclaran con la misma, dos
// géneros con pools parecidos saldrían en el mismo orden relativo.
function hashGenero(g: string): number {
  let h = 2166136261;
  for (let i = 0; i < g.length; i++) { h ^= g.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// "Spider-Man: Homecoming" y "Spider-Man 3" -> "spider man".
// "The Amazing Spider-Man 2: El poder de Electro" -> "amazing spider man".
function claveSaga(titulo: string): string {
  return titulo
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")   // sin tildes
    .split(/:|\s+[-–—]\s+/)[0]                           // lo de antes del subtítulo
    .replace(/\b(el|la|los|las|un|una|the|a)\b/g, " ")   // artículos
    .replace(/[^a-z0-9]+/g, " ")                         // guiones y signos
    .replace(/\s+(?:[ivx]+|\d+)\s*$/, "")                // número de secuela final
    .replace(/\s+/g, " ")
    .trim();
}

// Dos claves son la misma saga si una contiene a la otra como palabras enteras:
// así "spider man" alcanza a "amazing spider man". El piso de 6 caracteres evita
// que una clave corta se coma títulos que no tienen nada que ver.
function mismaSaga(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [corto, largo] = a.length <= b.length ? [a, b] : [b, a];
  if (corto.length < 6) return false;
  return ` ${largo} `.includes(` ${corto} `);
}

// Devuelve el predicado de `take` que aplica el tope. Tiene estado: cuenta lo
// que va aceptando a lo largo de las vueltas del riel.
//
// `liberar` deshace la cuenta de un título ya aceptado. La usa el piso de
// descubrimientos cuando reemplaza un normal: sin ella, el lugar que deja un
// Spider-Man seguiría contando y el tope quedaría más estricto que 2.
type TopeSagas = ((t: UITitle) => boolean) & { liberar: (t: UITitle) => void };
function topeDeSagas(tope = TOPE_SAGA): TopeSagas {
  const vistas: { clave: string; n: number }[] = [];
  const admite = (t: UITitle) => {
    const clave = claveSaga(t.title);
    if (!clave) return true;
    const saga = vistas.find((v) => mismaSaga(v.clave, clave));
    if (!saga) { vistas.push({ clave, n: 1 }); return true; }
    if (saga.n >= tope) return false;
    saga.n++;
    return true;
  };
  const liberar = (t: UITitle) => {
    const clave = claveSaga(t.title);
    if (!clave) return;
    const i = vistas.findIndex((v) => mismaSaga(v.clave, clave));
    if (i < 0) return;
    if (--vistas[i].n <= 0) vistas.splice(i, 1);
  };
  return Object.assign(admite, { liberar });
}

// --- Etapa: Source (con buffer y relleno) ------------------------------------
// Consume los candidatos crudos ya pedidos (etapa 1), descarta los ya usados
// ANTES de enriquecer (que es lo caro: 1 request de providers por título),
// enriquece con margen, filtra a las plataformas y completa VISIBLE_CARDS.
// Los candidatos que sobran de una tanda se arrastran a la siguiente: recién
// cuando el pool se agota de verdad se pide UNA página extra a TMDB.
// Tope de tandas de enriquecido por riel. `tanda = ceil(faltan * 1.4)` se achica
// junto con `faltan` (mínimo 2), así que sin tope, con cobertura baja de
// plataformas, un género podía encadenar 10-20 round-trips SECUENCIALES (y cada
// providersOf puede costar hasta 8 s de timeout) × 6 géneros. Termina, pero la
// latencia de cola queda abierta. Con 4 vueltas se conserva el beneficio de
// arrastrar el pool sin dejar el peor caso sin techo.
//
// EL TOPE ESTABA CALIBRADO PARA EL EJE MÁS FÁCIL DE LLENAR Y ATABA AL MÁS
// PROFUNDO. Medido en audiencia el 2026-08-15: un día de `hondo` (página 4)
// terminaba con 21 tarjetas donde uno de `pop` terminaba con 39. La lectura
// obvia es que `hondo` es caro, y es al revés — ese día gastó 407 enriquecidos
// contra los 434 de un día de `pop`: le sobraron 27 de presupuesto SIN USAR. No
// quedaba corto por caro, quedaba corto porque el tope le cortaba el bucle antes
// de que llegara a gastar.
//
// (Ese comentario decía "los once rieles de género". Son SEIS: once son los
// rieles TOTALES del Home. Se corrige acá porque el número entra en cualquier
// cuenta de costo que alguien haga a partir de esto.)
//
// REVISADO CON DATOS al sumar los ejes a los rieles de género, que es el momento
// que este comentario dejaba marcado. **El tope no ata acá, y queda en 4.**
//
// Medido el 2026-08-16, día de `hondo` en accion/tv y drama/tv, con el tope en
// 1, 2, 4, 6 y 8: resultado IDÉNTICO en los cinco (120 tarjetas, 516 llamadas a
// TMDB). Que no cambie ni bajándolo a 1 es lo que dio la explicación: cada riel
// llena sus 20 tarjetas en UNA sola vuelta, pagando 28 enriquecidos.
//
// La diferencia con audiencia —donde el tope sí ataba— no es el eje: es el
// buffer. Un riel pide FETCH_BUFFER=3 páginas de entrada (~130-180 candidatos),
// así que una tanda de 28 le sobra para 20 lugares. Audiencia pide UNA página
// por vuelta, y por eso ahí el tope corta el bucle antes de llenar.
//
// O sea que la nota vieja se equivocaba en las dos cosas que afirmaba: no son
// once rieles sino seis, y el impacto acá no es mayor que en audiencia sino
// nulo. La constante que sí decide en esta superficie es FETCH_BUFFER.
//
// Se puede pisar por entorno solo para medir (`MAX_VUELTAS=6`); en producción
// manda la constante. El desglose por riel sale en el log `[home] VUELTAS`.
const MAX_VUELTAS = Number(process.env.MAX_VUELTAS) || 4;

// Kill switch de la rotación de ejes en los rieles de género: `EJES_RIELES=0`
// vuelve al camino viejo (popularidad, páginas 1-3) sin revertir ni deployar.
// Se lee en cada llamada a propósito, para poder medir las dos versiones en el
// mismo proceso.
const ejesEnRieles = () => process.env.EJES_RIELES !== "0";
// Nombre de la superficie de los rieles. Va con prefijo propio para que las
// claves de Redis se distingan de las del hero (`hero-<genero>-<eje>`) y de las
// de audiencia (`aud-<slug>-<eje>`).
const SUPERFICIE_RIEL = "riel";

// El bucle de armado, compartido por los rieles de género y por el de
// miniseries. Se extrajo cuando entró el segundo consumidor: son el mismo
// algoritmo —mezclar, descartar lo usado, enriquecer en tandas, rellenar— y
// duplicarlo habría dejado dos lugares donde ajustar el margen del 40%, el tope
// de vueltas y el arrastre del pool.
//
// `etiqueta` es lo que desplaza la semilla de la mezcla. Para los géneros sigue
// siendo el slug, así que el Home de siempre no se mueve ni un título.
//
// `desc` (sólo rieles de género): los ids que son descubrimiento en este pool y
// el piso. Con `activo: false` sólo cuenta, no toca la composición — es el
// interruptor `RIELES_DESCUBRIMIENTOS=0`, y los contadores siguen saliendo para
// poder comparar.
async function armarRiel(
  c: Contador, etiqueta: string, tipo: MediaType, providers: PlatformCode[], used: Set<string>,
  candidatos: RawTitle[], admite: ((t: UITitle) => boolean) | TopeSagas | undefined,
  limite: number, pedirPaginaExtra: () => Promise<RawTitle[]>,
  desc?: { ids: Set<number>; piso: number; activo: boolean },
): Promise<{ items: UITitle[]; gasto: GastoRiel }> {
  const esDesc = (t: { id: number }) => !!desc?.ids.has(t.id);
  const sup = supervivenciaVacia();
  const out: UITitle[] = [];
  let pagados = 0;
  // Mezcla determinística del día: sin esto el riel se lleva siempre los 20
  // primeros por popularidad, que es el orden en el que TMDB pone adelante a las
  // franquicias. Con 60 candidatos mezclados hay variedad real, y como la
  // semilla es la fecha, el Home sigue siendo el mismo durante todo el día.
  // La etiqueta entra en la semilla para que dos rieles con pools parecidos no
  // salgan en el mismo orden.
  const semilla = (dailySeed() + hashGenero(etiqueta)) >>> 0;
  const mezclar = (p: RawTitle[]) => pickDaily(p, p.length, semilla);
  let pool = mezclar(candidatos);
  let pedidaExtra = false;
  let vueltas = 0;
  const pedirExtra = async () => {
    pedidaExtra = true;
    return mezclar(await pedirPaginaExtra());
  };

  while (out.length < limite) {
    // Dedup sobre raw: contra lo ya usado por rieles anteriores y contra lo que
    // este mismo riel ya tomó en la tanda previa.
    pool = pool.filter((r) => !used.has(rawKey(r, tipo)));
    if (!pool.length) {
      if (pedidaExtra) break;
      pool = await pedirExtra();
      if (!pool.length) break;
      continue;
    }
    // El tope cuenta tandas de enriquecido (lo caro), no la recarga del pool.
    if (vueltas >= MAX_VUELTAS) break;
    vueltas++;
    // Margen del 40% para absorber lo que se caiga por el filtro de plataformas.
    const faltan = limite - out.length;
    const tanda = pool.slice(0, Math.ceil(faltan * 1.4));
    // Lo que no entró en la tanda NO se tira: queda en el pool para la vuelta
    // siguiente. Antes se descartaban ~12 candidatos ya pagados y se compraba
    // una página nueva para reemplazarlos.
    pool = pool.slice(tanda.length);
    pagados += tanda.length;
    const enriquecidos = await safe(c, `${etiqueta} enrich`, [] as UITitle[], () =>
      enrichRaw(tanda, tipo, providers));
    if (desc) contarSupervivencia(tanda, enriquecidos, esDesc, sup);
    out.push(...take(enriquecidos, used, faltan, admite));
    if (!pool.length && pedidaExtra) break;
  }
  if (!desc) return { items: out, gasto: { vueltas, pagados } };

  // --- Piso de descubrimientos (lib/descubrimientos.ts) ---------------------
  // Sólo reusa lo que quedó del pool del riel, en el orden de la mezcla del
  // día: ninguna página nueva de discover. Lo único que cuesta es enriquecer
  // los descubrimientos que hacen falta (con el mismo margen del 40%).
  const antes = out.filter(esDesc).length;
  const faltanDesc = desc.piso - antes;
  let items = out;
  let agregados = 0;
  let pagadosPiso = 0;
  if (desc.activo && faltanDesc > 0 && out.length) {
    const extraRaw = pool.filter((r) => esDesc(r) && !used.has(rawKey(r, tipo)))
      .slice(0, Math.ceil(faltanDesc * 1.4));
    if (extraRaw.length) {
      pagadosPiso = extraRaw.length;
      const extra = await safe(c, `${etiqueta} enrich piso`, [] as UITitle[], () =>
        enrichRaw(extraRaw, tipo, providers));
      contarSupervivencia(extraRaw, extra, esDesc, sup);
      const r = aplicarPisoDescubrimientos({
        items: out, extra, piso: desc.piso, esDesc, clave: keyOf, used,
        admite, liberar: admite && "liberar" in admite ? admite.liberar : undefined,
      });
      items = r.items;
      agregados = r.agregados;
    }
  }
  return {
    items,
    gasto: { vueltas, pagados: pagados + pagadosPiso, desc: { antes, agregados, pagadosPiso, sup } },
  };
}

function genreRail(
  c: Contador, genre: string, tipo: MediaType, providers: PlatformCode[], used: Set<string>,
  candidatos: RawTitle[], admite: TopeSagas,
  desde = 1, eje: Eje | null = null,
): Promise<{ items: UITitle[]; gasto: GastoRiel }> {
  // La página extra es la SIGUIENTE a la ventana que ya se pidió, y se pide una
  // sola vez. Con ejes esa ventana no arranca siempre en la 1: `hondo` empieza
  // en la 4, así que ya trajo 4-6 y su extra es la 7. Pedir la 4 fija le habría
  // dado candidatos que ya tenía, y al riel más profundo —el único que necesita
  // el fallback— lo habría dejado sin él.
  //
  // Exclusiones del riel (lib/categories.ts → EXCLUSIONES_RIEL; hoy sólo
  // Terror fuera de Drama en películas). Van DOS veces y a propósito: como
  // `sinGeneros` de la receta —TMDB las saca con `without_genres`, así que ni la
  // ventana, ni la paginación, ni la página extra las traen, y el hash nuevo de
  // la receta no reusa pools cacheados con la vieja— y como filtro sobre los
  // `genre_ids` que ya trae el crudo, por si algo llegara armado con otra
  // receta. Ninguna de las dos cuesta una llamada a TMDB.
  const sinRiel = excluidosDelRiel(genre, tipo);
  const pedirExtra = () =>
    safe(c, `genre:${genre} página extra`, [] as RawTitle[], async () => filtrarRiel(genre, tipo,
      await categoryCandidates({
        tipo, genre, providers, startPage: desde + FETCH_BUFFER, pages: 1, scope: "home",
        ...(sinRiel.length ? { sinGeneros: sinRiel } : {}),
        // Se reusa el eje ya resuelto (`ejeFijo`) en vez de volver a elegirlo:
        // la extra tiene que ser la página siguiente de LA MISMA receta, y
        // además así no se vuelve a correr la verificación del guard.
        ...(eje ? { superficie: SUPERFICIE_RIEL, ejeFijo: eje } : {}),
      })));
  // Descubrimientos: se clasifican sobre la ventana YA filtrada por las
  // exclusiones del riel, que es el pool real de este riel hoy. La página extra
  // de fallback no se clasifica (sus títulos cuentan como normales). La fecha es
  // `hoyAR()`, así que con `YUMP_FECHA` la clasificación también queda clavada.
  const ventana = filtrarRiel(genre, tipo, candidatos);
  const ids = idsDescubrimiento(ventana, tipo, hoyAR(), cfgDescubrimientos());
  return armarRiel(
    c, genre, tipo, providers, used, ventana, admite, VISIBLE_CARDS, pedirExtra,
    { ids, piso: pisoDescubrimientos(VISIBLE_CARDS), activo: descubrimientosActivos() },
  );
}

// --- Riel "Miniseries para ansiosos" ----------------------------------------
// Series cortas con una historia cerrada, para el que no quiere comprometerse
// con varias temporadas. La consulta, el piso, el interruptor y el guard final
// viven en lib/miniseries.ts (módulo puro, con tests); acá va solo el cableado
// al pipeline del Home. Los números que respaldan cada decisión están en
// docs/medidas/2026-08-21-miniseries-*.json.
//
// Nombre de la superficie: prefijo propio para que las claves de Redis se
// distingan de las del hero (`hero-…`), las de audiencia (`aud-…`) y las de los
// rieles de género (`riel-…`).
const SUPERFICIE_MINI = "riel-mini";

// Lo que se le pide a `candidatosDeSuperficie`. Es una función y no una
// constante porque el kill switch de ejes se lee en cada llamada.
function fuenteMiniseries(providers: PlatformCode[]) {
  return {
    ...consultaMiniseries(),
    providers,
    startPage: 1,
    pages: FETCH_BUFFER,
    ...(ejesEnRieles() ? { superficie: SUPERFICIE_MINI } : {}),
  };
}

function miniseriesRail(
  c: Contador, providers: PlatformCode[], used: Set<string>,
  candidatos: RawTitle[], desde: number, eje: Eje | null,
): Promise<{ items: UITitle[]; gasto: GastoRiel }> {
  const pedirExtra = () =>
    safe(c, "miniseries página extra", [] as RawTitle[], () =>
      categoryCandidates({
        ...fuenteMiniseries(providers),
        startPage: desde + FETCH_BUFFER, pages: 1,
        ...(eje ? { superficie: SUPERFICIE_MINI, ejeFijo: eje } : {}),
      }));
  // Sin tope de sagas: medido sobre 7 días, la mezcla diaria ya deja la
  // concentración de franquicia en 0-5 de 20 (sin mezclar llegaba a 7). Y el
  // tope no la agarraría igual: "Bruja Escarlata y Visión" y "Ojo de Halcón" no
  // comparten ninguna palabra, que es de lo único que se agarra `claveSaga`.
  return armarRiel(
    c, MINISERIES_KEY, "tv", providers, used, candidatos, undefined, VISIBLE_CARDS, pedirExtra,
  );
}

// --- Etapas reservadas (hoy identidad) --------------------------------------
// Puntos de extensión ya cableados en el pipeline para no tener que volver a
// tocar la estructura cuando se implementen. NO implementar todavía.
function rotate(rails: HomeRail[]): HomeRail[] { return rails; }
function personalize(rails: HomeRail[]): HomeRail[] { return rails; }

// --- Pipeline ---------------------------------------------------------------
export async function composeHome(opts: {
  providers: PlatformCode[];
  types?: Record<string, MediaType>;
}): Promise<HomePayload> {
  const { providers } = opts;
  const types = opts.types ?? {};
  const used = new Set<string>();
  // Contador de fuentes caídas, compartido por todos los `safe` de este request.
  const c: Contador = { fallos: 0 };

  if (!providers.length) {
    return { hero: [], rails: [], sinPlataformas: true, fallos: 0, degradado: false };
  }

  // Tipo activo de cada riel de género, resuelto antes de pedir nada (define el
  // endpoint de discover de cada uno).
  const generosTipo = HOME_GENRES.map((g) => ({ g, tipo: types[g] ?? defaultTypeFor(g) }));
  // "Últimos lanzamientos" tiene su propia clave de riel, `ultimos`, y su
  // default es "movie": el Home que ve alguien que nunca tocó el selector es
  // exactamente el de antes.
  const tipoUltimos: MediaType = types["ultimos"] ?? "movie";

  // === Etapa 1: todas las fuentes en paralelo ===============================
  // Nadie de acá lee `used`, así que el orden de resolución no afecta la salida.
  const [heroRaw, latestP1, votadosPool, cargoPool, generosRaw, miniRaw, familyPool, animePool] =
    await Promise.all([
      // Hero "Para vos hoy" — prioridad más alta, reserva sus títulos.
      // Solo el estado base (genre=todos, offset=0): los chips y "Mostrame otras"
      // son exploración puntual y no rearman el Home.
      safe(c, "hero", [] as UITitle[], async () =>
        (await recommendations({ tipo: "all", providers, n: 6, offset: 0 })).items),
      // Últimos lanzamientos. AHORA CON TOGGLE: el default sigue siendo "movie",
      // así que el Home inicial no cambia. En "tv" la fuente es otra —mezcla el
      // discover regional con candidatos por red oficial— porque el regional no
      // devuelve los estrenos cuyo dato de AR TMDB todavía no tiene (ver
      // lib/ultimos.ts). La página 2 es fallback y NO se prefetchea.
      safe(c, "ultimos p1", [] as UITitle[], () => latestReleases(providers, tipoUltimos, 1)),
      // Votos: se pide el conjunto AMPLIO (hasta VOTED_ROWS filas) para que el
      // dedup tenga de dónde rellenar. El corte final lo hace `take` acá abajo.
      safe(c, "mas-votados", [] as UITitle[], () => mostVoted(providers, VOTED_DAYS, VOTED_ROWS)),
      safe(c, "hacete-cargo", [] as UITitle[], () => mostPanned(providers, VOTED_DAYS, VOTED_ROWS)),
      // Candidatos crudos de cada riel de género. Crudos = sin providersOf:
      // enriquecer sí depende de `used` y va en etapa 2.
      //
      // El eje rota por día (`superficie: "riel"`). Es la última superficie del
      // Home que pedía siempre popularidad páginas 1-3, o sea la más grande y la
      // que menos variedad daba: Sci-fi tiene ~400 películas elegibles y el riel
      // mostraba 20 del mismo top, todos los días. `candidatosDeSuperficie`
      // devuelve además QUÉ eje tocó y desde qué página, que el riel necesita
      // para su página extra de fallback.
      Promise.all(generosTipo.map(({ g, tipo }) =>
        safe(c, `genre:${g} candidatos`, vacioDeSuperficie, () =>
          candidatosDeSuperficie({
            tipo, genre: g, providers, startPage: 1, pages: FETCH_BUFFER, scope: "home",
            // La misma receta que la página extra de `genreRail` (ver allí).
            ...(excluidosDelRiel(g, tipo).length ? { sinGeneros: excluidosDelRiel(g, tipo) } : {}),
            ...(ejesEnRieles() ? { superficie: SUPERFICIE_RIEL } : {}),
          })))),
      // Miniseries. Se pide SIEMPRE que el riel esté encendido, en paralelo con
      // el resto: como nadie de esta etapa lee `used`, pedirlo acá no cambia lo
      // que toma después. Con el kill switch apagado no se pide nada.
      rielMiniseriesActivo()
        ? safe(c, "miniseries candidatos", vacioDeSuperficie, () =>
          candidatosDeSuperficie(fuenteMiniseries(providers)))
        : Promise.resolve(vacioDeSuperficie),
      // Audiencia. NO se toca su lógica (lib/audience.ts): se consume su salida y
      // solo se deduplica. Devuelve movie+tv mergeados (~40), hay margen.
      // LIMITACIÓN: a diferencia de los votos y de los rieles de género, acá no
      // hay un "conjunto más amplio" que pedir — audienceTitles trae una sola
      // página fija por tipo y no acepta paginado. Si el dedup se lleva muchos,
      // estos dos carruseles se acortan y no hay con qué rellenarlos.
      safe(c, "family", [] as UITitle[], () => audienceTitles("family", providers)),
      safe(c, "adult-anime", [] as UITitle[], () => audienceTitles("adult-anime", providers)),
    ]);

  // === Etapa 2: take() en el orden de prioridad del Home =====================
  // Estrictamente secuencial: cada `take` reserva en `used` y se lo quita a los
  // de abajo. Este orden ES la prioridad visual.

  // 1. Hero.
  const hero = take(heroRaw, used, 6);

  // 2. Últimos lanzamientos. Si el hero ya reservó títulos de la página 1, se
  //    rellena con la página 2 (como mucho una vuelta de fallback).
  const latest = take(latestP1, used, VISIBLE_CARDS);
  // Página 1 vacía = no hay más resultados; pedir la 2 sería un request al pedo.
  if (latestP1.length && latest.length < VISIBLE_CARDS) {
    const p2 = await safe(c, "ultimos p2", [] as UITitle[], () => latestReleases(providers, tipoUltimos, 2));
    latest.push(...take(p2, used, VISIBLE_CARDS - latest.length));
  }

  // 3. Votos. Modo "filter": la lista es mixta movie+tv y el cliente acota por
  //    tipo, así que acá NO se corta a VISIBLE_CARDS por tipo.
  const votados = take(votadosPool, used, VISIBLE_CARDS * 2);
  const cargo = take(cargoPool, used, VISIBLE_CARDS * 2);

  // 4. Rieles de género, en orden. Cada uno deduplica contra todo lo anterior y
  //    enriquece solo lo que va a mostrar (por eso este tramo sigue en serie).
  //
  //    El tope por saga es UNO SOLO para los seis, no uno por riel. Con un tope
  //    por riel, Marvel metía dos Spider-Man en Acción y otros dos en Sci-fi:
  //    cada riel cumplía y el Home igual quedaba lleno de lo mismo. Como los
  //    superhéroes están en los dos géneros, el tope tiene que contar a nivel
  //    Home. El orden de HOME_GENRES decide quién se queda con qué: Acción va
  //    primero, así que Sci-fi ve lo que Acción no usó.
  const generos: HomeRail[] = [];
  const gasto: string[] = [];
  const descub: string[] = [];
  const admiteSaga = topeDeSagas();
  for (let i = 0; i < generosTipo.length; i++) {
    const { g, tipo } = generosTipo[i];
    const fuente = generosRaw[i];
    const riel = await genreRail(
      c, g, tipo, providers, used, fuente.candidatos, admiteSaga,
      fuente.startPage, fuente.eje,
    );
    gasto.push(`${g}=${riel.gasto.vueltas}v/${riel.gasto.pagados}`);
    const d = riel.gasto.desc;
    // `accion/movie=3+3/20 piso=9 n=20/24 d=7/8`: 3 descubrimientos del armado
    // de siempre + 3 del piso, de 20 tarjetas; el piso pagó 9 enriquecidos; de
    // los normales pagados sobrevivieron 20 de 24 y de los descubrimientos 7 de 8.
    if (d) {
      descub.push(`${g}/${tipo}=${d.antes}+${d.agregados}/${riel.items.length} piso=${d.pagadosPiso} ` +
        `n=${d.sup.normal.sobreviven}/${d.sup.normal.pagados} d=${d.sup.desc.sobreviven}/${d.sup.desc.pagados}`);
    }
    generos.push({
      key: `genre:${g}`,
      genre: g,
      items: riel.items,
      typeToggle: "refetch",
      shelfKey: g,
      activeType: tipo,
      seeAllHref: `/categoria/${g}?tipo=${tipo}`,
    });
  }

  // 4.b Miniseries. Va DESPUÉS de los seis rieles de género —o sea, debajo de
  //     "Documental"— y antes de los dos de audiencia. Esa posición ES su
  //     prioridad de dedup: se lleva lo que los de arriba no usaron y le puede
  //     sacar títulos a los de abajo.
  //
  //     Medido 7 días con n,d,m: no les saca NINGUNO. Con animación e infantil
  //     ya excluidos de este riel no hay intersección posible con "Para toda la
  //     familia" ni con "Animación para adultos", que son los únicos dos que
  //     quedan debajo. Sin esa exclusión les sacaba hasta 2 tarjetas por día, y
  //     ahí duele: `audienceTitles` trae una sola página y no tiene con qué
  //     rellenar.
  let mini: UITitle[] = [];
  if (rielMiniseriesActivo()) {
    const riel = await miniseriesRail(
      c, providers, used, miniRaw.candidatos, miniRaw.startPage, miniRaw.eje,
    );
    gasto.push(`${MINISERIES_KEY}=${riel.gasto.vueltas}v/${riel.gasto.pagados}`);
    // Guard final: nada que no sea serie, nada fuera de las plataformas, nada
    // repetido. Lo que descarte se loguea — un guard silencioso esconde el bug
    // que tendría que delatar.
    mini = soloMiniseries(riel.items, providers, (m) =>
      console.error(`[home] miniseries: descartado — ${m}`));
    // Lo que el guard descarta se libera de `used`: `take` ya lo había
    // reservado, y dejarlo reservado sería quitárselo a un riel de abajo por un
    // título que este riel ni siquiera muestra.
    if (mini.length < riel.items.length) {
      const publicados = new Set(mini.map(keyOf));
      for (const t of riel.items) if (!publicados.has(keyOf(t))) used.delete(keyOf(t));
    }
    // Debajo del piso el riel no se muestra, y sus títulos se DEVUELVEN al pozo:
    // si quedaran reservados en `used`, un riel que ni siquiera se ve le estaría
    // robando tarjetas a "Para toda la familia" y a "Animación para adultos",
    // que son los dos que no tienen con qué rellenar.
    if (!alcanzaElPiso(mini.length)) {
      console.log(`[home] miniseries: ${mini.length} < ${MINISERIES_PISO}, se oculta`);
      for (const t of mini) used.delete(keyOf(t));
      mini = [];
    }
  }

  // 5. Audiencia.
  // Con Crunchyroll SOLA el Home entero ya es anime (los rieles de género no lo
  // filtran, ver excludedGenres), así que un carrusel "Animación para adultos"
  // sería una repetición de lo mismo con otro título. Con Crunchyroll + otra
  // plataforma sí se mantiene: Max y Netflix también tienen animación adulta.
  const ocultarAnime = soloAnimePlatform(providers);
  const family = take(familyPool, used, AUDIENCE_CARDS);
  const anime = ocultarAnime ? [] : take(animePool, used, AUDIENCE_CARDS);

  const rails: HomeRail[] = [
    // "Ver todas" lleva el tipo activo: entrar a la lista completa desde el riel
    // en Series tiene que abrir en Series.
    {
      key: "ultimos", title: "Últimos lanzamientos", items: latest,
      seeAllHref: `/lista/ultimos?tipo=${tipoUltimos}`,
      typeToggle: "refetch", shelfKey: "ultimos", activeType: tipoUltimos,
    },
    { key: "mas-votados", title: "Lo más votados", items: votados, seeAllHref: "/lista/mas-votados", typeToggle: "filter", shelfKey: "mas-votados", activeType: types["mas-votados"] ?? "movie" },
    { key: "hacete-cargo", title: "No gustaron", items: cargo, seeAllHref: "/lista/hacete-cargo", typeToggle: "filter", shelfKey: "hacete-cargo", activeType: types["hacete-cargo"] ?? "movie" },
    ...generos,
    // Un riel sin ítems se auto-oculta en el cliente (Shelf, `minItems`), así
    // que el caso "no llegó al piso" y el caso "kill switch apagado" se ven
    // igual: sin riel. No hay estado vacío posible.
    // "Ver todas" viaja SOLO cuando el riel viaja: si no llegó al piso o el kill
    // switch lo apagó, no hay riel, así que no hay enlace suelto ni hueco.
    ...(mini.length
      ? [{ key: MINISERIES_KEY, title: MINISERIES_TITULO, items: mini, seeAllHref: MINISERIES_LISTA_HREF }]
      : []),
    { key: "family", title: "🍿 Para toda la familia", items: family, seeAllHref: "/lista/familia" },
    ...(ocultarAnime
      ? []
      : [{ key: "adult-anime", title: "🎬 Animación para adultos", items: anime, seeAllHref: "/lista/anime-adulto" }]),
  ];

  // Vueltas y títulos enriquecidos por riel. Es el dato con el que se calibra
  // MAX_VUELTAS, y el único que distingue "el tope me cortó" de "llené y salí".
  console.log(`[home] VUELTAS ${gasto.join(" ")} (tope ${MAX_VUELTAS})`);
  console.log(`[home] DESCUBRIMIENTOS ${descubrimientosActivos() ? "piso" : "apagado"} ${descub.join(" ")}`);
  if (c.fallos) console.error(`[home] payload degradado: ${c.fallos} fuente(s) caída(s)`);

  // Un fallo de la reparación de idioma degrada el payload IGUAL que una fuente
  // caída. Si no, el Home entero quedaría cacheado 6 h como "completo" con
  // títulos sin reparar adentro, y nadie volvería a intentar hasta que expire.
  // `cachedIf` no guarda los payloads degradados, así que el próximo request
  // rearma y reintenta.
  const mi = metricasIdiomaActuales();
  const fallosIdioma = mi?.fallos ?? 0;
  if (fallosIdioma) {
    console.error(`[home] payload degradado: ${fallosIdioma} fallo(s) de reparación de idioma`);
  }
  return {
    hero, rails: personalize(rotate(rails)),
    fallos: c.fallos + fallosIdioma,
    degradado: c.fallos > 0 || fallosIdioma > 0,
  };
}

// --- Cache del payload compuesto --------------------------------------------
// Los `cached()` de abajo (enrich.ts) evitan los ~300 pedidos a TMDB, pero no
// el costo de rearmar: cada request sigue haciendo cientos de round-trips a
// Upstash, que vive fuera de Vercel. Medido en producción, ese piso eran ~2.9 s
// con TODO cacheado (y ~5.2 s en frío). Guardando el payload ya compuesto, la
// segunda visita es un solo GET a Redis.
//
// La salida es idéntica para todos los que pidan lo mismo el mismo día:
// `personalize()` sigue siendo identidad y el hero usa la semilla compartida.
// Si algún día el Home se personaliza de verdad, esta clave deja de alcanzar.
//
// Las claves las construye lib/home-instante.ts a partir de UN instante
// capturado al entrar en `homePayload` (Etapa 2): el día, la semilla, las cinco
// claves y la clave del vuelo salen de la misma lectura del reloj. Recibe la
// lista y los tipos YA CANÓNICOS (lib/canonizar-home.ts): plataformas en
// minúsculas, del catálogo, sin repetir, ordenadas y acotadas; tipos sólo de
// rieles conocidos y sólo los que difieren de su default. Así "n,d,m", "d,m,n",
// "N,,d,M" y "n,zzz,d,m" son la misma clave, y `t` ausente es la misma clave
// que `t=accion:movie` (y que las siete claves en default que manda el
// cliente). Etapa 1 de capacidad, #18.
//
// La versión de la clave (`VERSION_HOME`, lib/claves.ts) se sube cuando cambia
// el CONTENIDO del payload, no su forma: si no, lo que ya está cacheado sigue
// sirviéndose hasta que expire el TTL (6 h) y el cambio "no se ve" después de
// deployar.
// v2 = ventana de votos de 7 a 90 días.
// v3 = el riel "Hacete cargo" pasó a llamarse "No gustaron". Los TÍTULOS de
//      los rieles viajan dentro del payload, así que cambiar un texto de la
//      interfaz es cambiar el contenido: sin subir la versión, el nombre
//      viejo se sigue sirviendo hasta 6 h después del deploy.
// v4 = entró el riel "Miniseries para ansiosos". Es un riel más en el payload
//      y además corre el dedup: los de abajo pueden quedar distintos aunque
//      nadie los toque. Un payload v3 cacheado no lo tiene, y sin subir la
//      versión el riel "no aparecía" hasta 6 h después del deploy.
// v5 = ese riel sumó su "Ver todas" (`seeAllHref`). Son 30 bytes y ninguna
//      tarjeta más, pero es contenido del payload igual: sin subir la versión
//      el botón no aparecía hasta 6 h después. Mismo caso que v3.
// v6 = "Últimos lanzamientos" estrenó selector Películas/Series (ver lib/claves.ts).
function clavesDeLaSolicitud(providers: PlatformCode[], types: Record<string, MediaType>): ClavesDelHome {
  const instante = instanteHome();
  return clavesDelHome(instante, [...providers].sort().join(","), claveDeTipos(types));
}

// El vuelo compartido del Home (Etapa 1, #17): N solicitudes simultáneas a la
// misma clave con caché fría = UNA composición, por proceso. Es de módulo
// porque el mapa de promesas en vuelo tiene que ser uno por proceso. Ver
// lib/home-vuelo.ts; NO se aplica a cached/cachedIf.
//
// Etapa 2 (#17): lo que resuelve el LÍDER ya no es `cachedLocIf` (que
// escribiría la fresca sin fencing) sino la secuencia con TURNO distribuido y
// ÚLTIMO BUENO de lib/home-servir.ts: una composición por clave ENTRE
// instancias, el Home anterior servido en tiempo de HIT mientras uno
// reconstruye, y ninguna escritura del Home fuera de PUBLICAR/ENFRIAR. El
// seguidor local sigue recibiendo el resultado entero del líder, con su
// verdicto adentro, y nunca escribe. Un payload degradado se DEVUELVE pero no
// se publica (enfría); "sin plataformas" no se publica y no cuesta nada.
//
// El propietario del turno identifica esta instancia y esta composición
// (§3.1): Vercel no expone un id de instancia estable al runtime. El UUID va
// COMPLETO: la identidad del propietario es parte del fencing (RENOVAR,
// PUBLICAR, ENFRIAR y LIBERAR comparan contra ella) y no se recorta
// (auditoría de Codex sobre fb3a3f1; lib/home-turno-cableado.test.ts lo fija).
const INSTANCIA = randomUUID();
let composicionesDeEsteProceso = 0;
// Etapa 3.c.1: con la pausa encendida, la adquisición es el script TOMAR
// (pausa + SET NX atómicos, §40.5); con TMDB_PAUSA_429=0, el SET NX de siempre.
const CFG_TURNO = pausaActiva(process.env) ? { pausa: { clave: CLAVES_PAUSA.pausa } } : {};
const turnoHome = crearTurno(opsTurnoHome, CFG_TURNO);
// La readquisición tras la pausa (3.c.1, auditoría sobre 1403ae4): el mismo
// TOMAR atómico, por el cliente acotado y bajo UN plazo compartido; vencido, no
// queda ni sale ningún comando y el resultado es indeterminado.
const turnoAcotadoHome = crearTurno(opsTurnoAcotadoHome, CFG_TURNO);
/** El contexto de una solicitud del Home: sus cinco claves más el plazo absoluto (§46) y el comienzo real de la ruta (§47). */
type ContextoHome = ClavesDelHome & { inicioRuta: number; plazo: number };
/** La métrica `rechazadas` del contexto actual (llamadas que la pausa no dejó salir); 0 fuera de un scope. */
function rechazadasHastaAhora(): number { let n = 0; anotar((m) => { n = m.tmdb.rechazadas; }); return n; }
// El vuelo coordina SOLO por la clave fresca; las otras cuatro claves y el DÍA
// de la generación viajan como contexto de cada solicitud —todo derivado del
// mismo instante— y el resolver usa lo del líder (misma clave = mismas cinco
// claves y mismo día). Sin mapas de módulo: nada que retener. Y sin volver a
// leer el reloj acá: con la medianoche entre la clave y el día, el fencing
// diario quedaría del lado equivocado.
// --- Etapa 3.b: "último bueno primero", la composición en fondo -------------
// Cuando el líder tiene un UB, `servirConTurno` responde el UB y deja la
// composición registrada en `waitUntil`. El fondo corre con SUS PROPIOS cuatro
// contextos —idioma, métricas, ejes y señal—, así que no toca las métricas de
// la solicitud (cuya línea `[home]` ya salió y queda congelada) ni las de otra
// solicitud concurrente, y termina con su propia línea `[home-fondo]`, con la
// misma clave y el mismo propietario para correlacionar. Un fallo al armar o
// escribir esa línea se traga: la publicación ya ocurrió antes. Si Vercel mata
// el proceso (corte a `maxDuration` desde el inicio de la solicitud) no hay
// línea: ese estado no es observable; el turno vence solo y el pedido
// siguiente lo retoma (§33.3).
// La composición arranca DESPUÉS de que la ruta construyó su respuesta: la
// compuerta la abre `conFrontera` en app/api/home/route.ts (lib/fondo-frontera.ts).
// Etapa 3.c.1 (§47/§48): el fondo tiene DOS límites absolutos —el interno,
// 50 s desde que empieza, y el externo, `maxDuration` de la ruta desde el
// COMIENZO REAL de la solicitud menos el margen de cierre— y la señal dura
// exactamente hasta el efectivo. Con eso, un fondo que arranca tarde (lectura
// previa o adquisición lentas) no cree tener 50 s que Vercel no le va a dar.
// `iniciar` recibe el plazo efectivo: si no le alcanza para componer y
// publicar, no compone (`fondo no-iniciado-presupuesto`). La señal corta
// TMDB/Supabase; lo ya enviado a Redis completa o pierde su respuesta (§48).
const programadorDeFondo = crearProgramadorDeFondo({ registrar: waitUntil, compuerta: compuertaDeFondo, ...estadoDelFondo(process.env) });
function programarComposicionEnFondo(clave: string, iniciar: (senal?: AbortSignal, plazoEfectivo?: number) => Promise<void>, inicioRuta: number): boolean {
  return programadorDeFondo(async () => {
    const t0 = Date.now();
    const inicioFondo = t0;
    const { plazoEfectivo, limitadoPor } = plazosDelFondo(inicioRuta, inicioFondo, CONSTANTES);
    const senalFondo = AbortSignal.timeout(Math.max(0, plazoEfectivo - inicioFondo));
    const { res: { res: { ejes }, metricas }, metricas: mIdioma } =
      await withMetricasIdioma(() => withMetricas(() => conRegistroDeEjes(() => conSenal(senalFondo, () => iniciar(senalFondo, plazoEfectivo)))));
    try {
      console.log(lineaHome(metricas, Date.now() - t0, clave).replace(/^\[home\]/, "[home-fondo]") + ` | plazo ${limitadoPor} +${plazoEfectivo - inicioRuta}ms desde la ruta`);
      console.log(`[home-fondo] [idioma] fallback: ${mIdioma.llamadas} llamadas | ${mIdioma.lotesConRotos} lotes con rotos | ${mIdioma.titulosReparados} títulos reparados | ${mIdioma.fallos} fallos`);
      if (ejes.size) console.log(`[home-fondo] EJES ${[...ejes].map(([s, e]) => `${s}=${e}`).join(" ")}`);
    } catch (e) {
      console.error("[home-fondo] no se pudo escribir la línea terminal (la composición ya terminó):", e);
    }
  });
}

const servirHome = crearVueloHome<HomePayload, ClaveLocalizada, ContextoHome>({
  // Etapa 3.c.1 (auditorías sobre 6fc63b5 y d322282): con la pausa LOCAL
  // vigente la lectura previa va por el LECTOR ACOTADO (cliente aparte, sin
  // reintentos, señal de 1 s por petición: cancela de verdad, no queda nada
  // reintentando); lo que no llega se da por ausente y el resolver decide (UB
  // acotado o 503). Sin pausa, la lectura de siempre con el cliente principal.
  leer: (clave) => (pausaTmdb.vigente() > 0 ? leerAcotadasHome<HomePayload>([clave]).then((v) => v[0] ?? null) : backendCache.leer<HomePayload>(clave)),
  resolver: (_clave, producir, claves) => servirConTurno<HomePayload>({
    claves,
    propietario: `${INSTANCIA}:${process.pid}:${++composicionesDeEsteProceso}`,
    dia: claves.dia,
    ttl: { fresca: TTL.home, ub: TTL.homeUltimoBueno },
    leer: (claves) => leerVarias<HomePayload>(claves),
    leerAcotada: (claves) => leerAcotadasHome<HomePayload>(claves),
    turno: turnoHome,
    tomarAcotado: (p, senal) => conPlazoRedis(senal, () => turnoAcotadoHome.tomar(p, { senal })),
    // Lo producido se anota acá (fuentes caídas, degradado) para que la línea
    // del FONDO (3.b) lo muestre: en el fondo nadie ve el payload producido —
    // con UB, `componer` sirve el UB y descarta el degradado—. En la solicitud,
    // homePayload vuelve a fijar estos dos campos con lo que SIRVIÓ.
    // Etapa 3.c.1: `pausada` = alguna llamada a TMDB de ESTA composición salió
    // rechazada por la pausa (delta de la métrica `rechazadas`, que anota
    // lib/tmdb.ts en el mismo contexto): el resultado está mutilado por un 429
    // aunque la pausa ya haya vencido al devolver, y se trata como cancelado.
    producir: async () => {
      const rechazadasAntes = rechazadasHastaAhora();
      const valor = await producir();
      anotar((m) => { m.home.fuentesCaidas = valor.fallos; m.home.degradado = !!valor.degradado; });
      return { valor, fallo: !!valor.degradado, pausada: rechazadasHastaAhora() > rechazadasAntes };
    },
    publicable: (v) => !v.sinPlataformas,
    vacio: (motivo, extra) => ({ hero: [], rails: [], fallos: 0, degradado: true, motivo, ...(extra ? { reintentarEnMs: extra.reintentarEnMs } : {}) }),
    // La señal del líder: el resolver corre en su contexto async.
    senal: senalActual() ?? undefined,
    // Etapa 3.c.1: el plazo absoluto y el comienzo real de la ruta (§46/§47), del contexto del líder; la pausa del proceso.
    plazo: claves.plazo,
    inicioRuta: claves.inicioRuta,
    pausa: pausaTmdb,
    // El propietario lo anota el propio `iniciar` en las métricas del fondo.
    programarEnFondo: (iniciar) => programarComposicionEnFondo(claves.fresca, iniciar, claves.inicioRuta),
  }),
});

export async function homePayload(opts: {
  /** Crudos, como llegan de la query: acá se canonizan. */
  providers: readonly string[];
  types?: Record<string, string>;
}): Promise<HomePayload> {
  // Canonizar ANTES de todo: la misma lista va a la clave y al contenido. Con
  // sólo normalizar la clave, dos entradas equivalentes compartirían clave con
  // contenidos distintos, que es peor que dos claves.
  const providers = canonizarProviders(opts.providers);
  const types = canonizarTipos(opts.types);
  // UN instante para toda la solicitud: el día, la semilla, las cinco claves y
  // la clave del vuelo (`claves.fresca`) salen de la misma lectura del reloj.
  // Las cinco claves y el día viajan con la solicitud como contexto del vuelo.
  const claves = clavesDeLaSolicitud(providers, types);
  const key = claves.fresca;
  // Una línea al ENTRAR y otra al salir: la diferencia entre las dos es la
  // cantidad de solicitudes que siguen corriendo. Abortar el `fetch` del lado
  // del cliente no cancela este handler, y sin esta línea eso es invisible.
  console.log(`[home] pedido ${key}`);

  // Tasa de aciertos del cache: la métrica que ningún panel da y que para esta
  // app es la que más importa. Rearmar cuesta 400-700 comandos de Redis y
  // servir del cache cuesta 1, así que si la tasa es baja el consumo se dispara
  // sin que suba el tráfico. Una tasa baja significa que los usuarios tienen
  // combinaciones de plataformas muy distintas, y eso NO se arregla con el TTL.
  //
  // Se anota en el contador de la solicitud (lib/metricas.ts): HIT o MISS es
  // lo que decidió el resolver, y la COMPOSICIÓN se cuenta aparte, donde corre
  // composeHome. No se deduce una de la otra: en cuanto haya single-flight, un
  // MISS que espera una composición ajena no va a ser una composición propia.
  // Se lee en los logs de Vercel filtrando por "[home]".
  const t0 = Date.now();

  // El scope de métricas envuelve TODO el armado, no solo el `cachedIf`: lo que
  // interesa medir son los cientos de lecturas que dispara composeHome adentro.
  // Métricas de idioma POR REQUEST, con el mismo mecanismo que el cache: con un
  // contador de módulo, dos Homes simultáneos en la misma instancia se
  // reiniciarían los números entre sí.
  // El productor: sólo lo ejecuta el LÍDER del vuelo, en su propio scope, así
  // que la composición se le cuenta a él y a nadie más.
  const producirHome = async (): Promise<HomePayload> => {
    anotar((m) => { m.home.cache = "miss"; m.home.composiciones += 1; });
    // Los fallos de disponibilidad cuentan como degradación del payload: un
    // Home con títulos en gris porque Supabase parpadeó no puede quedar
    // congelado 6 h para todos. Y desde la Etapa 3.a (H2), TAMBIÉN los
    // descartes por título de causa TMDB —un riel corto por un 429 en algunos
    // `watch/providers`— que hasta acá salían con `degradado: false` y se
    // publicaban 6 h como fresca y 36 h como último bueno. Un payload
    // degradado no se publica: ENFRIAR + último bueno (Etapa 2).
    const { res, fallos, fallosDisponibilidad, fallosTmdb } = await withFallosDeFuentes(
      () => composeHome({ providers, types }),
    );
    anotar((m) => { m.home.descartesTmdb = fallosTmdb; });
    if (!fallos) return res;
    if (fallosDisponibilidad) console.error(`[home] payload degradado: ${fallosDisponibilidad} fallo(s) de disponibilidad`);
    if (fallosTmdb) console.error(`[home] payload degradado: ${fallosTmdb} descarte(s) por error de TMDB`);
    return { ...res, fallos: res.fallos + fallos, degradado: true };
  };
  // El deadline de la solicitud (Etapa 2, §3.8): una señal real que corta la
  // espera, la renovación del turno y las llamadas a TMDB y Supabase. Lo que
  // no corta son los reintentos del SDK de Redis (promesa reducida).
  // Etapa 3.c.1 (§46): junto con la señal nace el PLAZO ABSOLUTO, del mismo
  // instante y con la misma duración, ANTES de la lectura previa del caché
  // (crearVueloHome.servir): todo presupuesto es `plazo − ahora`, y la lectura
  // previa también consume. `inicio` es además el comienzo real de la ruta
  // para el techo externo del fondo (§47).
  const inicio = Date.now();
  const senal = AbortSignal.timeout(CONSTANTES.PRESUPUESTO_REQUEST_MS);
  const contexto: ContextoHome = { ...claves, inicioRuta: inicio, plazo: inicio + CONSTANTES.PRESUPUESTO_REQUEST_MS };
  const { res: { res: { res: payload, ejes }, metricas }, metricas: mIdioma } =
    await withMetricasIdioma(() => withMetricas(() => conRegistroDeEjes(() => conSenal(senal, () => servirHome(claves.fresca, producirHome, contexto)))));
  if (metricas.home.cache === null) metricas.home.cache = "hit";
  metricas.home.degradado = !!payload.degradado;
  metricas.home.fuentesCaidas = payload.fallos;

  // La clave va en el log a propósito: contando claves distintas se ve cuánto
  // se fragmenta el cache por combinación de plataformas y por toggles.
  // COMPARTIDA = esperó la composición de otra solicitud (single-flight).
  console.log(`[home] ${metricas.home.cache === "hit" ? "HIT " : metricas.home.cache.toUpperCase()} ${key}`);
  console.log(
    `[idioma] fallback: ${mIdioma.llamadas} llamadas | ${mIdioma.lotesConRotos} lotes con rotos | ` +
    `${mIdioma.titulosReparados} títulos reparados | ${mIdioma.fallos} fallos`,
  );
  // Cada unidad con su nombre y por separado: composiciones, TMDB, Supabase y
  // las tres de Redis (llamadas lógicas / intentos HTTP / comandos). El formato
  // vive en lib/metricas.ts y está probado.
  console.log(lineaHome(metricas, Date.now() - t0, key));
  // Qué eje le tocó a cada superficie hoy. Solo se loguea en un MISS: en un HIT
  // el payload viene del cache y no se eligió ningún eje.
  if (ejes.size) {
    console.log(`[home] EJES ${[...ejes].map(([s, e]) => `${s}=${e}`).join(" ")}`);
  }
  return payload;
}
