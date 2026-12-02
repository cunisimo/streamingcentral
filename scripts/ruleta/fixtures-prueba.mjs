// Piezas compartidas por los tests del mantenimiento (TMDB simulado, reloj,
// estado de partida). No es un test: `test:ruleta` sólo corre *.test.mjs.
// Son las mismas que usa ruleta.test.mjs, más la reserva y las fases nuevas.
import { crearClienteTmdb } from "./cliente-tmdb.mjs";
import { migrarDesdeLegado } from "./estado.mjs";

export const AHORA = Date.parse("2026-12-02T15:00:00Z"); // 12:00 en Argentina
export const DIA = 86_400_000;
export const HORA = 3_600_000;
export const iso = (ms) => new Date(ms).toISOString();

/** `peliculas`: id → { title, year, runtime, providers, votos? }. */
export function tmdbFalso(peliculas) {
  const pedidos = [];
  const resp = (status, body) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => null }, json: async () => body });
  const fetchImpl = async (url) => {
    const u = new URL(url);
    pedidos.push(u.pathname + u.search);
    const p = u.pathname.replace("/3", "");
    let m;
    if ((m = p.match(/^\/movie\/(\d+)\/watch\/providers$/))) {
      const peli = peliculas[m[1]];
      if (!peli) return resp(404, {});
      return resp(200, { results: { AR: { flatrate: peli.providers.map((n) => ({ provider_name: n })), ...(peli.ads ? { ads: peli.ads.map((n) => ({ provider_name: n })) } : {}) } } });
    }
    if ((m = p.match(/^\/movie\/(\d+)$/))) {
      const peli = peliculas[m[1]];
      if (!peli) return resp(404, {});
      return resp(200, {
        id: Number(m[1]), title: peli.title, original_title: peli.title, release_date: `${peli.year}-06-01`,
        overview: "sinopsis", genres: [{ name: "Drama" }], runtime: peli.runtime, original_language: "en",
        vote_count: peli.votos ?? 500, vote_average: 7, popularity: 1, belongs_to_collection: null,
        release_dates: { results: [] },
        "watch/providers": { results: { AR: { flatrate: peli.providers.map((n) => ({ provider_name: n })) } } },
      });
    }
    return resp(404, {});
  };
  return { fetchImpl, pedidos };
}

export function cliente(fake, opts = {}) {
  let t = AHORA;
  return crearClienteTmdb({ token: "x", fetchImpl: fake.fetchImpl, ahora: () => t, esperar: async (ms) => { t += ms; }, ritmoMs: 0, ...opts });
}

/** Estado de partida con pool y, opcionalmente, reserva (con su disponibilidad de octubre). */
export function estadoBase(peliculas, { dispHace = 0, reserva = {}, reservaHace = 56 * DIA } = {}) {
  const generated_at = iso(AHORA - dispHace);
  const titles = Object.entries(peliculas).map(([id, m]) => ({
    tmdb_id: Number(id), media_type: "movie", title: m.title, year: m.year, overview: "sinopsis",
    genres: ["Drama"], runtime: m.runtime, edad: "adultos", apto_chicos: false,
    vote_count: m.votos ?? 500, vote_average: 7, popularity: 1, providers: m.providers,
  }));
  const copy = { rows: titles.map((t) => ({ tmdb_id: t.tmdb_id, conoce: true, razon: `razón ${t.tmdb_id}`, advertencia: "pero", atencion: "alta" })) };
  const colecciones = { fetched_at: generated_at, rows: titles.map((t) => ({ tmdb_id: t.tmdb_id, title: t.title, year: t.year, collection_id: null, collection_name: null, es_secuela: false })) };
  const estado = migrarDesdeLegado({ pool: { region: "AR", generated_at, titles }, copy, colecciones });
  estado.reserva = Object.fromEntries(Object.entries(reserva).map(([id, m], i) => [id, {
    tmdb_id: Number(id), media_type: "movie", title: m.title, year: m.year, overview: "sinopsis", genres: ["Drama"],
    runtime: m.runtime, original_language: "en", edad: "adultos", apto_chicos: false, vote_count: 500, vote_average: 7,
    providers: m.providers, providers_flatrate: m.providers, con_texto: false, familia: "principal",
    meta_at: iso(AHORA - reservaHace), disp_at: iso(AHORA - reservaHace), coleccion: null, es_secuela: false,
    coleccion_at: iso(AHORA - reservaHace), reserva_motivo: "cupo-2010s-lleno", reserva_pos: i,
  }]));
  return estado;
}

/** Fases por letra: d descubrir, e enriquecer, p disponibilidad del pool, r reserva, c chip. */
export const CFG = (fases, extra = {}) => ({
  fases: {
    descubrir: fases.includes("d"), enriquecer: fases.includes("e"), disponibilidad: fases.includes("p"),
    reserva: fases.includes("r"), chip: fases.includes("c"),
  },
  ttlDispDias: 30, ttlDescartesDias: 90, ahoraMs: AHORA, ...extra,
});
