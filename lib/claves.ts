// Constructores de las claves de cache que guardan contenido LOCALIZADO.
//
// POR QUÉ EXISTE ESTE MÓDULO. Once familias de claves guardan `title`, `name` u
// `overview`. Si el idioma cambia y las claves no, un rollback a es-ES sigue
// leyendo títulos mexicanos de las mismas claves hasta que expire el TTL (24 h
// en varias): el rollback no revierte nada. Con la huella adentro de la clave,
// cambiar la configuración selecciona otro espacio y el rollback es inmediato.
//
// TANDA 2 — LA HUELLA ESTÁ PUESTA. Las familias localizadas se llaman con
// `HUELLA_IDIOMA` (lib/idioma.ts), así que hoy producen `card:es-MX+f.r1:movie:278`
// y no `card:movie:278`. Ahí ocurrió la única invalidación del plan: un solo
// arranque frío, todas las familias a la vez. Se hicieron juntas a propósito —
// escalonarlas habría dado un arranque frío por tanda y, peor, un Home mitad
// es-MX y mitad es-ES mientras durara.
//
// El parámetro `huella` sigue siendo un ARGUMENTO y no una lectura del módulo:
// `HUELLA_IDIOMA` se calcula al importar, y con eso los constructores no se
// podrían probar en sus cuatro configuraciones sin recargar módulos. La cadena
// vacía sigue siendo válida y produce los bytes del código pre-tanda-1; lo que
// la conserva probada es el test de modo compatible, que es también la mitad
// "antes" del test de rollback.
//
// El tipo `ClaveLocalizada` es una marca: `cached()` en las familias de acá
// exige ese tipo, así que una clave escrita a mano no compila. El test de
// barrido (lib/claves.test.ts) es la red para lo que un `as` podría saltear.
// Sin `server-only`, misma razón que `lib/busqueda-orden.ts`: es lógica pura
// sin credenciales y hay que poder probarla con `node --test`. Que no llegue
// al bundle del navegador lo garantiza un test de importaciones
// (lib/consultas-verificadas.test.ts), que es más preciso que el guard: lo
// que hay que impedir es que un componente cliente lo importe, no que exista.
import type { MediaType, PlatformCode } from "./types";

// Marca de tipo. No cambia nada en runtime: es una cadena.
export type ClaveLocalizada = string & { readonly __localizada: unique symbol };

// Prefijo con la huella, o sin ella en modo compatible. Es lo único que hay que
// cambiar en la tanda 2, y está en UN solo lugar a propósito.
function pre(huella: string): string {
  return huella ? `${huella}:` : "";
}

const marcar = (s: string) => s as ClaveLocalizada;

// --- Las doce familias localizadas --------------------------------------------
// Eran once en la tanda 2. La doceava, `ultimos:`, entró con la corrección de
// disponibilidad. El número vigente lo fija lib/claves.test.ts.
// El orden y el formato de cada una reproducen el código anterior byte a byte.
// Los tests fijan los literales de hoy: si alguna cambia, fallan.

/**
 * LA versión del contrato del payload del Home. Es del contenido, no del idioma.
 *
 * `v6`: "Últimos lanzamientos" estrenó selector Películas/Series. Sube porque un
 * payload `v5` cacheado NO trae `typeToggle` ni `shelfKey` en ese riel, así que
 * durante las 6 h del TTL el selector no aparecería y el cambio "no se vería"
 * después de deployar. Un solo cambio de versión y un solo arranque frío.
 *
 * `v7`: entraron las SUPRESIONES de disponibilidad (issue #24): 20 películas
 * que TMDB ubica en Disney+ AR y el dueño verificó que no están. El payload
 * lleva las cards con sus `platforms` adentro, así que un `v6` cacheado las
 * seguiría mostrando en Disney+ hasta 36 h (último bueno). Sube junto con
 * `VERSION_DISPONIBILIDAD`, y un test lo exige.
 *
 * `v8`: el riel Drama de películas excluye Terror (`EXCLUSIONES_RIEL` en
 * lib/categories.ts). Un `v7` cacheado —fresca 6 h, último bueno hasta 36 h—
 * seguiría mostrando It: Capítulo 2 en Drama después de deployar.
 *
 * `v9`: 8 supresiones nuevas de Disney+ AR (2026-12-03; Jurassic Park I-III,
 * Jurassic World, Casper, Mascotas 1-2, Déjame salir). Sube con `d2`.
 *
 * `v10`: piso de descubrimientos en los rieles de género (lib/descubrimientos.ts).
 * Un `v9` cacheado traería la composición anterior hasta 36 h (último bueno).
 * El interruptor `RIELES_DESCUBRIMIENTOS=0` NO entra en la clave: igual que
 * `EJES_RIELES`, rige en el deployment siguiente y lo ya cacheado se sirve
 * hasta que vence.
 *
 * Etapa 2 (#17): las CINCO familias del Home la comparten —fresca, último
 * bueno, generación, degradado compartido y turno—, porque el último bueno y el
 * degradado son el MISMO contrato de payload que la fresca. Subirla las
 * invalida a todas juntas (lib/claves-home.test.ts); durante un despliegue
 * gradual, cada versión coordina con su propio turno y publica en sus propias
 * claves. Sólo el banco aislado puede sobreescribirla por proceso (E-version),
 * y sólo con `YUMP_BANCO=1`: en cualquier otro entorno es la constante.
 */
export const VERSION_HOME: number =
  process.env.YUMP_BANCO === "1" && /^\d+$/.test(process.env.YUMP_BANCO_VERSION_HOME ?? "")
    ? Number(process.env.YUMP_BANCO_VERSION_HOME)
    : 10;

/**
 * La versión de las PLATAFORMAS RESUELTAS que viaja en cuatro familias: card,
 * búsqueda, riel de recomendaciones y últimos. Todas
 * guardan títulos ya enriquecidos con `platforms` adentro, y la disponibilidad
 * cambia sin que cambie nada de TMDB cuando cambia el registro de supresiones
 * (`lib/supresiones-disponibilidad.ts`). Subirla es lo que hace que una
 * supresión nueva se vea al deployar y no cuando expiren TTLs de hasta 24 h.
 *
 * El Home no la lleva: tiene `VERSION_HOME`, que hay que subir a la vez.
 * `disp:` tampoco: TTL de 5 min y sólo guarda títulos sin dato de TMDB.
 * `pv3:` NUNCA: es el dato crudo de TMDB, y la supresión se aplica al leerlo.
 *
 * `d1`: las 20 supresiones de Disney+ AR del 2026-09-20.
 * `d2`: 8 supresiones más de Disney+ AR (revisión mensual del 2026-12-03), 28 en total.
 */
export const VERSION_DISPONIBILIDAD = 2;
const dv = `d${VERSION_DISPONIBILIDAD}`;

/**
 * Las cinco claves de una combinación del Home, derivadas de UNA versión.
 * `version` es un parámetro sólo para poder probar el salto de versión sin
 * recargar el módulo; producción no lo pasa.
 */
export function familiasHome(p: {
  semilla: number; providers: string; tipos: string; huella: string; version?: number;
}): { fresca: ClaveLocalizada; ub: ClaveLocalizada; gen: string; degradado: ClaveLocalizada; turno: string } {
  const v = `${pre(p.huella)}v${p.version ?? VERSION_HOME}`;
  const combinacion = `${p.providers}:${p.tipos}`;
  return {
    // Byte a byte la clave de siempre: un payload ya cacheado sigue siendo HIT.
    fresca: marcar(`home:${v}:${p.semilla}:${combinacion}`),
    // Sin semilla: el último bueno sobrevive a la medianoche, para eso existe.
    ub: marcar(`home:ub:${v}:${combinacion}`),
    gen: `home:gen:${v}:${combinacion}`,
    // Con semilla: sustituye por unos segundos la composición de UNA fresca.
    degradado: marcar(`home:degradado:${v}:${p.semilla}:${combinacion}`),
    turno: `home:turno:${v}:${p.semilla}:${combinacion}`,
  };
}

/** Payload compuesto del Home (la "fresca"). */
export function claveHome(semilla: number, providers: string, tipos: string, huella: string): ClaveLocalizada {
  return familiasHome({ semilla, providers, tipos, huella }).fresca;
}

/** Último Home bueno de la combinación: el mismo contrato que la fresca, sin semilla. */
export function claveHomeUltimoBueno(providers: string, tipos: string, huella: string): ClaveLocalizada {
  return familiasHome({ semilla: 0, providers, tipos, huella }).ub;
}

/** Generación del último bueno: `"<YYYY-MM-DD>:<propietario>"`. No guarda contenido. */
export function claveHomeGeneracion(providers: string, tipos: string, huella: string): string {
  return familiasHome({ semilla: 0, providers, tipos, huella }).gen;
}

/** Degradado compartido durante un enfriamiento: mismo contrato, nunca se promociona. */
export function claveHomeDegradado(semilla: number, providers: string, tipos: string, huella: string): ClaveLocalizada {
  return familiasHome({ semilla, providers, tipos, huella }).degradado;
}

/** El turno de composición de UNA fresca. Vale `<propietario>` o `enfriando:<propietario>`. */
export function claveTurnoHome(semilla: number, providers: string, tipos: string, huella: string): string {
  return familiasHome({ semilla, providers, tipos, huella }).turno;
}

/** Un pool de discover: una plataforma, una receta, una página. */
export function clavePoolCache(
  version: string, region: string, dia: string, tipo: MediaType,
  plataforma: PlatformCode, receta: string, pagina: number, huella: string,
): ClaveLocalizada {
  return marcar(`disc:${pre(huella)}${version}:${region}:${dia}:${tipo}:${plataforma}:${receta}:p${pagina}`);
}

/** La consulta combinada de varias plataformas, paginada por TMDB. */
export function claveCombinadaCache(
  version: string, region: string, dia: string, tipo: MediaType,
  providers: string, receta: string, pagina: number, huella: string,
): ClaveLocalizada {
  return marcar(`disc:${pre(huella)}${version}:${region}:${dia}:${tipo}:combo-${providers}:${receta}:p${pagina}`);
}

/** Card reconstruida a partir de (tipo, id). */
export function claveCard(tipo: MediaType, id: number, huella: string): ClaveLocalizada {
  return marcar(`card:${pre(huella)}${dv}:${tipo}:${id}`);
}

/**
 * El riel "Elegidas para vos", ya armado. v3: diversidad (guard infantil,
 * selector en dos pasadas y orígenes por MMR) — cambia el CONTENIDO.
 */
export function claveReco(huellaSenales: string, huella: string): ClaveLocalizada {
  return marcar(`reco:${pre(huella)}v3.${dv}:${huellaSenales}`);
}

/** Recomendados de TMDB para un título. */
export function claveRecoMismo(tipo: MediaType, id: number, huella: string): ClaveLocalizada {
  return marcar(`reco:mismo:${pre(huella)}${tipo}:${id}`);
}

/**
 * Cruce de tipo por keywords. v2: el pedido excluye géneros según el origen
 * (`sin` = los ids excluidos, `-` si ninguno). Va en la clave porque cambia la
 * respuesta de TMDB: sin eso, apagar o prender la variante seguiría sirviendo
 * la consulta vieja durante el TTL.
 */
export function claveRecoCruce(
  tipo: MediaType, id: number, providers: string, sin: number[], huella: string,
): ClaveLocalizada {
  const s = sin.length ? [...sin].sort((a, b) => a - b).join(".") : "-";
  return marcar(`reco:cruce:${pre(huella)}v2.${s}:${tipo}:${id}:${providers}`);
}

/** Perfil temático. Guarda `titulo`, que es localizado aunque solo se use para puntuar. */
export function claveRecoPerfil(tipo: MediaType, id: number, huella: string): ClaveLocalizada {
  return marcar(`reco:perfil:${pre(huella)}v2:${tipo}:${id}`);
}

/** Búsqueda ya ordenada.
 *
 *  SÍ es localizada, aunque `searchDeTipo` esté clavado en es-MX: el resultado
 *  incluye personas, y su `knownFor` sale del IDIOMA BASE. Con es-MX la mitad
 *  del payload cambia. La primera auditoría la dejó fuera mirando solo la parte
 *  de títulos.
 *
 *  v3 (05/12/2026): cambia el CONTENIDO — el orden pone primero el acierto claro
 *  (la disponibilidad desempata dentro de cada nivel), el título original cuenta
 *  para la relevancia y aparece el campo opcional `quizas`.
 *  v4 (05/12/2026, noche): la palabra incompleta con un error («interestella»)
 *  ya encuentra sugerencia; sin subir, las búsquedas vacías guardadas en v3
 *  seguían respondiendo vacío hasta 1 h después del deploy. */
export function claveSearch(q: string, providers: string, huella: string): ClaveLocalizada {
  return marcar(`search:${pre(huella)}v4.${dv}:${q}:${providers}`);
}

/**
 * "Últimos lanzamientos · Series", ya mezclado y paginado.
 *
 * Lleva la fecha argentina en la clave porque la ventana se corta en "hoy": sin
 * eso, la lista del día anterior sobreviviría al cambio de día y el riel se
 * quedaría sin los estrenos de la mañana.
 */
export function claveUltimosSeries(
  dia: string, providers: string, tramo: string, huella: string,
): ClaveLocalizada {
  return marcar(`ultimos:${pre(huella)}v1.${dv}:tv:${dia}:${providers}:${tramo}`);
}

/** Actores populares. Guarda `knownFor`, que son títulos localizados. */
export function clavePeoplePopular(page: number, huella: string): ClaveLocalizada {
  return marcar(`people:popular:${pre(huella)}${page}`);
}

// --- Claves NO localizadas ---------------------------------------------------
// Verificadas una por una; no guardan title/name/overview y por eso no llevan
// huella. Están acá para que la lista completa viva en un solo lugar y el
// barrido pueda distinguir "no lleva huella" de "se olvidaron de ponerla".
//
//   pv3:<tipo>:<id>         códigos de plataforma, si AR tiene algún flatrate,
//                           y el RESUMEN REGIONAL: cuántas regiones hay, cuántas
//                           informan cada plataforma soportada, y cuántas no
//                           traen ninguna. No es un mapa por región — ver
//                           `resumenRegional` en lib/enlace-oficial.ts.
//                           Historia de la clave: `pv:` no tenía datos
//                           regionales; `pv2:` guardaba ids DEDUPLICADOS, que
//                           perdían la frecuencia y no servían para comprobar
//                           la dominancia por regiones; `pv3:` cuenta regiones
//   disp:<tipo>:<id>        disponibilidad ya resuelta de un título vacío en AR
//   oficial:<tipo>:<id>     redes, homepage y estreno para la regla de evidencia
//                           oficial. Era `serie:oficial:<id>` y sólo cubría
//                           series; ahora cubre los dos tipos, y por eso lleva
//                           el tipo en la clave
//   videos:<tipo>:<id>      key de YouTube; ya pide el idioma original
//   genre:covers:v2         rutas de póster
//   people:directors        knownFor siempre vacío
//   ed:pub:<tipo>           ids
//   blocklist:<chip>        ids
//
// 🔴 ESTA LISTA SE HACE VALER. Era una constante que no consumía nadie —ni el
// código ni un test— así que cuando `pv2:` pasó a `pv3:` y `serie:oficial:` a
// `oficial:`, el barrido siguió en verde vigilando dos familias muertas.
// `lib/claves.test.ts` ahora exige que toda familia usada esté declarada y que
// ninguna declarada quede huérfana.
//
// ⚠️ QUE NO LLEVEN HUELLA ESTÁ MEDIDO, no heredado del nombre anterior
// (2026-08-31, contra TMDB): el `link` de `watch/providers` no cambia con el
// idioma —su slug sale del título ORIGINAL, en inglés, aunque se pida es-ES— y
// el `homepage` de un título es IDÉNTICO en es-ES, es-MX y en-US. Ponerles
// huella fabricaría un espacio de caché por idioma para datos que no cambian
// con el idioma: más arranques fríos a cambio de nada.
export const CLAVES_SIN_HUELLA = [
  "pv3:", "videos:", "genre:covers:", "people:directors", "ed:pub:", "blocklist:",
  // Las dos de disponibilidad guardan códigos de plataforma, ids de red, una
  // URL y contadores: ningún título, ninguna sinopsis.
  "disp:", "oficial:",
] as const;
