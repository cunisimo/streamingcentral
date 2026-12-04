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

// Pide clasificar: una secuela, o una película de colección cuyo lugar en la saga
// no se resolvió (es_secuela null). La primera de su saga (false) ya está resuelta.
const tieneSaga = (t) => t.es_secuela === true || (!!t.coleccion && t.es_secuela == null);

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

// ── Enriquecimiento DIRIGIDO desde la cola ya descubierta ────────────────────
// No se vuelve a descubrir: se reordenan los candidatos del inventario que la
// selección de octubre no llegó a consultar (mismos filtros que construirCola:
// fuera del pool, la reserva, los descartes vigentes y las exclusiones).
//
// Sólo ventanas que terminan antes de 2020. La ventana de cortas "2015-2029"
// se deja afuera: en octubre el 72% de sus servibles fue de 2020s, y lo que
// falta es material anterior. Orden:
//   1. probables cortas (familia de 60–100 min) con ≥ pisoVotos;
//   2. el resto con ≥ pisoVotos;
//   intercalando 1 de cada `cadaMenosConocidas` del estrato < pisoVotos;
//   en cada grupo, décadas de la más vieja a la más nueva y terciles de votos.
import { construirCola, OBJETIVO_500 } from "./seleccion.mjs";

const ventanaAnios = (v) => { const m = /^(\d{4})-(\d{4})$/.exec(v ?? ""); return m ? [Number(m[1]), Number(m[2])] : null; };

export function colaDirigida(inventario, estado, { ahoraMs, ttlDescartesDias = 90, cadaMenosConocidas = 5, pisoVotos = 300, semilla = "dirigida" } = {}) {
  const base = construirCola(inventario, estado, OBJETIVO_500, { ahoraMs, ttlDescartesDias, semilla });
  const omitidos = { ventanaMixta: 0, de2020: 0 };
  const grupos = { "corta-probable": [], resto: [], "menos-conocida": [] };
  for (const c of base) {
    const inv = inventario.candidatos[c.id];
    const ventana = inv.wp ?? inv.wc;
    const [ini, fin] = ventanaAnios(ventana) ?? [0, 9999];
    if (ini >= 2020) { omitidos.de2020++; continue; }
    if (fin >= 2020) { omitidos.ventanaMixta++; continue; }
    const grupo = c.votos < pisoVotos ? "menos-conocida" : c.cortaProbable ? "corta-probable" : "resto";
    grupos[grupo].push({ id: c.id, prevista: c.prevista, cortaProbable: c.cortaProbable, votos: c.votos, grupo, ventana });
  }
  const ordenar = (lista) => {
    const porDecada = DECADAS.map((d) => intercalarVotos(
      lista.filter((x) => x.prevista === d).map((x) => ({ ...x, tmdb_id: x.id, vote_count: x.votos })), semilla));
    const out = [];
    while (porDecada.some((l) => l.length)) for (const l of porDecada) if (l.length) { const { tmdb_id, vote_count, ...x } = l.shift(); out.push(x); }
    return out;
  };
  const principal = [...ordenar(grupos["corta-probable"]), ...ordenar(grupos.resto)];
  const menos = ordenar(grupos["menos-conocida"]);
  const cola = [];
  while (principal.length || menos.length) {
    const tocaMenos = menos.length && (!principal.length || (cola.length + 1) % cadaMenosConocidas === 0);
    cola.push({ pos: cola.length + 1, ...(tocaMenos ? menos.shift() : principal.shift()) });
  }
  return { cola, omitidos };
}

const votosTexto = (vc) => (vc < 300 ? "<300" : vc < 1000 ? "300-999" : "1000+");
export const claveVentana = (inv) => `${inv.wp ?? inv.wc}|${inv.wp ? "P" : ""}${inv.fams?.includes("cortas") ? "C" : ""}`;

/**
 * Tasas REALES de octubre, contadas del estado (no supuestas):
 *  - ventanas: de lo consultado de la cola de octubre, cuánto resultó servible
 *    (en el pool o en la reserva), su década real, cortas reales y sagas;
 *  - textos: de esos servibles con fila en copy-ruleta, por década y votos;
 *  - contexto: de las sagas clasificadas, cuántas lo requieren, por década.
 */
export function tasasObservadas({ colaOctubre, inventario, estado, copy, contexto }) {
  const ventanas = {}, textos = {}, ctx = {};
  for (const c of colaOctubre) {
    const id = c.id;
    const t = estado.titulos?.[id] ?? estado.reserva?.[id];
    const consultado = t || estado.descartados?.[id] || estado.excluidos_editoriales?.[id];
    if (!consultado) continue;
    const inv = inventario.candidatos[id];
    if (!inv) continue;
    const v = (ventanas[claveVentana(inv)] ??= { n: 0, servibles: 0, cortas: 0, sagas: 0, decadas: {} });
    v.n++;
    if (!t) continue;
    v.servibles++;
    if (t.runtime <= CORTA_MAX_MIN) v.cortas++;
    if (tieneSaga(t)) v.sagas++;
    const d = decadaDe(t.year);
    v.decadas[d] = (v.decadas[d] ?? 0) + 1;
    const fila = copy.get(id);
    if (!fila) continue;
    const x = (textos[`${d}|${votosTexto(t.vote_count)}`] ??= { n: 0, ok: 0, sinpero: 0, noconoce: 0 });
    x.n++;
    const e = estadoTexto(fila);
    x[e === "listo" ? "ok" : e === "reintento-no-conoce" ? "noconoce" : "sinpero"]++;
  }
  for (const r of contexto.values()) {
    const d = decadaDe(r.year);
    if (!d) continue;
    const x = (ctx[d] ??= { n: 0, requiere: 0 });
    x.n++;
    if (r.requiere_contexto) x.requiere++;
  }
  return { ventanas, textos, contexto: ctx };
}

/**
 * Monte Carlo (semilla fija) de una ampliación: se enriquecen TODOS los
 * candidatos de `cola`, y con la reserva elegible se arma la selección final:
 * todas las anteriores a 2020 que terminen servibles, más 2020s hasta `tope2020`.
 * Completa si hay ≥ minPrevio anteriores y ≥ objetivo en total.
 *
 * `prob`: { servible(c), decadaReal(c) → [[década, p]], cortaReal(c), saga(c),
 *           texto({ decada, votos }) → { ok, sinpero, noconoce }, contexto(decada),
 *           reintento: { [nivel]: p }, deriva }  (deriva = pérdida de disponibilidad
 *           entre enriquecer y cargar)
 * Percentiles: p50 y p10 (el valor que se alcanza en el 90% de las corridas).
 */
export function simularAmpliacion(cola, reserva, prob, { corridas = 500, semilla = 1, objetivo = 300, tope2020 = 120, minPrevio = 180 } = {}) {
  let s = semilla >>> 0;
  const azar = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; };
  const elegir = (pares) => { let u = azar(); for (const [k, p] of pares) { if ((u -= p) < 0) return k; } return pares.at(-1)[0]; };
  const res = [];
  for (let k = 0; k < corridas; k++) {
    let previos = 0, de2020 = 0, cortas = 0, servNuevos = 0, sagasNuevas = 0, textos = 0;
    const final = (decada, corta, conSaga) => {
      if (conSaga && azar() < prob.contexto(decada)) return;
      if (prob.deriva && azar() < prob.deriva) return;
      if (decada === "2020s") de2020++; else previos++;
      if (corta) cortas++;
    };
    for (const c of cola) {
      if (azar() >= prob.servible(c)) continue;
      const decada = elegir(prob.decadaReal(c));
      const corta = azar() < prob.cortaReal(c);
      const conSaga = azar() < prob.saga(c);
      servNuevos++; textos++; if (conSaga) sagasNuevas++;
      const tx = prob.texto({ decada, votos: c.votos });
      if (elegir([["ok", tx.ok ?? 0], ["no", 1 - (tx.ok ?? 0)]]) === "ok") final(decada, corta, conSaga);
    }
    for (const t of reserva) {
      const decada = decadaDe(t.year), corta = t.runtime <= CORTA_MAX_MIN;
      let ok;
      if (t.texto === "listo") ok = true;
      else if (t.texto === "nuevo") { textos++; ok = azar() < (prob.texto({ decada, votos: t.vote_count }).ok ?? 0); }
      else { const p = prob.reintento?.[t.texto] ?? 0; if (p > 0) textos++; ok = azar() < p; }
      if (ok) final(decada, corta, t.necesitaContexto);
    }
    const disponibles = previos + Math.min(de2020, tope2020);
    res.push({ previos, de2020, cortas, servNuevos, sagasNuevas, textos, finales: Math.min(objetivo, disponibles), margen: disponibles - objetivo, completa: previos >= minPrevio && disponibles >= objetivo });
  }
  const pct = (f) => { const a = res.map(f).sort((x, y) => x - y); return { p50: a[Math.floor(0.5 * (a.length - 1))], p10: a[Math.floor(0.1 * (a.length - 1))] }; };
  return {
    corridas, detalles: cola.length,
    probCompleta: res.filter((r) => r.completa).length / res.length,
    finales: pct((r) => r.finales), margen: pct((r) => r.margen), previos: pct((r) => r.previos), de2020: pct((r) => r.de2020),
    cortas: pct((r) => r.cortas), servNuevos: pct((r) => r.servNuevos), colecciones: pct((r) => r.sagasNuevas), textos: pct((r) => r.textos),
  };
}

/**
 * Probabilidades para simularAmpliacion desde las tasas observadas. Un estrato
 * con menos de `minN` casos usa el nivel más grueso (texto: sólo votos;
 * contexto: global; ventana sin datos: la década prevista y la tasa global).
 */
export function probDesdeTasas(tasas, inventario, { minN = 15, deriva = 0, reintento = {} } = {}) {
  const sum = (lista, f) => lista.reduce((a, x) => a + f(x), 0);
  const vs = Object.values(tasas.ventanas);
  const global = { n: sum(vs, (v) => v.n), servibles: sum(vs, (v) => v.servibles), cortas: sum(vs, (v) => v.cortas), sagas: sum(vs, (v) => v.sagas) };
  const ventana = (c) => { const v = tasas.ventanas[claveVentana(inventario.candidatos[c.id] ?? {})]; return v && v.n >= minN ? v : null; };
  const textoVotos = {};
  for (const [k, x] of Object.entries(tasas.textos)) { const a = (textoVotos[k.split("|")[1]] ??= { n: 0, ok: 0, sinpero: 0, noconoce: 0 }); for (const f of ["n", "ok", "sinpero", "noconoce"]) a[f] += x[f]; }
  const cs = Object.values(tasas.contexto);
  const ctxGlobal = sum(cs, (x) => x.requiere) / Math.max(1, sum(cs, (x) => x.n));
  const frac = (x) => ({ ok: x.ok / x.n, sinpero: x.sinpero / x.n, noconoce: x.noconoce / x.n });
  return {
    servible: (c) => { const v = ventana(c) ?? global; return v.servibles / Math.max(1, v.n); },
    decadaReal: (c) => { const v = ventana(c); const tot = v ? sum(Object.values(v.decadas), (x) => x) : 0; return tot ? Object.entries(v.decadas).map(([d, n]) => [d, n / tot]) : [[c.prevista, 1]]; },
    cortaReal: (c) => { const v = ventana(c) ?? global; return v.cortas / Math.max(1, v.servibles); },
    saga: (c) => { const v = ventana(c) ?? global; return v.sagas / Math.max(1, v.servibles); },
    texto: ({ decada, votos }) => { const k = votosTexto(votos); const x = tasas.textos[`${decada}|${k}`]; return frac(x && x.n >= minN ? x : textoVotos[k] ?? { n: 1, ok: 0, sinpero: 0, noconoce: 1 }); },
    contexto: (decada) => { const x = tasas.contexto[decada]; return x && x.n >= minN ? x.requiere / x.n : ctxGlobal; },
    reintento, deriva,
  };
}

/** Las mismas probabilidades con las tasas un `f` peores (contexto: 5·f más). */
export function probPesimista(p, f) {
  return {
    ...p,
    servible: (c) => p.servible(c) * (1 - f),
    texto: (x) => { const t = p.texto(x); return { ...t, ok: t.ok * (1 - f) }; },
    contexto: (d) => Math.min(1, p.contexto(d) * (1 + 5 * f)),
  };
}

/**
 * Cola de TEXTOS (tramos de generate-copy) sobre los elegibles de la reserva.
 * Sólo títulos a los que todavía les falta texto servible:
 *   1. "nuevo" (sin fila de copy) antes que "reintento-incompleto" (respuesta
 *      sin "pero"); "reintento-no-conoce" y "listo" quedan FUERA;
 *   2. dentro de cada nivel, anteriores a 2020 antes que 2020s;
 *   3. dentro de eso, cortas (≤ 90 min) antes que largas;
 *   4. dentro de cada grupo, los de ≥ pisoVotos (más probabilidad de texto)
 *      con las décadas alternadas de la más vieja a la más nueva y terciles
 *      de votos intercalados; uno de cada `cadaMenosConocidas` puestos es un
 *      menos conocido (< pisoVotos), así no quedan fuera del todo.
 * Determinística (hash del id como desempate). Corta en `max`.
 */
export function colaTextos(candidatos, { max = 200, cadaMenosConocidas = 5, pisoVotos = 300, semilla = "textos" } = {}) {
  const fuera = { listo: 0, "reintento-no-conoce": 0, sobranteDelTope: 0 };
  const porDecadas = (lista) => {
    const porDecada = DECADAS.map((d) => intercalarVotos(lista.filter((t) => decadaDe(t.year) === d), semilla));
    const out = [];
    while (porDecada.some((l) => l.length)) for (const l of porDecada) if (l.length) out.push(l.shift());
    return out;
  };
  const mezclar = (lista) => {
    const principal = porDecadas(lista.filter((t) => t.vote_count >= pisoVotos));
    const menos = porDecadas(lista.filter((t) => t.vote_count < pisoVotos));
    const out = [];
    while (principal.length || menos.length) {
      const tocaMenos = menos.length && (!principal.length || (out.length + 1) % cadaMenosConocidas === 0);
      out.push(tocaMenos ? menos.shift() : principal.shift());
    }
    return out;
  };
  const todos = [];
  for (const nivel of ["nuevo", "reintento-incompleto"]) {
    for (const previo of [true, false]) {
      for (const corta of [true, false]) {
        const grupo = candidatos.filter((t) => t.texto === nivel && (t.year < 2020) === previo && (t.runtime <= CORTA_MAX_MIN) === corta);
        todos.push(...mezclar(grupo));
      }
    }
  }
  for (const t of candidatos) if (t.texto in fuera) fuera[t.texto]++;
  fuera.sobranteDelTope = Math.max(0, todos.length - max);
  const cola = todos.slice(0, max).map((t, i) => ({ pos: i + 1, ...t }));
  return { cola, fuera };
}
