#!/usr/bin/env node
// Medición del piso de descubrimientos en los seis rieles de género del Home.
//
//   node --env-file=.env.local --import ./scripts/cargar-lib.mjs \
//        scripts/medir-descubrimientos.mjs medir 2026-11-28 7 <salida.json>
//
// Para cada fecha (YUMP_FECHA) y cada tipo (todos los rieles en Películas, y
// después en Series) arma el Home DOS veces, alternadas en la misma ventana
// (MANTENIMIENTO, "Comparar dos corridas"): `antes` con RIELES_DESCUBRIMIENTOS=0
// y `despues` con el piso. La clasificación es la de producción
// (`idsDescubrimiento`, lib/descubrimientos.ts), sobre el pool de cada riel, que
// se recupera con la misma receta de lib/home.ts desde la caché en memoria del
// propio composeHome: recuperarlo no cuesta llamadas (se verifica, debe dar 0).
//
// Costo: las llamadas a TMDB de cada corrida dependen de qué ya estaba en la
// caché en memoria (un solo proceso), así que el costo comparable es el del log
// `[home] DESCUBRIMIENTOS` (`piso=` = enriquecidos extra que pagó el piso), que
// es lo que costaría en frío. También se registran las llamadas reales.
//
// No escribe en Supabase ni en Redis: aborta si hay credenciales de Redis en el
// entorno (.env.local no las tiene: la caché corre en memoria).
import { writeFileSync } from "node:fs";

const PROVIDERS = ["n", "d", "m"];

const conRedis = ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]
  .some((k) => process.env[k]);
if (conRedis) { console.log("ABORTO: hay credenciales de Redis en el entorno; esta medición sólo corre en memoria"); process.exit(3); }

// --- contador de TMDB + metadatos de discover --------------------------------
const llamadas = { discover: 0, providers: 0, otras: 0, no200: 0 };
const meta = new Map(); // "movie:123" -> { votos, fecha, generos }
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (...args) => {
  const url = String(args[0]?.url ?? args[0]);
  const r = await fetchOriginal(...args);
  if (!url.includes("themoviedb.org")) return r;
  if (r.status !== 200) llamadas.no200++;
  const m = url.match(/\/discover\/(movie|tv)\b/);
  if (m) {
    llamadas.discover++;
    try {
      const j = await r.clone().json();
      for (const t of j.results ?? []) {
        meta.set(`${m[1]}:${t.id}`, { votos: t.vote_count, fecha: t.release_date || t.first_air_date || null, generos: t.genre_ids ?? [] });
      }
    } catch { /* el cuerpo lo consume la app igual */ }
  } else if (url.includes("/watch/providers")) llamadas.providers++;
  else llamadas.otras++;
  return r;
};
const fotoLlamadas = () => ({ ...llamadas });
const resta = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] - b[k]]));

// --- logs del composer -------------------------------------------------------
let lineaVueltas = "", lineaDesc = "";
const logOriginal = console.log;
console.log = (...a) => {
  const s = a.join(" ");
  if (s.startsWith("[home] VUELTAS")) { lineaVueltas = s; return; }
  if (s.startsWith("[home] DESCUBRIMIENTOS")) { lineaDesc = s; return; }
  if (s.startsWith("[home]") || s.startsWith("[ejes]") || s.startsWith("[cache")) return;
  logOriginal(...a);
};

const { composeHome, FETCH_BUFFER } = await import("../lib/home.ts");
const { HOME_GENRES } = await import("../components/data.ts");
const { conRegistroDeEjes } = await import("../lib/pools.ts");
const { candidatosDeSuperficie } = await import("../lib/enrich.ts");
const { excluidosDelRiel, filtrarRiel } = await import("../lib/categories.ts");
const { idsDescubrimiento, cfgDescubrimientos } = await import("../lib/descubrimientos.ts");

// --- heurísticas de concentración (sobre el título, sin llamadas) ------------
// Superhéroes: lista de títulos, no un dato de TMDB (la keyword costaría una
// llamada por título). Es para INFORMAR; ninguna regla del Home la usa.
const SUPERHEROES = /marvel|spider|ara[ñn]a|vengador|avenger|x-men|wolverine|deadpool|thor\b|capit[aá]n am[eé]rica|iron man|guardianes de la galaxia|black panther|pantera negra|doctor strange|ant-man|hombre hormiga|venom|hulk|viuda negra|black widow|eternals|eternos|shang-chi|los 4 fant|cuatro fant|fantastic four|thunderbolts|batman|superman|liga de la justicia|justice league|aquaman|mujer maravilla|wonder woman|\bflash\b|shazam|escuadr[oó]n suicida|suicide squad|joker|peacemaker|pacificador|black adam|blue beetle|the boys|invencible|invincible|daredevil|loki|wandavision|ojo de halc[oó]n|hawkeye|ms\. marvel|she-hulk|moon knight|caballero luna|falc[oó]n|agatha|gen v|kraven|morbius|madame web|capitana marvel|captain marvel|the marvels|watchmen|umbrella academy|titans|doom patrol|gotham|pinguino|the penguin|harley quinn|supergirl|smallville|arrow/i;
// Misma heurística de saga que lib/home.ts (copiada: allá no se exporta).
function claveSaga(titulo) {
  return titulo.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .split(/:|\s+[-–—]\s+/)[0].replace(/\b(el|la|los|las|un|una|the|a)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").replace(/\s+(?:[ivx]+|\d+)\s*$/, "").replace(/\s+/g, " ").trim();
}
function mismaSaga(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const [c, l] = a.length <= b.length ? [a, b] : [b, a];
  return c.length >= 6 && ` ${l} `.includes(` ${c} `);
}
function sagasRepetidas(items) {
  const g = [];
  for (const t of items) {
    const c = claveSaga(t.title);
    const s = g.find((x) => mismaSaga(x.c, c));
    if (s) s.n.push(t.title); else g.push({ c, n: [t.title] });
  }
  return g.filter((x) => x.n.length > 1).map((x) => x.n);
}

// `accion/movie=3+3/20 piso=9 n=20/24 d=7/8`
function parsearDesc(linea) {
  const out = {};
  for (const m of linea.matchAll(/(\w+)\/(movie|tv)=(\d+)\+(\d+)\/(\d+) piso=(\d+) n=(\d+)\/(\d+) d=(\d+)\/(\d+)/g)) {
    out[m[1]] = { antes: +m[3], agregados: +m[4], n: +m[5], pagadosPiso: +m[6],
      sup: { normal: { sobreviven: +m[7], pagados: +m[8] }, desc: { sobreviven: +m[9], pagados: +m[10] } } };
  }
  return out;
}

// --- una corrida -------------------------------------------------------------
async function medir(fecha, tipo, variante) {
  process.env.YUMP_FECHA = fecha;
  if (variante === "antes") process.env.RIELES_DESCUBRIMIENTOS = "0";
  else delete process.env.RIELES_DESCUBRIMIENTOS;
  const tipos = Object.fromEntries(HOME_GENRES.map((g) => [g, tipo]));
  lineaVueltas = ""; lineaDesc = "";
  const f0 = fotoLlamadas();
  const { res, ejes } = await conRegistroDeEjes(() => composeHome({ providers: PROVIDERS, types: tipos }));
  const costo = resta(fotoLlamadas(), f0);
  const modo = lineaDesc.split(" ")[2];
  if ((variante === "antes") !== (modo === "apagado")) throw new Error(`respondió la variante equivocada: ${variante} / ${modo}`);
  const contadores = parsearDesc(lineaDesc);
  const vueltas = Object.fromEntries(lineaVueltas.replace("[home] VUELTAS ", "").split(" ")
    .filter((x) => x.includes("=")).map((x) => x.split("=")));

  const cfg = cfgDescubrimientos();
  const rieles = [];
  const f1 = fotoLlamadas();
  for (const g of HOME_GENRES) {
    const r = res.rails.find((x) => x.key === `genre:${g}`);
    const sin = excluidosDelRiel(g, tipo);
    const fuente = await candidatosDeSuperficie({
      tipo, genre: g, providers: PROVIDERS, startPage: 1, pages: FETCH_BUFFER, scope: "home",
      ...(sin.length ? { sinGeneros: sin } : {}), superficie: "riel",
    });
    const cands = filtrarRiel(g, tipo, fuente.candidatos);
    const ids = idsDescubrimiento(cands, tipo, fecha, cfg);
    const items = (r?.items ?? []).map((t) => {
      const m = meta.get(`${t.type}:${t.id}`);
      return {
        k: `${t.type}:${t.id}`, t: t.title, votos: m?.votos ?? null, fecha: m?.fecha ?? null,
        desc: ids.has(t.id), superheroe: SUPERHEROES.test(t.title),
        terror: tipo === "movie" ? (m?.generos ?? []).includes(27) : null,
      };
    });
    rieles.push({
      genero: g, tipo, eje: ejes.get(`riel-${g}/${tipo}`) ?? null, vueltas: vueltas[g] ?? null,
      n: items.length, desc: items.filter((i) => i.desc).length,
      contador: contadores[g] ?? null,
      pool: { total: cands.length, desc: ids.size,
        superheroes: cands.filter((c) => SUPERHEROES.test(c.title ?? c.name ?? "")).length,
        terror: tipo === "movie" ? cands.filter((c) => (c.genre_ids ?? []).includes(27)).length : null },
      superheroes: items.filter((i) => i.superheroe).length,
      terror: tipo === "movie" ? items.filter((i) => i.terror).length : null,
      sagas: sagasRepetidas(r?.items ?? []),
      items,
    });
  }
  const costoRecuperar = resta(fotoLlamadas(), f1);
  return { fecha, tipo, variante, degradado: res.degradado, fallos: res.fallos, costo, costoRecuperar,
    ejes: Object.fromEntries(ejes), rieles,
    otrosRieles: res.rails.filter((x) => !x.key.startsWith("genre:")).map((x) => ({ key: x.key, n: x.items.length, ks: x.items.map((t) => `${t.type}:${t.id}`) })),
    hero: res.hero.map((t) => `${t.type}:${t.id}`) };
}

const [cmd, desde = "2026-11-28", dias = "7", salida] = process.argv.slice(2);
if (cmd !== "medir") {
  logOriginal("uso: medir-descubrimientos.mjs medir <desde> [dias] [salida.json]");
  process.exit(1);
}
logOriginal("cache: memoria (sin credenciales de Redis)");
const d0 = new Date(`${desde}T12:00:00Z`);
const corridas = [];
for (let i = 0; i < Number(dias); i++) {
  const fecha = new Date(d0.getTime() + i * 86400000).toISOString().slice(0, 10);
  for (const tipo of ["movie", "tv"]) {
    for (const variante of ["antes", "despues"]) {
      const c = await medir(fecha, tipo, variante);
      corridas.push(c);
      const ag = c.rieles.reduce((s, r) => s + (r.contador?.agregados ?? 0), 0);
      const pp = c.rieles.reduce((s, r) => s + (r.contador?.pagadosPiso ?? 0), 0);
      process.stderr.write(`  ${fecha} ${tipo} ${variante.padEnd(7)} ✓ TMDB disc=${c.costo.discover} prov=${c.costo.providers} otras=${c.costo.otras} no200=${c.costo.no200} recuperar=${c.costoRecuperar.discover + c.costoRecuperar.providers + c.costoRecuperar.otras} agregados=${ag} pisoPagó=${pp}\n`);
    }
  }
}
delete process.env.RIELES_DESCUBRIMIENTOS;
const out = { desde, dias: Number(dias), providers: PROVIDERS.join(","), cfg: cfgDescubrimientos(),
  llamadasTotales: fotoLlamadas(), corridas };
if (salida) writeFileSync(salida, `${JSON.stringify(out, null, 1)}\n`);
logOriginal(`listo: ${corridas.length} corridas, TMDB ${JSON.stringify(fotoLlamadas())}`);
