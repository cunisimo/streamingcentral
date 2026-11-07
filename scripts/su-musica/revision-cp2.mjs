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

aplicar("schema.sql", archivo("supabase/schema.sql"));
aplicar("007_top_manual.sql", archivo("supabase/migrations/007_top_manual.sql"));
aplicar("023_musica.sql", archivo("supabase/migrations/023_musica.sql"));
aplicar("fixtures-cp2.sql", archivo("scripts/su-musica/fixtures-cp2.sql"), { uno: false, opciones: "-c yump.prueba_descartable=si" });

// El camino de datos real que usa SuMusica: la RPC con la anon key.
async function rpc(cuerpo) {
  const res = await fetch(`${API}/rest/v1/rpc/musica_de_titulo`, {
    method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const COLUMNAS = ["titulo", "edicion", "clase", "relacion", "artistas", "anio", "destacadas", "spotify_album_id", "youtube_music_id", "temporada"];
for (const [tipo, id, esperado] of [["movie", 900001, 0], ["movie", 157336, 1], ["movie", 900002, 2], ["movie", 900003, 4], ["tv", 900004, 3], ["movie", 900005, 1], ["tv", 157336, 0]]) {
  const r = await rpc({ p_tmdb_id: id, p_tipo: tipo });
  caso(`RPC ${tipo}:${id} devuelve ${esperado} álbum(es)`, r.status === 200 && r.json?.length === esperado, JSON.stringify(r));
  const filas = Array.isArray(r.json) ? r.json : [];
  caso(`RPC ${tipo}:${id} sólo con las 10 columnas públicas`, filas.every((f) => JSON.stringify(Object.keys(f).sort()) === JSON.stringify([...COLUMNAS].sort())));
}
const orden = (await rpc({ p_tmdb_id: 900003, p_tipo: "movie" })).json?.map((f) => f.titulo) ?? [];
caso("RPC respeta `orden`", orden[0] === "Álbum de prueba: música original" && orden[3] === "Álbum de prueba: cuarto", orden.join(" | "));
const directa = await fetch(`${API}/rest/v1/musica_albumes?select=*`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
caso("anon no lee la tabla directamente", directa.status === 401);

// Entorno de `next dev` para la revisión visual (ignorado por Git). Sólo la URL
// local y la anon key de DEMO: se comprueba que lo sea antes de escribirla.
const demo = JSON.parse(Buffer.from(ANON.split(".")[1], "base64url").toString());
if (demo.iss !== "supabase-demo" || demo.role !== "anon") throw new Error("La anon key no es la de demo local");
fs.writeFileSync(path.join(RAIZ, ".env.su-musica-local"), [
  "# Generado por scripts/su-musica/revision-cp2.mjs: base local DESCARTABLE, clave de DEMO. Ignorado por Git.",
  `NEXT_PUBLIC_SUPABASE_URL=${API}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON}`,
  "SU_MUSICA_REVISION_LOCAL=1",
  "",
].join("\n"));

console.log(`\nRESULTADO: ${total - fallas} de ${total} casos OK, ${fallas} fallas`);
console.log(`
Base descartable corriendo en ${API}. Revisión visual:
  node --env-file=.env.su-musica-local node_modules/next/dist/bin/next dev -p 3210
  (o la configuración «su-musica-local» de .claude/launch.json)
  y abrir http://localhost:3210/revision-local/su-musica
Al terminar: node scripts/su-musica/revision-cp2.mjs --bajar`);
process.exitCode = fallas ? 1 : 0;
