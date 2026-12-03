// Ampliación de "No sé qué ver" desde la RESERVA, sin consultar nada externo.
//
// El selector de octubre (seleccion.mjs: construirCola + llenarObjetivo)
// recorre el inventario de discover pidiendo el detalle a TMDB, con cupos
// ABSOLUTOS por década que se redistribuyen cuando una década se agota, y un
// último recurso de cortas que ignora los cupos. Sirve para descubrir; no
// puede garantizar un tope porcentual ("como máximo 40% de 2020s") ni elegir
// sólo de lo ya enriquecido. Esto sí:
//
//   1. elegiblesAmpliacion: de la reserva, lo que NO está en Producción, con
//      disponibilidad vigente, servible hoy (flatrate Yump tras supresiones,
//      sin anime / stand-up / exclusión editorial, con los datos de la
//      ruleta) y que no esté ya clasificado como "requiere contexto".
//   2. proponerAmpliacion: exactamente N (si alcanza), con topes DUROS por
//      década (floor(pct·N)), en un orden fijo:
//        a. nivel de texto (listo → nuevo → reintento sin "pero" → reintento
//           "no conoce"): lo que más probablemente termine servible;
//        b. dentro del nivel, primero las cortas (≤ 90 min);
//        c. dentro de eso, las décadas alternadas de la más vieja a la más
//           nueva (las recientes no dominan);
//        d. dentro de cada década, terciles de votos intercalados (populares
//           y menos conocidas), y el hash del id como desempate estable.
//      La nota NO interviene: el piso ya lo aplicó el descubrimiento.
import { dispVencida } from "./nucleo.mjs";
import { motivoNoServible, decadaDe, hashId, DECADAS, CORTA_MAX_MIN } from "./seleccion.mjs";

export const NIVELES_TEXTO = ["listo", "nuevo", "reintento-incompleto", "reintento-no-conoce"];

/** Estado del texto de un título según su fila de copy-ruleta.json. */
export function estadoTexto(fila) {
  if (!fila) return "nuevo";
  if (fila.conoce === false) return "reintento-no-conoce";
  if (fila.razon && fila.advertencia && fila.atencion) return "listo";
  return "reintento-incompleto";
}

const tieneSaga = (t) => !!t.coleccion || !!t.es_secuela;

/**
 * @param estado  ruleta-estado.json (no se modifica)
 * @param opts    { produccion: Set<id>, copy: Map<id, fila>, contexto: Map<id, fila>,
 *                  ahoraMs, ttlDispDias = 30, excluidos = null }
 */
export function elegiblesAmpliacion(estado, { produccion, copy = new Map(), contexto = new Map(), ahoraMs, ttlDispDias = 30, excluidos = null }) {
  const omitidos = { enProduccion: 0, dispVencida: 0, requiereContexto: 0, noServible: {} };
  const candidatos = [];
  for (const t of Object.values(estado.reserva ?? {}).sort((a, b) => a.tmdb_id - b.tmdb_id)) {
    const id = t.tmdb_id;
    if (produccion.has(id)) { omitidos.enProduccion++; continue; }
    if (dispVencida(t, ahoraMs, ttlDispDias)) { omitidos.dispVencida++; continue; }
    const motivo = motivoNoServible(t, { excluidos });
    if (motivo) { omitidos.noServible[motivo] = (omitidos.noServible[motivo] ?? 0) + 1; continue; }
    const ctx = contexto.get(id);
    if (ctx?.requiere_contexto === true) { omitidos.requiereContexto++; continue; }
    const { reserva_motivo, reserva_pos, ...datos } = t;
    candidatos.push({ ...datos, texto: estadoTexto(copy.get(id)), necesitaContexto: tieneSaga(t) && !ctx });
  }
  return { candidatos, omitidos };
}

/** Terciles de votos intercalados (0,1,2,0,1,2…), hash como desempate. */
function intercalarVotos(lista, semilla) {
  const s = [...lista].sort((a, b) => a.vote_count - b.vote_count || a.tmdb_id - b.tmdb_id);
  const t = [[], [], []];
  s.forEach((x, i) => t[Math.min(2, Math.floor((3 * i) / s.length))].push(x));
  for (const a of t) a.sort((x, y) => hashId(x.tmdb_id, semilla) - hashId(y.tmdb_id, semilla) || x.tmdb_id - y.tmdb_id);
  const out = [];
  for (let k = 0; t.some((a) => a.length); k++) { const a = t[k % 3]; if (a.length) out.push(a.shift()); }
  return out;
}

/** Orden de prioridad completo (ver encabezado). */
export function ordenAmpliacion(candidatos, { semilla = "ampliacion" } = {}) {
  const out = [];
  for (const nivel of NIVELES_TEXTO) {
    for (const corta of [true, false]) {
      const grupo = candidatos.filter((t) => t.texto === nivel && (t.runtime <= CORTA_MAX_MIN) === corta);
      const porDecada = DECADAS.map((d) => intercalarVotos(grupo.filter((t) => decadaDe(t.year) === d), semilla));
      while (porDecada.some((l) => l.length)) for (const l of porDecada) if (l.length) out.push(l.shift());
    }
  }
  return out;
}

/**
 * @param candidatos  salida de elegiblesAmpliacion
 * @param opts        { total, topes: { [decada]: fracción máxima }, semilla }
 */
export function proponerAmpliacion(candidatos, { total, topes = {}, semilla = "ampliacion" }) {
  const maximo = Object.fromEntries(Object.entries(topes).map(([d, pct]) => [d, Math.floor(pct * total)]));
  const cuenta = Object.fromEntries(DECADAS.map((d) => [d, 0]));
  const elegidos = [], reserva = [], cortasFueraPorTope = [];
  for (const t of ordenAmpliacion(candidatos, { semilla })) {
    const d = decadaDe(t.year);
    if (elegidos.length >= total) { reserva.push(t); continue; }
    if (maximo[d] != null && cuenta[d] >= maximo[d]) {
      reserva.push(t);
      if (t.runtime <= CORTA_MAX_MIN) cortasFueraPorTope.push(t);
      continue;
    }
    cuenta[d]++;
    elegidos.push(t);
  }
  const faltan = total - elegidos.length;
  return { elegidos, reserva, cortasFueraPorTope, completa: faltan === 0, faltan, topes: maximo };
}

const ESTRATOS = [[100, "<100"], [300, "100-299"], [1000, "300-999"], [3000, "1000-2999"], [Infinity, "3000+"]];
export const estratoVotos = (vc) => ESTRATOS.find(([lim]) => vc < lim)[1];

/** Distribuciones para el informe. `plataformaDe(t)` → códigos/nombres de Yump del título. */
export function resumenPropuesta(lista, { plataformaDe = () => [] } = {}) {
  const n = lista.length;
  const contar = (f) => lista.reduce((m, t) => { for (const k of [f(t)].flat()) m[k] = (m[k] ?? 0) + 1; return m; }, {});
  const conPct = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { n: v, pct: n ? Math.round((1000 * v) / n) / 10 : 0 }]));
  const ordenar = (o, claves) => Object.fromEntries(claves.filter((k) => o[k]).map((k) => [k, o[k]]));
  return {
    total: n,
    decadas: conPct(ordenar(contar((t) => decadaDe(t.year)), DECADAS)),
    cortas: conPct({ cortas: lista.filter((t) => t.runtime <= CORTA_MAX_MIN).length }).cortas,
    votos: conPct(ordenar(contar((t) => estratoVotos(t.vote_count)), ESTRATOS.map(([, k]) => k))),
    plataformas: Object.fromEntries(Object.entries(contar(plataformaDe)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))),
    texto: ordenar(contar((t) => t.texto), NIVELES_TEXTO),
    sagaSinClasificar: lista.filter((t) => t.necesitaContexto).length,
  };
}
