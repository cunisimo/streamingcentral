// «Su música» CP2: base local DESCARTABLE con la 023 y fixtures FICTICIOS, para
// probar la sección contra la RPC real y para la revisión visual.
//
//   node scripts/su-musica/revision-cp2.mjs           levanta, carga, prueba y deja corriendo
//   node scripts/su-musica/revision-cp2.mjs --bajar   detiene y borra el volumen
//
// Mismo aislamiento que probar-local.mjs: carpeta temporal, `project_id` y puertos
// propios (5572x), sin `link`, sin leer ningún `.env`, todo contra 127.0.0.1. No
// toca la base compartida `streamingcentral` ni Producción.
//
// Al terminar imprime cómo levantar `next dev` apuntando a esta base (la anon key
// que imprime es la de DEMO que la CLI usa en toda base local, no un secreto).
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PROYECTO = "yump-musica-cp2";
const CONTENEDOR = `supabase_db_${PROYECTO}`;
const API = "http://127.0.0.1:55721";
const DIR = path.join(os.tmpdir(), PROYECTO);

const CONFIG = `project_id = "${PROYECTO}"
[api]
enabled = true
port = 55721
schemas = ["public"]
[db]
port = 55722
shadow_port = 55720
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

function supabase(...args) {
  const r = spawnSync("supabase", [...args, "--workdir", DIR], {
    cwd: DIR, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 1 << 26,
    env: { ...process.env, SUPABASE_ACCESS_TOKEN: "" },
  });
  if (r.status !== 0) throw new Error(`supabase ${args.join(" ")}: ${r.stderr || r.stdout}`);
  return r.stdout;
}

function aplicar(nombre, sql, { uno = true, opciones = "" } = {}) {
  const args = ["exec", "-i", "-e", `PGOPTIONS=${opciones}`, CONTENEDOR, "psql", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-X", "-q", "-A", "-t"];
  if (uno) args.push("-1");
  const r = spawnSync("docker", args, { input: sql, encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`${nombre}: ${r.stderr}`);
  console.log(`aplicado: ${nombre}`);
}
const archivo = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");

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

// Escenarios de la ficha de Interestelar (movie 157336). Cambian sólo qué
// vínculos están publicados, sobre la base ya corriendo: no hace falta reiniciar
// nada, alcanza con recargar la ficha.
//   varios  → el álbum real + 3 de prueba (se ven 2 y «Ver 2 más»)
//   uno     → sólo el álbum real
//   ninguno → sin álbumes: la sección no aparece
const ESCENARIOS = { varios: ["i1", "a1", "a3", "a4"], uno: ["i1"], ninguno: [] };
const ESCENARIO_INICIAL = "varios";
// Cada álbum de los fixtures lleva su clave en `notas` («FIXTURE CP2 i1: …»).
function sqlEscenario(nombre) {
  const claves = ESCENARIOS[nombre];
  if (!claves) throw new Error(`Escenario desconocido: ${nombre}. Opciones: ${Object.keys(ESCENARIOS).join(", ")}`);
  const patrones = claves.length ? claves.map((c) => `'FIXTURE CP2 ${c}:%'`).join(", ") : "'(ninguno)'";
  return `update public.musica_titulos t set publicado = (a.notas like any (array[${patrones}]))
    from public.musica_albumes a where a.id = t.album_id and t.tmdb_id = 157336 and t.tipo = 'movie';`;
}

// `--escenario <nombre>`: cambia el escenario de la base que ya está corriendo.
const iEsc = process.argv.indexOf("--escenario");
if (iEsc > 0) {
  const nombre = process.argv[iEsc + 1];
  aplicar(`escenario ${nombre}`, sqlEscenario(nombre));
  console.log(`Listo: recargá la ficha de Interestelar. Escenario «${nombre}» (${ESCENARIOS[nombre].length} álbum/es).`);
  process.exit(0);
}

let fallas = 0, total = 0;
function caso(nombre, ok, detalle = "") {
  total++; if (!ok) fallas++;
  console.log(`${ok ? "OK   " : "FALLA"} ${nombre}${!ok && detalle ? ` -> ${String(detalle).slice(0, 300)}` : ""}`);
}

if (process.argv.includes("--bajar")) {
  if (fs.existsSync(path.join(DIR, "supabase", "config.toml"))) {
    try { supabase("stop", "--no-backup"); console.log("Base descartable detenida y volumen eliminado."); } catch (e) { console.error(e.message); }
  }
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.rmSync(path.join(RAIZ, ".env.su-musica-local"), { force: true });
  process.exit(0);
}

if (fs.existsSync(path.join(DIR, "supabase", "config.toml"))) {
  try { supabase("stop", "--no-backup"); } catch { /* no estaba corriendo */ }
}
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(DIR, "supabase"), { recursive: true });
fs.writeFileSync(path.join(DIR, "supabase", "config.toml"), CONFIG);

supabase("start", "-x", "studio,imgproxy,mailpit,realtime,storage-api,logflare,vector,edge-runtime,postgres-meta,supavisor");
const estado = supabase("status", "-o", "env");
const valor = (k) => new RegExp(`^${k}="?([^"\\r\\n]+)"?`, "m").exec(estado)?.[1] ?? "";
const ANON = valor("ANON_KEY");
if (!ANON || !valor("API_URL").includes("127.0.0.1:55721") || !valor("DB_URL").includes("127.0.0.1:55722")) {
  throw new Error(`El entorno no es el descartable: ${valor("API_URL")}`);
}
const nombre = execFileSync("docker", ["inspect", "--format", "{{.Name}}", CONTENEDOR], { encoding: "utf8" }).trim();
if (nombre !== `/${CONTENEDOR}`) throw new Error(`Contenedor inesperado: ${nombre}`);

// Historial COMPLETO en el orden de Producción (el de probar-historial.mjs), para
// que la ficha real funcione entera: votos, reseñas de la comunidad, Top, etc.
for (const f of ORDEN) aplicar(f, archivo(f));
aplicar("023_musica.sql", archivo("supabase/migrations/023_musica.sql"));
aplicar("024_musica_canciones.sql (sólo en esta base descartable)", archivo("supabase/migrations/024_musica_canciones.sql"));
aplicar("fixtures-cp2.sql", archivo("scripts/su-musica/fixtures-cp2.sql"), { uno: false, opciones: "-c yump.prueba_descartable=si" });
// Módulo de reseñas como está en Producción (comprobado el 30/10/2026): encendido y
// con publicación activa. Sin sesión, la ficha muestra la invitación a registrarse.
aplicar("config de reseñas como en Producción", "update comunidad.config set modulo_activo = true, publicacion_activa = true;");
aplicar(`escenario ${ESCENARIO_INICIAL}`, sqlEscenario(ESCENARIO_INICIAL));

// El camino de datos real que usa SuMusica: la RPC con la anon key.
async function rpc(cuerpo) {
  const res = await fetch(`${API}/rest/v1/rpc/musica_de_titulo`, {
    method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const COLUMNAS = ["titulo", "edicion", "clase", "relacion", "artistas", "artistas_tmdb", "anio", "spotify_album_id", "youtube_music_id", "temporada", "canciones"];
for (const [tipo, id, esperado] of [["movie", 900001, 0], ["movie", 157336, 4], ["movie", 900002, 2], ["movie", 900003, 4], ["tv", 900004, 3], ["movie", 900005, 1], ["tv", 157336, 0]]) {
  const r = await rpc({ p_tmdb_id: id, p_tipo: tipo });
  caso(`RPC ${tipo}:${id} devuelve ${esperado} álbum(es)`, r.status === 200 && r.json?.length === esperado, JSON.stringify(r));
  const filas = Array.isArray(r.json) ? r.json : [];
  caso(`RPC ${tipo}:${id} sólo con las columnas públicas`, filas.every((f) => JSON.stringify(Object.keys(f).sort()) === JSON.stringify([...COLUMNAS].sort())));
}
const inter = (await rpc({ p_tmdb_id: 157336, p_tipo: "movie" })).json ?? [];
caso("Interestelar: el álbum real trae 3 canciones con su id de YouTube Music y Hans Zimmer = 947",
  JSON.stringify(inter[0]?.canciones?.map((c) => [c.titulo, c.youtube_video_id])) === JSON.stringify([["Cornfield Chase", "7GlsxNI4LVI"], ["Dust", "iSQcqtKY1cA"], ["Day One", "UgkvcWx8oXw"]])
    && inter[0]?.artistas_tmdb?.["Hans Zimmer"] === 947, JSON.stringify(inter[0]));
caso("un id de canción sin verificar NO se expone", JSON.stringify(inter).indexOf("FqlpJUvC15E") === -1);
const orden = (await rpc({ p_tmdb_id: 900003, p_tipo: "movie" })).json?.map((f) => f.titulo) ?? [];
caso("RPC respeta `orden`", orden[0] === "Álbum de prueba: música original" && orden[3] === "Álbum de prueba: cuarto", orden.join(" | "));
const directa = await fetch(`${API}/rest/v1/musica_albumes?select=*`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
caso("anon no lee la tabla directamente", directa.status === 401);

// Entorno de `next dev` para la revisión visual (ignorado por Git). Sólo la URL
// local y la anon key de DEMO: se comprueba que lo sea antes de escribirla.
const SERVICIO = valor("SERVICE_ROLE_KEY");
for (const [clave, rol] of [[ANON, "anon"], [SERVICIO, "service_role"]]) {
  const demo = JSON.parse(Buffer.from(clave.split(".")[1], "base64url").toString());
  if (demo.iss !== "supabase-demo" || demo.role !== rol) throw new Error(`La clave ${rol} no es la de demo local`);
}
// Este archivo se carga DESPUÉS del entorno que trae el token de TMDB (ver
// docs/SU-MUSICA.md, «CP2B»): con varios --env-file gana el último, así que estas
// líneas pisan cualquier Supabase o Redis que ese entorno pudiera tener. Redis
// vacío = caché en memoria (lib/cache.ts usa `||`): la revisión NO toca Upstash.
fs.writeFileSync(path.join(RAIZ, ".env.su-musica-local"), [
  "# Generado por scripts/su-musica/revision-cp2.mjs: base local DESCARTABLE, claves de DEMO. Ignorado por Git.",
  `NEXT_PUBLIC_SUPABASE_URL=${API}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON}`,
  `SUPABASE_SERVICE_ROLE_KEY=${SERVICIO}`,
  "UPSTASH_REDIS_REST_URL=",
  "UPSTASH_REDIS_REST_TOKEN=",
  "KV_REST_API_URL=",
  "KV_REST_API_TOKEN=",
  "SU_MUSICA_REVISION_LOCAL=1",
  "",
].join("\n"));

console.log(`\nRESULTADO: ${total - fallas} de ${total} casos OK, ${fallas} fallas`);
console.log(`
Base descartable corriendo en ${API} (escenario «${ESCENARIO_INICIAL}»).
Ficha completa (necesita el token de TMDB del entorno local de salas):
  node --env-file=../streamingcentral/.env.sala-local --env-file=.env.su-musica-local node_modules/next/dist/bin/next dev -p 3210
  → http://localhost:3210/titulo/movie/157336
Cambiar de escenario: node scripts/su-musica/revision-cp2.mjs --escenario varios|uno|ninguno
Al terminar: node scripts/su-musica/revision-cp2.mjs --bajar`);
process.exitCode = fallas ? 1 : 0;
