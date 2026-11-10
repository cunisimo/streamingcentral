// Prueba 024_musica_canciones.sql contra una base DESCARTABLE, sobre el historial
// COMPLETO de migraciones en el orden de Producción y la 023.
//
//   node scripts/su-musica/probar-024.mjs [--dejar]
//
// Recorre: datos previos con `destacadas` → 024 → que las destacadas pasaron a
// canciones → volcado del esquema antes/después (sólo cambian objetos de música)
// → verificar-024.sql (roles y MFA reales) → HTTP como anon → reversión NO
// destructiva (REVERTIR_024_RPC) → ELIMINAR_024 que se niega con datos → vuelta
// al esquema de la 023 (verificar-023 pasa) → reaplicar la 024.
//
// Aislamiento como probar-local.mjs: carpeta temporal, `project_id` y puertos
// propios (5582x), sin `link`, sin leer `.env`, todo contra 127.0.0.1.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PROYECTO = "yump-musica-024";
const CONTENEDOR = `supabase_db_${PROYECTO}`;
const API = "http://127.0.0.1:55821";
const DIR = path.join(os.tmpdir(), PROYECTO);
const DEJAR = process.argv.includes("--dejar");

const CONFIG = `project_id = "${PROYECTO}"
[api]
enabled = true
port = 55821
schemas = ["public"]
[db]
port = 55822
shadow_port = 55820
major_version = 17
[db.migrations]
enabled = false
[db.seed]
enabled = false
[realtime]
enabled = false
[studio]
enabled = false
[inbucket]
enabled = false
[storage]
enabled = false
[analytics]
enabled = false
[edge_runtime]
enabled = false
[auth]
enabled = true
site_url = "http://127.0.0.1:3000"
`;

const ORDEN = [
  "scripts/sala/local-pre.sql",
  "supabase/schema.sql",
  "supabase/migrations/001_chip_titles.sql",
  "supabase/migrations/002_roulette.sql",
  "supabase/migrations/003_lock_roulette.sql",
  "supabase/migrations/005_dismissed.sql",
  "supabase/migrations/006_backfill_upcoming_idioma.sql",
  "supabase/migrations/007_top_manual.sql",
  "supabase/migrations/008_upcoming_original_language.sql",
  "supabase/migrations/009_salas.sql",
  "supabase/migrations/010_ruleta_exclusiones.sql",
  "supabase/migrations/022_cerrar_user_reviews.sql",
  ...Array.from({ length: 11 }, (_, i) => 11 + i).map((n) =>
    `supabase/migrations/${fs.readdirSync(path.join(RAIZ, "supabase/migrations")).find((f) => f.startsWith(`0${n}_`) && !f.endsWith("_down.sql"))}`),
];

let fallas = 0, total = 0;
function caso(nombre, ok, detalle = "") {
  total++; if (!ok) fallas++;
  console.log(`${ok ? "OK   " : "FALLA"} ${nombre}${!ok && detalle ? ` -> ${String(detalle).slice(0, 400)}` : ""}`);
}

function supabase(...args) {
  const r = spawnSync("supabase", [...args, "--workdir", DIR], {
    cwd: DIR, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 1 << 26,
    env: { ...process.env, SUPABASE_ACCESS_TOKEN: "" },
  });
  if (r.status !== 0) throw new Error(`supabase ${args.join(" ")}: ${r.stderr || r.stdout}`);
  return r.stdout;
}
function psql(sql, { uno = true, opciones = "" } = {}) {
  const args = ["exec", "-i", "-e", `PGOPTIONS=${opciones}`, CONTENEDOR, "psql", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-X", "-q", "-A", "-t"];
  if (uno) args.push("-1");
  return spawnSync("docker", args, { input: sql, encoding: "utf8", maxBuffer: 1 << 27 });
}
function aplicar(nombre, sql, opts) {
  const r = psql(sql, opts);
  if (r.status !== 0) throw new Error(`${nombre}: ${r.stderr}`);
  console.log(`aplicado: ${nombre}`);
  return r.stdout;
}
const consulta = (sql) => { const r = psql(sql); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };
const archivo = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");

function bloque(nombre) {
  const m = new RegExp(`-- @bloque ${nombre}\\n([\\s\\S]*?)-- @fin`).exec(archivo("supabase/musica-reversion.sql").replace(/\r\n/g, "\n"));
  if (!m) throw new Error(`No existe el bloque ${nombre}`);
  return m[1].split("\n").filter((l) => l.startsWith("--| ")).map((l) => l.slice(4)).join("\n");
}

function volcado() {
  const r = spawnSync("docker", ["exec", CONTENEDOR, "pg_dump", "-U", "postgres", "-d", "postgres", "--schema-only"], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`pg_dump: ${r.stderr}`);
  const texto = r.stdout.replace(/\r\n/g, "\n").split("\n").filter((l) => !/^\\(un)?restrict /.test(l)).join("\n");
  return new Set(texto.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean));
}
const menos = (a, b) => [...a].filter((x) => !b.has(x));
const esDeMusica = (b) => /musica_(albumes|titulos|canciones|de_titulo|cantidad_fuentes|validar_publicacion|artistas_tmdb|cancion)/.test(b);

function verificar(archivoSql) {
  const v = psql(archivo(archivoSql), { uno: false, opciones: "-c yump.prueba_descartable=si" });
  const lineas = v.stdout.split(/\r?\n/).filter((l) => /^\d+\|/.test(l));
  const malas = lineas.filter((l) => l.split("|")[1] !== "OK");
  return { ok: v.status === 0 && lineas.length > 0 && malas.length === 0, n: lineas.length, detalle: (malas.join(" ; ") || v.stderr) };
}

let ANON = "";
async function http(ruta, { metodo = "GET", cuerpo } = {}) {
  const url = new URL(ruta, API);
  if (url.hostname !== "127.0.0.1") throw new Error("Petición fuera de la base local");
  const res = await fetch(url, {
    method: metodo,
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await res.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* sin JSON */ }
  return { status: res.status, json, texto };
}
const rpc = (id = 157336, tipo = "movie") => http("/rest/v1/rpc/musica_de_titulo", { metodo: "POST", cuerpo: { p_tmdb_id: id, p_tipo: tipo } });
const ESPERA_POSTGREST = () => new Promise((r) => setTimeout(r, 1500)); // recarga del caché de esquema

// Un álbum verificado y publicado, cargado como postgres (las policies se prueban en verificar-024).
const DATOS_023 = `
insert into public.musica_albumes (id, titulo, clase, artistas, anio, destacadas, spotify_album_id, spotify_verificado_en,
  estado, fuentes, primera_revision_en, segunda_revision_en, notas)
values ('00000000-0000-4000-a000-000000000001', 'OST previo', 'score', '{Hans Zimmer}', 2014, '{Uno,Dos,Tres}',
  '${"a".repeat(22)}', '2026-11-02', 'verificado', '{https://musicbrainz.org/x,https://www.wikidata.org/wiki/Q1}',
  '2026-11-01', '2026-11-02', 'NOTA_SECRETA');
insert into public.musica_titulos (tmdb_id, tipo, album_id, publicado) values (157336, 'movie', '00000000-0000-4000-a000-000000000001', true);`;
// Con la 024: sin `destacadas`, con un artista identificado y dos canciones.
const DATOS_024 = `
insert into public.musica_albumes (id, titulo, clase, artistas, artistas_tmdb, anio, spotify_album_id, spotify_verificado_en,
  estado, fuentes, primera_revision_en, segunda_revision_en)
values ('00000000-0000-4000-a000-000000000001', 'OST previo', 'score', '{Hans Zimmer}', '{"Hans Zimmer": 947}', 2014,
  '${"a".repeat(22)}', '2026-11-02', 'verificado', '{https://musicbrainz.org/x,https://www.wikidata.org/wiki/Q1}',
  '2026-11-01', '2026-11-02');
insert into public.musica_titulos (tmdb_id, tipo, album_id, publicado) values (157336, 'movie', '00000000-0000-4000-a000-000000000001', true);
insert into public.musica_canciones (album_id, posicion, titulo, spotify_track_id, spotify_verificado_en)
values ('00000000-0000-4000-a000-000000000001', 2, 'Segunda', '${"b".repeat(22)}', '2026-11-10'),
       ('00000000-0000-4000-a000-000000000001', 1, 'Primera', null, null);`;
const BORRAR_DATOS = `delete from public.musica_titulos; delete from public.musica_albumes;`;

async function main() {
  const version = execFileSync("docker", ["version", "--format", "{{.Server.Version}}"], { encoding: "utf8" }).trim();
  console.log(`Docker ${version}. Proyecto descartable: ${PROYECTO}, en ${DIR}`);
  if (fs.existsSync(path.join(DIR, "supabase", "config.toml"))) { try { supabase("stop", "--no-backup"); } catch { /* */ } }
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIR, "supabase"), { recursive: true });
  fs.writeFileSync(path.join(DIR, "supabase", "config.toml"), CONFIG);

  supabase("start", "-x", "studio,imgproxy,mailpit,realtime,storage-api,logflare,vector,edge-runtime,postgres-meta,supavisor");
  const estado = supabase("status", "-o", "env");
  const valor = (k) => new RegExp(`^${k}="?([^"\\r\\n]+)"?`, "m").exec(estado)?.[1] ?? "";
  ANON = valor("ANON_KEY");
  if (!ANON || !valor("API_URL").includes("127.0.0.1:55821") || !valor("DB_URL").includes("127.0.0.1:55822")) throw new Error(`El entorno no es el descartable: ${valor("API_URL")}`);
  const nombre = execFileSync("docker", ["inspect", "--format", "{{.Name}}", CONTENEDOR], { encoding: "utf8" }).trim();
  if (nombre !== `/${CONTENEDOR}`) throw new Error(`Contenedor inesperado: ${nombre}`);

  for (const f of ORDEN) aplicar(f, archivo(f));
  aplicar("023_musica.sql", archivo("supabase/migrations/023_musica.sql"));

  // --- 1. Datos de la 023 → 024 ---------------------------------------------
  aplicar("datos previos con destacadas", DATOS_023);
  await ESPERA_POSTGREST();
  const previo = await rpc();
  caso("antes de la 024: la RPC de la 023 devuelve destacadas", previo.status === 200 && previo.json?.[0]?.destacadas?.join(",") === "Uno,Dos,Tres", previo.texto);

  const antes = volcado();
  aplicar("024_musica_canciones.sql", archivo("supabase/migrations/024_musica_canciones.sql"));
  const despues = volcado();
  const perdidos = menos(antes, despues).filter((b) => !esDeMusica(b));
  const ajenos = menos(despues, antes).filter((b) => !esDeMusica(b));
  caso("024 no quita ni cambia ningún objeto ajeno a música", perdidos.length === 0, perdidos.slice(0, 2).join(" | "));
  caso("024 sólo agrega o cambia objetos de música", ajenos.length === 0, ajenos.slice(0, 2).join(" | "));

  const migradas = consulta("select string_agg(posicion || ':' || titulo || ':' || coalesce(spotify_track_id, '-'), ',' order by posicion) from public.musica_canciones");
  caso("las destacadas existentes pasaron a canciones, en orden y sin ids", migradas === "1:Uno:-,2:Dos:-,3:Tres:-", migradas);
  caso("artistas_tmdb arrancó como mapa vacío en el álbum existente", consulta("select artistas_tmdb::text from public.musica_albumes") === "{}");

  await ESPERA_POSTGREST();
  const nueva = await rpc();
  const fila = nueva.json?.[0] ?? {};
  caso("después de la 024: la RPC responde 200 con la forma nueva",
    nueva.status === 200 && JSON.stringify(Object.keys(fila).sort()) === JSON.stringify(["anio", "artistas", "artistas_tmdb", "canciones", "clase", "edicion", "relacion", "spotify_album_id", "temporada", "titulo", "youtube_music_id"]),
    nueva.texto);
  caso("las canciones migradas viajan sin ids (nada sin verificar)",
    JSON.stringify(fila.canciones) === JSON.stringify([1, 2, 3].map((i) => ({ titulo: ["Uno", "Dos", "Tres"][i - 1], spotify_track_id: null, youtube_video_id: null }))), JSON.stringify(fila.canciones));
  caso("la RPC no expone campos internos", !nueva.texto.includes("NOTA_SECRETA") && !nueva.texto.includes("musicbrainz"));

  let r = await http("/rest/v1/musica_canciones?select=*");
  caso("anon: GET musica_canciones rechazado (401 42501)", r.status === 401 && r.json?.code === "42501", r.texto);
  r = await http("/rest/v1/musica_canciones", { metodo: "POST", cuerpo: { album_id: "00000000-0000-4000-a000-000000000001", posicion: 4, titulo: "x" } });
  caso("anon: POST musica_canciones rechazado", r.status === 401, r.texto);
  r = await http("/rest/v1/rpc/musica_artistas_tmdb_validos", { metodo: "POST", cuerpo: { p_artistas: [], p_mapa: {} } });
  caso("anon: el validador de artistas no es invocable", r.status === 401 || r.status === 404, r.texto);
  r = await http("/rest/v1/musica_albumes?select=artistas_tmdb");
  caso("anon: GET musica_albumes sigue rechazado", r.status === 401 && r.json?.code === "42501", r.texto);

  // --- 2. verificar-024 (roles y MFA reales) ------------------------------------
  aplicar("vaciar datos para verificar-024", BORRAR_DATOS);
  const v24 = verificar("supabase/verificar-024.sql");
  caso(`verificar-024 (${v24.n} casos)`, v24.ok, v24.detalle);

  // --- 3. Reversión -------------------------------------------------------------
  aplicar("datos de la 024 para la reversión", DATOS_024);

  let p = psql(bloque("ELIMINAR"), { uno: false });
  caso("ELIMINAR (023) se niega con la 024 aplicada", p.status !== 0 && /024 está aplicada/.test(p.stderr), p.stderr);
  p = psql(bloque("ELIMINAR_024"), { uno: false });
  caso("ELIMINAR_024 se niega antes de REVERTIR_024_RPC", p.status !== 0 && /REVERTIR_024_RPC/.test(p.stderr), p.stderr);

  aplicar("REVERTIR_024_RPC", bloque("REVERTIR_024_RPC"), { uno: false });
  await ESPERA_POSTGREST();
  const revertida = await rpc();
  caso("REVERTIR_024_RPC: la RPC vuelve a la forma de la 023, con destacadas desde las canciones",
    revertida.status === 200 && revertida.json?.[0]?.destacadas?.join(",") === "Primera,Segunda" && !("canciones" in (revertida.json?.[0] ?? {})), revertida.texto);
  caso("REVERTIR_024_RPC no borró nada: canciones e ids de artistas siguen",
    consulta("select count(*) from public.musica_canciones") === "2" && consulta("select artistas_tmdb::text from public.musica_albumes") === '{"Hans Zimmer": 947}');
  caso("REVERTIR_024_RPC conserva los permisos de la RPC",
    consulta("select has_function_privilege('anon', 'public.musica_de_titulo(integer, text)', 'execute') and (select prosecdef from pg_proc where oid = 'public.musica_de_titulo(integer, text)'::regprocedure)") === "t");
  p = psql(bloque("ELIMINAR_024"), { uno: false });
  caso("ELIMINAR_024 se niega mientras haya canciones o ids de artistas", p.status !== 0 && /Hay canciones/.test(p.stderr), p.stderr);

  aplicar("vaciar datos", BORRAR_DATOS);
  aplicar("ELIMINAR_024", bloque("ELIMINAR_024"), { uno: false });
  const v23 = verificar("supabase/verificar-023.sql");
  caso(`tras revertir, el esquema vuelve a ser el de la 023: verificar-023 (${v23.n} casos)`, v23.ok, v23.detalle);

  aplicar("024 otra vez", archivo("supabase/migrations/024_musica_canciones.sql"));
  const v24b = verificar("supabase/verificar-024.sql");
  caso(`la 024 se vuelve a aplicar: verificar-024 (${v24b.n} casos)`, v24b.ok, v24b.detalle);
  p = psql(archivo("supabase/migrations/024_musica_canciones.sql"));
  caso("aplicar la 024 dos veces se niega sin tocar nada", p.status !== 0 && /ya está aplicada/.test(p.stderr), p.stderr);
}

let codigo = 0;
try { await main(); } catch (e) { console.error(`\nABORTADO: ${e.message}`); codigo = 2; }
finally {
  console.log(`\nRESULTADO: ${total - fallas} de ${total} comprobaciones OK, ${fallas} fallas`);
  if (!DEJAR) { try { supabase("stop", "--no-backup"); console.log("Base descartable eliminada."); } catch (e) { console.error(e.message); } }
}
process.exitCode = codigo || (fallas ? 1 : 0);
