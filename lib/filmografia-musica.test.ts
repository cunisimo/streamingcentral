// Sección «Música» de la ficha de persona: contrato v3 (CP2D, «Su música»).
//
// Lo que se fija acá:
//   - v2 no cambia NADA, aunque la persona tenga créditos de música (AAB
//     instalados desde la 1.1.0 lo siguen pidiendo).
//   - con dos secciones, el reparto del bloque inicial es EXACTAMENTE el de
//     antes; con tres, el total sigue sin pasar de 12 (contrato de coste).
//   - qué crédito es «Música», sin duplicados por obra.
//   - Hans Zimmer (el caso que la motivó): su carrera de compositor aparece y la
//     apertura no consulta más de 12 obras.
import { test } from "node:test";
import assert from "node:assert/strict";
import { agruparMusica, armarFilmografia, ordenDeSecciones, ordenDeSeccionesV3, OFICIOS_MUSICA, type CreditoPersona, type GrupoObra } from "./filmografia.ts";
import { BLOQUE_INICIAL, bloqueInicial, type Seccion, type SeccionV2 } from "./filmografia-bloques.ts";
import type { MediaType, ObraPersona, PlatformCode } from "./types.ts";

const cred = (o: Partial<CreditoPersona> & { id: number }): CreditoPersona => ({
  media_type: "movie", title: `Obra ${o.id}`, overview: "", original_language: "en",
  vote_count: 100, genre_ids: [18], release_date: "2000-01-01", ...o,
});
const aObra = (g: GrupoObra<CreditoPersona>): ObraPersona => ({
  id: g.credito.id, type: g.tipo, title: g.credito.title ?? "", year: null, fecha: g.fecha, poster: null,
  country: null, genres: [], tmdb: null, votos: g.credito.vote_count ?? 0, hasEditorial: false, roles: g.roles,
});
function contador() {
  const pedidas: string[] = [];
  const plataformasDe = async (tipo: MediaType, id: number): Promise<PlatformCode[]> => { pedidas.push(`${tipo}:${id}`); return []; };
  return { pedidas, plataformasDe };
}

// La fórmula de dos secciones ANTERIOR a CP2D, copiada tal cual para comparar.
function bloqueInicialViejo(orden: SeccionV2[], largos: Record<SeccionV2, number>, bloque = BLOQUE_INICIAL): Record<SeccionV2, number> {
  const out: Record<SeccionV2, number> = { direccion: 0, actuacion: 0 };
  const [primera, segunda] = orden;
  if (!primera) return out;
  if (!segunda) { out[primera] = Math.min(largos[primera], bloque); return out; }
  const reservaSegunda = Math.min(largos[segunda], Math.floor(bloque / 3));
  out[primera] = Math.min(largos[primera], bloque - reservaSegunda);
  out[segunda] = Math.min(largos[segunda], bloque - out[primera]);
  return out;
}

test("bloqueInicial: con dos secciones da EXACTAMENTE lo de antes (barrido 0..30 × 0..30, todos los órdenes)", () => {
  for (let d = 0; d <= 30; d++) for (let a = 0; a <= 30; a++) {
    const largos = { direccion: d, actuacion: a };
    for (const orden of [[], ["direccion"], ["actuacion"], ["direccion", "actuacion"], ["actuacion", "direccion"]] as SeccionV2[][]) {
      assert.deepEqual(bloqueInicial(orden, largos), bloqueInicialViejo(orden, largos), `${JSON.stringify(largos)} ${orden}`);
    }
  }
});

test("bloqueInicial: la forma del resultado son las claves recibidas (v2 sigue sin `musica`)", () => {
  assert.deepEqual(Object.keys(bloqueInicial(["direccion"], { direccion: 3, actuacion: 0 })).sort(), ["actuacion", "direccion"]);
  assert.deepEqual(Object.keys(bloqueInicial(["musica"], { direccion: 0, actuacion: 0, musica: 3 })).sort(), ["actuacion", "direccion", "musica"]);
});

test("bloqueInicial: con tres secciones el total nunca pasa de 12 y nadie se queda sin su reserva", () => {
  const ordenes: Seccion[][] = [["musica", "actuacion", "direccion"], ["direccion", "musica", "actuacion"], ["actuacion", "direccion", "musica"]];
  for (let d = 1; d <= 20; d++) for (let a = 1; a <= 20; a++) for (let m = 1; m <= 20; m++) {
    const largos = { direccion: d, actuacion: a, musica: m };
    for (const orden of ordenes) {
      const r = bloqueInicial(orden, largos);
      const total = r.direccion + r.actuacion + r.musica;
      assert.ok(total <= BLOQUE_INICIAL, `${JSON.stringify(largos)} → ${total}`);
      assert.equal(total, Math.min(BLOQUE_INICIAL, d + a + m), "lo que una no usa lo toman las otras");
      for (const s of orden.slice(1)) assert.ok(r[s] >= Math.min(largos[s], Math.floor(BLOQUE_INICIAL / 4)), `reserva de ${s}`);
      for (const s of orden) assert.ok(r[s] <= largos[s]);
    }
  }
});

test("Música: sólo `Original Music Composer` y `Music`; una obra con los dos aparece UNA vez", () => {
  assert.deepEqual([...OFICIOS_MUSICA], ["Original Music Composer", "Music"]);
  const g = agruparMusica({
    cast: [cred({ id: 99, character: "Himself" })],
    crew: [
      cred({ id: 1, job: "Music" }), cred({ id: 1, job: "Original Music Composer" }), cred({ id: 1, job: "Producer" }),
      cred({ id: 2, job: "Original Music Composer", media_type: "tv", first_air_date: "2020-01-01", release_date: undefined }),
      cred({ id: 3, job: "Music Supervisor" }), cred({ id: 4, job: "Sound Designer" }), cred({ id: 5, job: "Songs" }),
      cred({ id: 6, job: "Original Music Composer", media_type: "person" }),
    ],
  });
  assert.deepEqual(g.map((x) => x.clave), ["tv:2", "movie:1"], "fecha descendente; sin oficios ajenos ni media_type raros");
  assert.deepEqual(g.find((x) => x.clave === "movie:1")!.roles, ["Original Music Composer", "Music"], "sólo oficios de música, OMC primero");
});

test("orden v3: sin créditos de música es IDÉNTICO al de v2", () => {
  for (const conocidoPor of [undefined, "Directing", "Acting", "Sound", "Writing"]) {
    for (let d = 0; d <= 5; d++) for (let a = 0; a <= 5; a++) {
      assert.deepEqual(ordenDeSeccionesV3(conocidoPor, { direccion: d, actuacion: a, musica: 0 }), ordenDeSecciones(conocidoPor, { direccion: d, actuacion: a }), `${conocidoPor} ${d} ${a}`);
    }
  }
});

test("orden v3: `Sound` pone Música primero; sin profesión conocida, la más grande", () => {
  assert.deepEqual(ordenDeSeccionesV3("Sound", { direccion: 0, actuacion: 4, musica: 200 }), ["musica", "actuacion"]);
  assert.deepEqual(ordenDeSeccionesV3("Acting", { direccion: 0, actuacion: 4, musica: 200 }), ["actuacion", "musica"]);
  assert.deepEqual(ordenDeSeccionesV3(undefined, { direccion: 2, actuacion: 4, musica: 9 }), ["musica", "actuacion", "direccion"]);
  assert.deepEqual(ordenDeSeccionesV3("Sound", { direccion: 1, actuacion: 0, musica: 0 }), ["direccion"], "una preferida vacía no se muestra");
});

// Hans Zimmer, simplificado: decenas de créditos de compositor, 4 apariciones en
// reparto y ninguno de dirección (como en su ficha real, que sólo mostraba
// «Actuación · 4»).
const INTERSTELLAR = 157336;
const ZIMMER = {
  cast: [
    cred({ id: 9001, character: "Father", release_date: "1987-01-01" }),
    cred({ id: 9002, character: "Self", release_date: "2013-01-01" }),
    cred({ id: 9003, character: "skladateľ", release_date: "2021-01-01" }),
  ],
  crew: [
    cred({ id: INTERSTELLAR, job: "Original Music Composer", release_date: "2014-11-05", vote_count: 37000 }),
    cred({ id: INTERSTELLAR, job: "Music", release_date: "2014-11-05", vote_count: 37000 }),
    ...Array.from({ length: 40 }, (_, i) => cred({ id: 100 + i, job: "Original Music Composer", release_date: `${1990 + (i % 30)}-06-01` })),
    cred({ id: 500, job: "Executive Producer" }),
  ],
};

test("Hans Zimmer en v3: aparece su carrera de compositor, Música primero, sin duplicar Interestelar", async () => {
  const { pedidas, plataformasDe } = contador();
  const r = await armarFilmografia({ credits: ZIMMER, conocidoPor: "Sound", aObra, plataformasDe, conMusica: true });
  assert.deepEqual(r.secciones, ["musica", "actuacion"]);
  assert.equal(r.musica!.length, 41);
  assert.equal(r.musica!.filter((o) => o.id === INTERSTELLAR).length, 1);
  assert.deepEqual(r.musica!.find((o) => o.id === INTERSTELLAR)!.roles, ["Original Music Composer", "Music"]);
  assert.deepEqual(r.direccion, [], "Dirección no cambia: no hay créditos de Director");
  assert.equal(r.actuacion.length, 2, "Actuación no cambia: la aparición «Self» sigue afuera");
  // Contrato de coste: la apertura consulta ≤ 12 obras distintas, igual que antes.
  assert.ok(pedidas.length <= BLOQUE_INICIAL, `${pedidas.length} consultas`);
  assert.equal(new Set(pedidas).size, pedidas.length, "ninguna obra dos veces");
  assert.equal((r.inicial.musica ?? 0) + r.inicial.actuacion + r.inicial.direccion, BLOQUE_INICIAL);
});

test("v2 NO cambia aunque haya créditos de música: mismas secciones, mismas obras, mismo bloque, sin `musica`", async () => {
  const sinMusica = { cast: ZIMMER.cast, crew: ZIMMER.crew.filter((c) => !(OFICIOS_MUSICA as readonly string[]).includes(c.job ?? "")) };
  const a = contador(), b = contador();
  const conCreditos = await armarFilmografia({ credits: ZIMMER, conocidoPor: "Sound", aObra, plataformasDe: a.plataformasDe });
  const sinCreditos = await armarFilmografia({ credits: sinMusica, conocidoPor: "Sound", aObra, plataformasDe: b.plataformasDe });
  assert.deepEqual(conCreditos, sinCreditos);
  assert.deepEqual(a.pedidas, b.pedidas);
  assert.ok(!("musica" in conCreditos));
  assert.deepEqual(Object.keys(conCreditos.inicial).sort(), ["actuacion", "direccion"]);
  assert.ok(!conCreditos.secciones.includes("musica"));
});

test("v3 de una persona sin créditos de música: lo mismo que v2 más `musica: []`", async () => {
  const credits = { cast: [cred({ id: 1, character: "A" }), cred({ id: 2, character: "B" })], crew: [cred({ id: 3, job: "Director" })] };
  const v2 = await armarFilmografia({ credits, conocidoPor: "Acting", aObra, plataformasDe: contador().plataformasDe });
  const v3 = await armarFilmografia({ credits, conocidoPor: "Acting", aObra, plataformasDe: contador().plataformasDe, conMusica: true });
  const { musica, inicial, ...resto3 } = v3;
  const { inicial: inicial2, ...resto2 } = v2;
  assert.deepEqual(musica, []);
  assert.deepEqual(resto3, resto2);
  assert.deepEqual(inicial, { ...inicial2, musica: 0 });
});
