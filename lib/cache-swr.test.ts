import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { claveDelSobre, crearDeduplicador, esSobre, resolverSwr, sobre, type DepsSwr, type EventoSwr } from "./cache-swr.ts";

const H = 3600;

function banco(inicial: Record<string, unknown> = {}) {
  const datos = new Map<string, unknown>(Object.entries(inicial));
  const escritas: { k: string; v: unknown; ttl: number }[] = [];
  const tareas: (() => Promise<void>)[] = [];
  const eventos: EventoSwr[] = [];
  let reloj = 1_000_000;
  let producidos = 0;
  const reservas = new Set<string>();
  const dedup = crearDeduplicador();
  const deps = <T>(o: Partial<DepsSwr<T>> & { valor?: T; falla?: boolean } = {}): DepsSwr<T> => ({
    clave: "pv3:movie:1", legado: "pv3:movie:1", plazos: { fresca: 12 * H, maxima: 72 * H },
    leer: async (k) => datos.get(k) ?? null,
    escribir: async (k, v, ttl) => { datos.set(k, v); escritas.push({ k, v, ttl }); },
    producir: async () => { producidos++; if (o.falla) throw new Error("tmdb 500"); return (o.valor ?? ("nuevo" as unknown)) as T; },
    vale: () => true,
    ahora: () => reloj,
    programar: (t) => { const e = dedup.envolver("pv3:movie:1", t); if (e) tareas.push(e); return true; },
    apartar: async (k) => { if (reservas.has(k)) return false; reservas.add(k); return true; },
    avisar: (e) => eventos.push(e),
    ...o,
  });
  return {
    datos, escritas, tareas, eventos, deps, reservas,
    producidos: () => producidos,
    avanzar: (seg: number) => { reloj += seg * 1000; },
    correrFondo: async () => { while (tareas.length) await tareas.shift()!(); },
    ahora: () => reloj,
  };
}

test("FRESCO: se devuelve lo guardado, sin producir ni programar nada", async () => {
  const b = banco();
  b.datos.set(claveDelSobre("pv3:movie:1"), sobre("guardado", b.ahora(), 12 * H));
  assert.equal(await resolverSwr(b.deps()), "guardado");
  assert.equal(b.producidos(), 0);
  assert.equal(b.tareas.length, 0);
});

test("COPIA VENCIDA: se devuelve la copia AL INSTANTE y se actualiza en segundo plano, una vez", async () => {
  const b = banco();
  b.datos.set(claveDelSobre("pv3:movie:1"), sobre("viejo", b.ahora(), 12 * H));
  b.avanzar(13 * H);                                   // pasó la fresca (12 h), dentro de la copia (72 h)
  assert.equal(await resolverSwr(b.deps()), "viejo", "el pedido no espera a TMDB");
  assert.equal(b.producidos(), 0, "nada se pidió en primer plano");
  // Otros dos pedidos de la misma clave antes de que corra el fondo: NO duplican la actualización.
  assert.equal(await resolverSwr(b.deps()), "viejo");
  assert.equal(await resolverSwr(b.deps()), "viejo");
  assert.equal(b.tareas.length, 1, "una sola actualización programada");
  await b.correrFondo();
  assert.equal(b.producidos(), 1);
  const s = b.datos.get(claveDelSobre("pv3:movie:1"));
  assert.ok(esSobre(s) && s.v === "nuevo" && s.f === b.ahora() + 12 * H * 1000);
  assert.equal(b.escritas.at(-1)!.ttl, 72 * H, "la copia vive la vida máxima");
  assert.equal(await resolverSwr(b.deps()), "nuevo", "el siguiente pedido ya ve lo actualizado, fresco");
  assert.ok(b.eventos.some((e) => e.tipo === "refrescado"));
});

test("SIN CACHÉ: se produce en el momento y se guarda con su fresca y su vida máxima", async () => {
  const b = banco();
  assert.equal(await resolverSwr(b.deps()), "nuevo");
  assert.equal(b.producidos(), 1);
  assert.deepEqual(b.escritas.map((e) => [e.k, e.ttl]), [["s1:pv3:movie:1", 72 * H]]);
});

test("TRANSICIÓN: la clave del código anterior sirve como copia vencida y se pasa al formato nuevo", async () => {
  const b = banco({ "pv3:movie:1": { codes: ["n"] } });
  assert.deepEqual(await resolverSwr(b.deps()), { codes: ["n"] });
  assert.equal(b.producidos(), 0);
  await b.correrFondo();
  assert.ok(esSobre(b.datos.get("s1:pv3:movie:1")));
  assert.deepEqual(b.datos.get("pv3:movie:1"), { codes: ["n"] }, "la clave vieja no se toca (vuelta atrás segura)");
});

test("un FALLO no se guarda: ni al producir en el momento ni al actualizar detrás (se queda la copia)", async () => {
  const b = banco();
  assert.equal(await resolverSwr(b.deps({ vale: () => false })), "nuevo");
  assert.equal(b.escritas.length, 0);
  b.datos.set(claveDelSobre("pv3:movie:1"), sobre("viejo", b.ahora(), 12 * H));
  b.avanzar(13 * H);
  assert.equal(await resolverSwr(b.deps({ falla: true })), "viejo");
  await b.correrFondo();                               // el error queda contenido
  assert.equal((b.datos.get(claveDelSobre("pv3:movie:1")) as { v: string }).v, "viejo");
  assert.ok(b.eventos.some((e) => e.tipo === "refresco-fallo"));
});

test("entre procesos: si otro ya reservó la clave, este no vuelve a pedir a TMDB", async () => {
  const b = banco();
  b.reservas.add("pv3:movie:1");                       // otro proceso la está actualizando
  b.datos.set(claveDelSobre("pv3:movie:1"), sobre("viejo", b.ahora(), 12 * H));
  b.avanzar(13 * H);
  assert.equal(await resolverSwr(b.deps()), "viejo");
  await b.correrFondo();
  assert.equal(b.producidos(), 0);
  assert.ok(b.eventos.some((e) => e.tipo === "refresco-ya-en-curso"));
});

test("sin segundo plano disponible se sirve la copia igual (la actualiza un pedido posterior)", async () => {
  const b = banco();
  b.datos.set(claveDelSobre("pv3:movie:1"), sobre("viejo", b.ahora(), 12 * H));
  b.avanzar(13 * H);
  assert.equal(await resolverSwr(b.deps({ programar: () => false })), "viejo");
  assert.ok(b.eventos.some((e) => e.tipo === "copia-sin-fondo"));
  assert.equal(b.producidos(), 0);
});

test("toda ruta pública declara la frontera: sin ella la copia vencida no se actualiza", () => {
  const raiz = new URL("../app/api/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const rutas: string[] = [];
  const recorrer = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) recorrer(p); else if (n === "route.ts") rutas.push(p); } };
  recorrer(decodeURIComponent(raiz));
  const sinFrontera = rutas.filter((p) => { const s = readFileSync(p, "utf8"); return /conCors\(manejar/.test(s) && !/conFrontera\(conCors\(manejar/.test(s); });
  assert.deepEqual(sinFrontera, []);
  assert.ok(rutas.length > 30);
});

test("los plazos son los aprobados y las familias usan la copia utilizable", () => {
  const cache = readFileSync(new URL("./cache.ts", import.meta.url), "utf8");
  for (const [n, f, m] of [["disponibilidad", "12 \\* H", "72 \\* H"], ["oficial", "7 \\* D", "14 \\* D"], ["tarjeta", "3 \\* D", "30 \\* D"], ["fuentesReco", "7 \\* D", "14 \\* D"], ["trailer", "7 \\* D", "30 \\* D"]]) {
    assert.match(cache, new RegExp(`${n}: \\{ fresca: ${f}, maxima: ${m} \\}`), n);
  }
  const enrich = readFileSync(new URL("./enrich.ts", import.meta.url), "utf8");
  assert.match(enrich, /cachedSwr\(`pv3:\$\{type\}:\$\{id\}`, SWR\.disponibilidad/);
  assert.match(enrich, /cachedSwr\(`oficial:\$\{type\}:\$\{id\}`, SWR\.oficial/);
  assert.match(enrich, /cachedSwr\(`videos:\$\{type\}:\$\{id\}`, SWR\.trailer/);
  assert.match(enrich, /cachedLocSwr\(claveCard\(type, id, HUELLA_IDIOMA\), SWR\.tarjeta/);
  // La tarjeta guardada no lleva plataformas: se resuelven al leer, por el camino central.
  assert.match(enrich, /platforms: \[\],/);
  assert.match(enrich, /return \{ \.\.\.base, platforms: await disponibilidadDe\(type, id, prov\) \} as UITitle;/);
  const reco = readFileSync(new URL("./reco.ts", import.meta.url), "utf8");
  assert.equal((reco.match(/SWR\.fuentesReco/g) ?? []).length, 3);
});
