// «Su música» CP2: lógica pura (enlaces, etiquetas, validación de la RPC) y
// guards estáticos del componente y su integración en la ficha.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  urlSpotify, urlYoutubeMusic, FORMATOS_YOUTUBE_MUSIC, etiquetaAlbum, textoTemporada,
  normalizarAlbumes, normalizarArtistas, parametrosRpc, subtituloMusica, urlSpotifyPista, urlYoutubeMusicCancion, MAX_ALBUMES, MAX_CANCIONES,
} from "./su-musica.ts";
import { revisionMusicaHabilitada } from "./su-musica-revision.ts";
import { excluidaDeApp } from "../scripts/build-capacitor.mjs";

const leer = (p: string) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const sinComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/(^|[^:])\/\/.*$/, "$1")).join("\n");

// IDs REALES comprobados el 7/11/2026 (oEmbed de Spotify, music.youtube.com).
const SPOTIFY_REAL = "56k8ay5oE5apR61WIeE4wQ"; // Dune (OST)
const OLAK_REAL = "OLAK5uy_nRPEHguh4jfQ7EDMCmZdS_lw9fqRSTT80"; // Nueve Reinas (OST)
const MPREB_REAL = "MPREb_7hJCzLXtQWR"; // Nueve Reinas (OST), mismo álbum

test("Spotify: sólo id de álbum de 22 caracteres, host y ruta fijos", () => {
  assert.equal(urlSpotify(SPOTIFY_REAL), `https://open.spotify.com/album/${SPOTIFY_REAL}`);
  for (const malo of [
    "", "corto", `${SPOTIFY_REAL}x`, SPOTIFY_REAL.slice(1), `https://open.spotify.com/album/${SPOTIFY_REAL}`,
    `${SPOTIFY_REAL.slice(0, 21)}/`, `${SPOTIFY_REAL.slice(0, 21)}?`, `${SPOTIFY_REAL.slice(0, 21)}-`, "spotify:album:" + SPOTIFY_REAL,
    `${SPOTIFY_REAL}\n`, null, undefined, 123, {}, [SPOTIFY_REAL],
  ]) {
    assert.equal(urlSpotify(malo), null, String(malo));
  }
});

test("YouTube Music: cada formato admitido va por SU ruta verificada", () => {
  assert.equal(urlYoutubeMusic(OLAK_REAL), `https://music.youtube.com/playlist?list=${OLAK_REAL}`);
  assert.equal(urlYoutubeMusic(MPREB_REAL), `https://music.youtube.com/browse/${MPREB_REAL}`);
  assert.deepEqual(FORMATOS_YOUTUBE_MUSIC.map((f) => f.prefijo), ["OLAK5uy_", "MPREb_"], "un formato nuevo necesita su ruta verificada y su test");
});

test("YouTube Music: se rechaza todo lo que no es un formato de álbum admitido", () => {
  for (const malo of [
    "PL4BDLy6aKxBAxpXqaCQSImgxZCddRMuf1", // playlist de usuario
    "RDCLAK5uy_kOsYSBxoUGcH9CVrdvMrd037xXn9e9PKc", // lista armada por YouTube
    `VL${OLAK_REAL}`, "UCabcdefghijklmnopqrstuv", "dQw4w9WgXcQ",
    `${OLAK_REAL}x`, OLAK_REAL.slice(0, -1), `${MPREB_REAL}x`, MPREB_REAL.slice(0, -1),
    `${OLAK_REAL.slice(0, -1)}&`, `${MPREB_REAL.slice(0, -1)}/`, `${MPREB_REAL.slice(0, -1)}?`, `${MPREB_REAL.slice(0, -1)}.`,
    `https://music.youtube.com/browse/${MPREB_REAL}`, `https://evil.example/${OLAK_REAL}`,
    `olak5uy_${OLAK_REAL.slice(8)}`, ` ${MPREB_REAL}`, `${MPREB_REAL}\n`, "", null, undefined, 42,
  ]) {
    assert.equal(urlYoutubeMusic(malo), null, String(malo));
  }
});

test("todo enlace construido va a un host fijo por https", () => {
  const hosts = new Set<string>();
  for (const u of [urlSpotify(SPOTIFY_REAL), urlYoutubeMusic(OLAK_REAL), urlYoutubeMusic(MPREB_REAL)]) {
    const url = new URL(u!);
    assert.equal(url.protocol, "https:");
    hosts.add(url.host);
  }
  assert.deepEqual([...hosts].sort(), ["music.youtube.com", "open.spotify.com"]);
});

test("etiquetas: una sola por álbum, la relación inspirada manda", () => {
  assert.equal(etiquetaAlbum("score", "oficial", "movie"), "Música original");
  assert.equal(etiquetaAlbum("canciones", "oficial", "movie"), "Canciones de la película");
  assert.equal(etiquetaAlbum("mixto", "oficial", "movie"), "Canciones y música original");
  assert.equal(etiquetaAlbum("canciones", "inspirado", "movie"), "Inspirado en la película");
  assert.equal(etiquetaAlbum("score", "inspirado", "movie"), "Inspirado en la película");
  assert.equal(etiquetaAlbum("canciones", "oficial", "tv"), "Canciones de la serie");
  assert.equal(etiquetaAlbum("mixto", "inspirado", "tv"), "Inspirado en la serie");
  assert.equal(textoTemporada(null), null);
  assert.equal(textoTemporada(0), "Especiales");
  assert.equal(textoTemporada(3), "Temporada 3");
});

// IDs de CANCIONES reales comprobados el 10/11/2026.
const PISTA_REAL = "0ggw2MNONhaQ8VAfEq7n2R"; // Spotify: «Night on Arrakis» (Dune)
const VIDEO_REAL = "7GlsxNI4LVI"; // YouTube Music: «Cornfield Chase» (Hans Zimmer - Topic)

// La fila con la forma de la 024.
const FILA = {
  titulo: "Interstellar (Original Motion Picture Soundtrack)", edicion: null, clase: "score", relacion: "oficial",
  artistas: ["Hans Zimmer"], artistas_tmdb: { "Hans Zimmer": 947 }, anio: 2014,
  canciones: [
    { titulo: "Cornfield Chase", spotify_track_id: PISTA_REAL, youtube_video_id: VIDEO_REAL },
    { titulo: "No Time for Caution", spotify_track_id: null, youtube_video_id: null },
  ],
  spotify_album_id: SPOTIFY_REAL, youtube_music_id: OLAK_REAL, temporada: null,
};
const titulos = (a: { canciones: { titulo: string }[] }) => a.canciones.map((c) => c.titulo);

test("normalizar: una fila válida queda lista para pintar", () => {
  const [a] = normalizarAlbumes([FILA], "movie");
  assert.equal(a.titulo, FILA.titulo);
  assert.equal(a.etiqueta, "Música original");
  assert.deepEqual(a.artistas, [{ nombre: "Hans Zimmer", tmdbId: 947 }]);
  assert.equal(a.anio, 2014);
  assert.deepEqual(titulos(a), ["Cornfield Chase", "No Time for Caution"]);
  assert.equal(a.canciones[0].spotifyUrl, `https://open.spotify.com/track/${PISTA_REAL}`);
  assert.equal(a.canciones[0].youtubeMusicUrl, `https://music.youtube.com/watch?v=${VIDEO_REAL}`);
  assert.equal(a.spotifyUrl, `https://open.spotify.com/album/${SPOTIFY_REAL}`);
  assert.equal(a.youtubeMusicUrl, `https://music.youtube.com/playlist?list=${OLAK_REAL}`);
});

test("canciones: Spotify pista y YouTube Music video, con host y ruta fijos", () => {
  assert.equal(urlSpotifyPista(PISTA_REAL), `https://open.spotify.com/track/${PISTA_REAL}`);
  assert.equal(urlYoutubeMusicCancion(VIDEO_REAL), `https://music.youtube.com/watch?v=${VIDEO_REAL}`);
  for (const u of [urlSpotifyPista(PISTA_REAL), urlYoutubeMusicCancion(VIDEO_REAL)]) {
    const url = new URL(u!);
    assert.equal(url.protocol, "https:");
    assert.ok(["open.spotify.com", "music.youtube.com"].includes(url.host));
  }
  assert.deepEqual([...new URL(urlYoutubeMusicCancion(VIDEO_REAL)!).searchParams.keys()], ["v"], "ningún parámetro más");
});

test("canciones: se rechazan ids arbitrarios, URLs, URIs, parámetros y otros tipos de id", () => {
  for (const malo of [
    "", PISTA_REAL.slice(1), `${PISTA_REAL}x`, `https://open.spotify.com/track/${PISTA_REAL}`, `spotify:track:${PISTA_REAL}`,
    `${PISTA_REAL.slice(0, 21)}?`, `${PISTA_REAL}?si=1`, null, undefined, 1, {},
  ]) assert.equal(urlSpotifyPista(malo), null, `spotify ${String(malo)}`);
  for (const malo of [
    "", VIDEO_REAL.slice(1), `${VIDEO_REAL}x`, `https://youtu.be/${VIDEO_REAL}`, `${VIDEO_REAL}&list=x`, `${VIDEO_REAL.slice(0, 10)}?`,
    "OLAK5uy_nRPEHguh4jfQ7EDMCmZdS_lw9fqRSTT80", "MPREb_7hJCzLXtQWR", `${VIDEO_REAL.slice(0, 10)}.`, ` ${VIDEO_REAL.slice(1)}`, null, 7,
  ]) assert.equal(urlYoutubeMusicCancion(malo), null, `youtube ${String(malo)}`);
});

test("canciones: cero, una, tres y cinco; una o dos plataformas o ninguna; orden recibido; tope 5", () => {
  const con = (n: number) => normalizarAlbumes([{ ...FILA, canciones: Array.from({ length: n }, (_, i) => ({ titulo: `C${i + 1}` })) }], "movie")[0];
  assert.deepEqual(titulos(con(0)), []);
  assert.deepEqual(titulos(con(1)), ["C1"]);
  assert.deepEqual(titulos(con(3)), ["C1", "C2", "C3"]);
  assert.deepEqual(titulos(con(5)), ["C1", "C2", "C3", "C4", "C5"]);
  assert.equal(con(7).canciones.length, MAX_CANCIONES, "la base admite 5: más no se muestra");
  const [a] = normalizarAlbumes([{ ...FILA, canciones: [
    { titulo: "Ambas", spotify_track_id: PISTA_REAL, youtube_video_id: VIDEO_REAL },
    { titulo: "Sólo Spotify", spotify_track_id: PISTA_REAL, youtube_video_id: null },
    { titulo: "Sólo YouTube", youtube_video_id: VIDEO_REAL },
    { titulo: "Ninguna" },
    { titulo: "Id inválido", spotify_track_id: "https://evil.example", youtube_video_id: "corto" },
  ] }], "movie");
  assert.deepEqual(a.canciones.map((c) => [c.titulo, !!c.spotifyUrl, !!c.youtubeMusicUrl]), [
    ["Ambas", true, true], ["Sólo Spotify", true, false], ["Sólo YouTube", false, true], ["Ninguna", false, false], ["Id inválido", false, false],
  ]);
  const rotas = normalizarAlbumes([{ ...FILA, canciones: [null, "x", { titulo: "" }, { titulo: 3 }, { titulo: "Válida" }] }], "movie")[0];
  assert.deepEqual(titulos(rotas), ["Válida"]);
});

test("compatibilidad: con la RPC de la 023 (destacadas, sin canciones) se ven los títulos sin enlaces", () => {
  const { canciones: _c, artistas_tmdb: _m, ...vieja } = FILA;
  const [a] = normalizarAlbumes([{ ...vieja, destacadas: ["Uno", "Dos"] }], "movie");
  assert.deepEqual(a.canciones.map((c) => [c.titulo, c.spotifyUrl, c.youtubeMusicUrl]), [["Uno", null, null], ["Dos", null, null]]);
  assert.deepEqual(a.artistas, [{ nombre: "Hans Zimmer", tmdbId: null }]);
});

test("artistas: el id va con SU nombre (por nombre, no por posición); sin id, texto", () => {
  const [a] = normalizarAlbumes([{ ...FILA, artistas: ["B", "Sin ficha", "A"], artistas_tmdb: { A: 1, B: 2 } }], "movie");
  assert.deepEqual(a.artistas, [{ nombre: "B", tmdbId: 2 }, { nombre: "Sin ficha", tmdbId: null }, { nombre: "A", tmdbId: 1 }]);
  for (const mapa of [null, [947], "947", { "Hans Zimmer": "947" }, { "Hans Zimmer": 0 }, { "Hans Zimmer": -1 }, { "Hans Zimmer": 1.5 }, { "Hans Zimmer": 2 ** 31 }, { Otro: 947 }]) {
    assert.deepEqual(normalizarAlbumes([{ ...FILA, artistas_tmdb: mapa }], "movie")[0].artistas, [{ nombre: "Hans Zimmer", tmdbId: null }], JSON.stringify(mapa));
  }
  const heredado = normalizarArtistas(["toString", "__proto__", "constructor"], {});
  assert.deepEqual(heredado.map((x) => x.tmdbId), [null, null, null], "sólo claves propias del objeto");
});

test("normalizar: datos rotos o incompletos nunca rompen, se descartan", () => {
  for (const basura of [null, undefined, "x", 1, {}, { data: [] }]) assert.deepEqual(normalizarAlbumes(basura, "movie"), []);
  const filas = normalizarAlbumes([
    null, 7, "fila", [],
    { ...FILA, titulo: "" }, { ...FILA, titulo: "   " }, { ...FILA, titulo: 5 },
    { ...FILA, clase: "otra" }, { ...FILA, relacion: "pirata" }, { ...FILA, clase: undefined },
    { titulo: "Sólo título", clase: "mixto", relacion: "oficial" },
  ], "movie");
  assert.equal(filas.length, 1);
  const [a] = filas;
  assert.equal(a.titulo, "Sólo título");
  assert.deepEqual(a.artistas, []);
  assert.deepEqual(a.canciones, []);
  assert.equal(a.anio, null);
  assert.equal(a.spotifyUrl, null);
  assert.equal(a.youtubeMusicUrl, null);
});

test("normalizar: campos inválidos se omiten sin perder el álbum", () => {
  const [a] = normalizarAlbumes([{
    ...FILA, anio: 1500, edicion: 9, artistas: ["", null, "  Real  ", 3], artistas_tmdb: {},
    spotify_album_id: "https://open.spotify.com/album/x", youtube_music_id: "PL4BDLy6aKxBAxpXqaCQSImgxZCddRMuf1",
  }], "movie");
  assert.equal(a.anio, null);
  assert.equal(a.edicion, null);
  assert.deepEqual(a.artistas, [{ nombre: "Real", tmdbId: null }]);
  assert.equal(a.spotifyUrl, null);
  assert.equal(a.youtubeMusicUrl, null);
});

test("normalizar: la temporada sólo vale en series; el tope de filas se respeta", () => {
  assert.equal(normalizarAlbumes([{ ...FILA, temporada: 2 }], "tv")[0].temporada, 2);
  assert.equal(normalizarAlbumes([{ ...FILA, temporada: 2 }], "movie")[0].temporada, null);
  assert.equal(normalizarAlbumes([{ ...FILA, temporada: -1 }], "tv")[0].temporada, null);
  assert.equal(normalizarAlbumes(Array.from({ length: 12 }, () => FILA), "movie").length, MAX_ALBUMES);
  // Regresión: el tope va sobre los válidos, no sobre las filas crudas.
  assert.equal(normalizarAlbumes([...Array.from({ length: 9 }, () => null), FILA], "movie").length, 1);
  const claves = normalizarAlbumes([FILA, FILA], "movie").map((x) => x.clave);
  assert.equal(new Set(claves).size, 2, "dos álbumes iguales necesitan claves distintas");
});

test("normalizar: no deja pasar campos que la RPC no debería mandar", () => {
  const [a] = normalizarAlbumes([{ ...FILA, fuentes: ["https://x"], notas: "SECRETO", estado: "verificado", id: "uuid" }], "movie");
  assert.deepEqual(Object.keys(a).sort(), ["anio", "artistas", "canciones", "clave", "edicion", "etiqueta", "spotifyUrl", "temporada", "titulo", "youtubeMusicUrl"]);
  assert.deepEqual(Object.keys(a.canciones[0]).sort(), ["clave", "spotifyUrl", "titulo", "youtubeMusicUrl"]);
  assert.ok(!JSON.stringify(a).includes("SECRETO"));
});

test("subtítulo del acordeón según el tipo", () => {
  assert.equal(subtituloMusica("movie"), "Bandas sonoras y canciones de la película");
  assert.equal(subtituloMusica("tv"), "Bandas sonoras y canciones de la serie");
});

test("parámetros de la RPC: sólo títulos consultables", () => {
  assert.deepEqual(parametrosRpc("movie", 157336), { p_tmdb_id: 157336, p_tipo: "movie" });
  assert.deepEqual(parametrosRpc("tv", "1399"), { p_tmdb_id: 1399, p_tipo: "tv" });
  for (const [t, i] of [["persona", 1], ["movie", 0], ["movie", -3], ["movie", 1.5], ["movie", "12a"], ["movie", NaN], ["tv", 2 ** 31], ["movie", null]] as const) {
    assert.equal(parametrosRpc(t, i), null, `${t}:${i}`);
  }
});

// ---------------------------------------------------------------------------
// Guards estáticos: componente, ficha y página de revisión
// ---------------------------------------------------------------------------

const COMPONENTE = sinComentarios(leer("components/SuMusica.tsx"));
const LOGICA = sinComentarios(leer("lib/su-musica.ts") + leer("lib/su-musica-carga.ts"));

test("el componente lee SÓLO la RPC musical, sin tablas, /api, Redis ni APIs de música", () => {
  assert.match(COMPONENTE, /\.rpc\("musica_de_titulo", params\)/);
  assert.equal([...COMPONENTE.matchAll(/\.rpc\(/g)].length, 1);
  for (const prohibido of [/\.from\(/, /musica_albumes/, /musica_titulos/, /fetch\(/, /\/api\//, /redis|upstash|lib\/cache/i, /api\.spotify|googleapis|musicbrainz/i, /<img|<Image|backgroundImage/]) {
    assert.doesNotMatch(COMPONENTE + LOGICA, prohibido, String(prohibido));
  }
});

test("los enlaces salen sólo de los constructores y abren fuera de Yump sin opener", () => {
  assert.match(COMPONENTE, /href=\{href\} target="_blank" rel="noopener noreferrer"/);
  assert.equal([...COMPONENTE.matchAll(/<a /g)].length, 1, "un solo <a>, el de Enlace");
  // El <a>, los 4 <Enlace> (álbum y canción × 2 plataformas) y el <Link> interno del artista.
  assert.equal([...COMPONENTE.matchAll(/href=\{/g)].length, 6);
  for (const e of ["a.spotifyUrl && <Enlace href={a.spotifyUrl}", "a.youtubeMusicUrl && <Enlace href={a.youtubeMusicUrl}",
    "c.spotifyUrl && <Enlace href={c.spotifyUrl}", "c.youtubeMusicUrl && <Enlace href={c.youtubeMusicUrl}"]) {
    assert.ok(COMPONENTE.includes(e), e);
  }
  assert.doesNotMatch(COMPONENTE, /dangerouslySetInnerHTML|window\.open|location\.href/);
});

test("artistas: enlace interno SÓLO con id, con el helper de rutas (web /persona, Android /p)", () => {
  assert.ok(COMPONENTE.includes(`import { hrefPersona } from "@/lib/rutas";`));
  assert.ok(COMPONENTE.includes("{ar.tmdbId != null ? <Link className=\"musica-artista\" href={hrefPersona(ar.tmdbId)}>{ar.nombre}</Link> : ar.nombre}"));
  assert.doesNotMatch(COMPONENTE, /\/persona\/|\/p\/\?id=/, "la ruta la decide el helper, no el componente");
});

test("sin álbumes no se dibuja nada: ni esqueleto, ni mensaje de error", () => {
  assert.match(COMPONENTE, /\{albumes\.length > 0 && \(/);
  assert.doesNotMatch(COMPONENTE, /Skeleton|skeleton|Cargando|error al|No pudimos/i);
  assert.match(leer("app/globals.css"), /\.musica-ancla\{height:0;margin:0;padding:0\}/);
});

test("el resultado se descarta si cambió el título, y la carga se suelta al desmontar", () => {
  assert.match(COMPONENTE, /estado\?\.clave === clave \? estado\.albumes : \[\]/);
  assert.match(COMPONENTE, /return \(\) => carga\.soltar\(\);/);
  assert.match(COMPONENTE, /\}, \[clave, tipo, id\]\);/);
});

test("botones accesibles: nombre que dice adónde va y 44 px de área táctil", () => {
  assert.ok(COMPONENTE.includes("`Escuchar «${nombre}» en ${plataforma} (se abre fuera de Yump)`"));
  assert.ok(COMPONENTE.includes("`Abrir el álbum «${nombre}» en ${plataforma} (se abre fuera de Yump)`"));
  const css = leer("app/globals.css");
  assert.match(css, /\.musica-link\{[^}]*min-height:44px/);
  // Botón de canción: 32 px visibles + 6 px arriba y abajo de área táctil = 44 px.
  assert.match(css, /\.musica-pista\{[^}]*height:32px/);
  assert.match(css, /\.musica-pista::after\{content:"";position:absolute;left:0;right:0;top:-6px;bottom:-6px\}/);
});

test("acordeón: el MISMO de Reseñas, cerrado, sin scroll interno, sin «Ver N más» ni acordeón anidado", () => {
  assert.ok(COMPONENTE.includes(`import { Acordeon } from "./ResenasSeccion";`));
  assert.ok(COMPONENTE.includes(`<Acordeon titulo="SU MÚSICA" subtitulo={subtituloMusica(tipo)} etiqueta="Su música" ventana={false}>`));
  assert.equal([...COMPONENTE.matchAll(/<Acordeon /g)].length, 1, "un solo acordeón");
  assert.ok(COMPONENTE.includes("{albumes.map((a) => <Album "), "al abrir se ven todos");
  assert.doesNotMatch(COMPONENTE, /Ver .* más|musica-mas|albumesVisibles|useState\(true\)/);
  const css = leer("app/globals.css");
  assert.doesNotMatch(css, /\.musica-mas/);
  assert.ok(css.includes(".resenas-panel{padding:0 16px 16px;border-top:1px solid var(--line)}"));
  assert.doesNotMatch(/\.resenas-panel\{[^}]*\}/.exec(css)![0], /max-height|overflow/, "sin scroll interno");
});

test("Reseñas no cambia: Acordeon conserva sus valores y ningún llamador de Reseñas pasa los nuevos", () => {
  const seccion = leer("components/ResenasSeccion.tsx");
  assert.ok(seccion.includes(`subtitulo = "Cuidado, puede contener spoilers.", ventana = true`));
  assert.ok(seccion.includes(`className={ventana ? "resenas-ventana" : "resenas-panel"}`));
  assert.ok(seccion.includes("const propio = useState(false);"), "cerrado al entrar");
  for (const f of ["components/ResenasAcordeon.tsx", "components/comunidad/ResenasComunidad.tsx"]) {
    const llamadas = [...leer(f).matchAll(/<Acordeon [^>]*>/g)].map((m) => m[0]);
    assert.ok(llamadas.length > 0, f);
    for (const l of llamadas) assert.doesNotMatch(l, /subtitulo|ventana/, `${f}: ${l}`);
  }
});

test("ficha: después de las reseñas y antes de «También te puede interesar», sin tocar «Música:»", () => {
  const ficha = leer("components/DetailView.tsx");
  const resenas = ficha.indexOf("<ResenasAcordeon");
  const musica = ficha.indexOf("<SuMusica key={`sm:${t.type}:${t.id}`} tipo={t.type} id={t.id} />");
  const relacionados = ficha.indexOf("También te puede interesar");
  assert.ok(resenas > 0 && musica > resenas && relacionados > musica, `${resenas} ${musica} ${relacionados}`);
  assert.match(ficha, /<p className="dcast"><b>Música:<\/b> \{t\.composers\.slice\(0, 2\)\.join\(", "\)\}<\/p>/);
  assert.equal([...ficha.matchAll(/<SuMusica /g)].length, 1);
  // Web (`/titulo/...`) y Android (`/t?tipo=&id=`) montan el MISMO DetailView.
  assert.match(leer("app/titulo/[tipo]/[id]/page.tsx"), /<DetailView /);
  assert.match(leer("components/nativo/TituloDesdeQuery.tsx"), /<DetailView /);
});

test("la página de revisión sólo existe fuera de producción y no viaja en el AAB", () => {
  assert.equal(revisionMusicaHabilitada({ NODE_ENV: "development", SU_MUSICA_REVISION_LOCAL: "1" }), true);
  assert.equal(revisionMusicaHabilitada({ NODE_ENV: "production", SU_MUSICA_REVISION_LOCAL: "1" }), false);
  assert.equal(revisionMusicaHabilitada({ NODE_ENV: "development" }), false);
  assert.equal(revisionMusicaHabilitada({ NODE_ENV: "development", SU_MUSICA_REVISION_LOCAL: "true" }), false);
  assert.match(leer("app/revision-local/su-musica/page.dev.tsx"), /if \(!revisionMusicaHabilitada\(\)\) notFound\(\);/);
  assert.equal(excluidaDeApp("revision-local/su-musica/page.dev.tsx"), true);
  assert.ok(!leer(".env.local.example").includes("SU_MUSICA_REVISION_LOCAL"), "no se documenta para Producción");
});

test("la página de revisión ni se compila en producción: `.dev.tsx` sólo en next dev", () => {
  assert.ok(!fs.existsSync("app/revision-local/su-musica/page.tsx"), "una page.tsx entraría al build de producción");
  const config = sinComentarios(leer("next.config.mjs"));
  assert.match(config, /process\.env\.NODE_ENV === "production" \? \{\} : \{ pageExtensions: \["dev\.tsx", "tsx", "ts", "jsx", "js"\] \}/);
  // El camino Capacitor no reconoce `dev.tsx`.
  assert.match(config, /pageExtensions: \["tsx", "jsx", "js"\]/);
  // Ninguna otra página del proyecto usa la extensión: no se escondió nada más de producción.
  const dev: string[] = [];
  const recorrer = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) recorrer(p); else if (p.endsWith(".dev.tsx")) dev.push(p); } };
  recorrer("app");
  assert.deepEqual(dev, ["app/revision-local/su-musica/page.dev.tsx"]);
});

test("la página de revisión no escribe ni lee nada por su cuenta", () => {
  const pagina = sinComentarios(leer("app/revision-local/su-musica/page.dev.tsx") + leer("app/revision-local/su-musica/RevisionMusica.tsx"));
  for (const prohibido of [/supabase/i, /fetch\(/, /\.rpc\(/, /\.(insert|update|upsert|delete)\(/, /process\.env\.(?!NODE_ENV)/, /localStorage|sessionStorage/, /<form|method=/i]) {
    assert.doesNotMatch(pagina, prohibido, String(prohibido));
  }
});

test("los fixtures se niegan a correr fuera de una base descartable", () => {
  const sql = leer("scripts/su-musica/fixtures-cp2.sql");
  assert.match(sql, /current_setting\('yump\.prueba_descartable', true\) is distinct from 'si'/);
  assert.ok(sql.indexOf("raise exception") < sql.indexOf("insert into public.musica_albumes"));
});
