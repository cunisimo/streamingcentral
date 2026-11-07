// Prueba 023_musica.sql contra una base DESCARTABLE. Ejecuta el comportamiento
// real: roles, RLS, RPC, PostgREST, sesión y MFA de Supabase Auth.
//
//   node scripts/su-musica/probar-local.mjs [--dejar]
//
// 🔴 AISLAMIENTO. El proyecto se crea en una carpeta temporal, con su propio
// `project_id` y sus propios puertos, sin `link` y sin leer ningún `.env`. Toda
// petición va a 127.0.0.1 y todo SQL va al contenedor de ese proyecto. El script
// aborta si algo de eso no se cumple. Al terminar borra el proyecto y su volumen,
// salvo con --dejar. No necesita ninguna credencial.
//
// Requiere Docker Desktop y la CLI de Supabase. No instala nada en el repositorio.
import { execFileSync, spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PROYECTO = "yump-musica-cp1";
const CONTENEDOR = `supabase_db_${PROYECTO}`;
const API = "http://127.0.0.1:55321";
const DIR = path.join(os.tmpdir(), PROYECTO);
const DEJAR = process.argv.includes("--dejar");

const CONFIG = `project_id = "${PROYECTO}"
[api]
enabled = true
port = 55321
schemas = ["public"]
[db]
port = 55322
shadow_port = 55320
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
enable_signup = true
[auth.email]
enable_signup = true
enable_confirmations = false
[auth.mfa]
max_enrolled_factors = 10
[auth.mfa.totp]
enroll_enabled = true
verify_enabled = true
`;

let fallas = 0;
let total = 0;
function caso(nombre, ok, detalle = "") {
  total++;
  if (!ok) fallas++;
  console.log(`${ok ? "OK   " : "FALLA"} ${nombre}${!ok && detalle ? ` -> ${detalle}` : ""}`);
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
  return spawnSync("docker", args, { input: sql, encoding: "utf8", maxBuffer: 1 << 26 });
}

function aplicar(nombre, sql, opts) {
  const r = psql(sql, opts);
  if (r.status !== 0) throw new Error(`${nombre}: ${r.stderr}`);
  console.log(`aplicado: ${nombre}`);
  return r;
}

const archivo = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");

// Los bloques de reversión están comentados: se les quita el prefijo para correrlos.
function bloque(nombre) {
  const m = new RegExp(`-- @bloque ${nombre}\\n([\\s\\S]*?)-- @fin`).exec(archivo("supabase/musica-reversion.sql").replace(/\r\n/g, "\n"));
  if (!m) throw new Error(`No existe el bloque ${nombre}`);
  return m[1].split("\n").filter((l) => l.startsWith("--| ")).map((l) => l.slice(4)).join("\n");
}

let ANON = "";
async function http(ruta, { token, metodo = "GET", cuerpo } = {}) {
  const url = new URL(ruta, API);
  if (url.hostname !== "127.0.0.1") throw new Error("Petición fuera de la base local");
  const res = await fetch(url, {
    method: metodo,
    headers: { apikey: ANON, Authorization: `Bearer ${token ?? ANON}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await res.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* sin cuerpo JSON */ }
  return { status: res.status, json, texto };
}
const rpc = (cuerpo, token) => http("/rest/v1/rpc/musica_de_titulo", { metodo: "POST", cuerpo, token });
const alta = (correo) => http("/auth/v1/signup", { metodo: "POST", cuerpo: { email: correo, password: "Prueba-local-123456" } });

function totp(secreto) {
  const alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secreto.replace(/=+$/, "").toUpperCase()) bits += alfabeto.indexOf(c).toString(2).padStart(5, "0");
  const clave = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const paso = Buffer.alloc(8);
  paso.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", clave).update(paso).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, "0");
}

async function factorVerificado(token, nombre) {
  const f = await http("/auth/v1/factors", { metodo: "POST", token, cuerpo: { factor_type: "totp", friendly_name: nombre } });
  if (!f.json?.id) throw new Error(`Alta de factor: ${f.texto}`);
  const c = await http(`/auth/v1/factors/${f.json.id}/challenge`, { metodo: "POST", token, cuerpo: {} });
  const v = await http(`/auth/v1/factors/${f.json.id}/verify`, {
    metodo: "POST", token, cuerpo: { challenge_id: c.json.id, code: totp(f.json.totp.secret) },
  });
  if (!v.json?.access_token) throw new Error(`Verificación de factor: ${v.texto}`);
  return v.json.access_token;
}

const ALBUM = {
  titulo: "Album de prueba", clase: "score", artistas: ["Artista"], anio: 2014, destacadas: ["Tema"],
  spotify_album_id: "a".repeat(22), spotify_verificado_en: "2026-11-02",
  estado: "verificado", fuentes: ["https://musicbrainz.org/x", "https://www.wikidata.org/wiki/Q1"],
  primera_revision_en: "2026-11-01T10:00:00Z", segunda_revision_en: "2026-11-02T10:00:00Z", notas: "NOTA_SECRETA",
};

async function pruebasHttp() {
  console.log("\n--- HTTP: anon ---");
  let r = await http("/rest/v1/musica_albumes?select=*");
  caso("anon: GET musica_albumes rechazado", r.status === 401 && r.json?.code === "42501", r.texto);
  r = await http("/rest/v1/musica_titulos?select=*");
  caso("anon: GET musica_titulos rechazado", r.status === 401 && r.json?.code === "42501", r.texto);
  r = await http("/rest/v1/musica_albumes", { metodo: "POST", cuerpo: ALBUM });
  caso("anon: POST rechazado", r.status === 401, r.texto);
  r = await rpc({ p_tmdb_id: 100, p_tipo: "movie" });
  caso("anon: RPC responde 200 y vacío", r.status === 200 && Array.isArray(r.json) && r.json.length === 0, r.texto);
  r = await rpc({});
  caso("anon: RPC sin parámetros no lista nada", r.status !== 200 || r.json?.length === 0, r.texto);
  r = await http("/rest/v1/rpc/musica_cantidad_fuentes", { metodo: "POST", cuerpo: { p_fuentes: [] } });
  caso("anon: función interna rechazada", r.status === 401 || r.status === 404, r.texto);

  console.log("\n--- HTTP: usuario común ---");
  const comun = await alta("comun@prueba.invalid");
  const tc = comun.json?.access_token;
  caso("Alta de usuario común", !!tc, comun.texto);
  r = await http("/rest/v1/musica_albumes?select=*", { token: tc });
  caso("Común: GET devuelve 0 filas", r.status === 200 && r.json.length === 0, r.texto);
  r = await http("/rest/v1/musica_albumes", { metodo: "POST", cuerpo: ALBUM, token: tc });
  caso("Común: POST rechazado por RLS", r.status === 403 && r.json?.code === "42501", r.texto);
  r = await rpc({ p_tmdb_id: 100, p_tipo: "movie" }, tc);
  caso("Común: usa la RPC", r.status === 200, r.texto);

  console.log("\n--- HTTP: administrador con MFA real ---");
  const admin = await alta("admin@prueba.invalid");
  const uid = admin.json?.user?.id;
  let ta = admin.json?.access_token;
  caso("Alta de administrador", !!ta && !!uid, admin.texto);
  aplicar("marcar admin de prueba", `update public.profiles set is_admin = true where id = '${uid}';`);
  r = await http("/rest/v1/musica_albumes", { metodo: "POST", cuerpo: ALBUM, token: ta });
  caso("Admin aal1: POST rechazado", r.status === 403, r.texto);
  ta = await factorVerificado(ta, "uno");
  r = await http("/rest/v1/musica_albumes", { metodo: "POST", cuerpo: ALBUM, token: ta });
  caso("Admin aal2 con un factor: POST rechazado", r.status === 403, r.texto);
  ta = await factorVerificado(ta, "dos");
  r = await http("/rest/v1/musica_albumes", { metodo: "POST", cuerpo: ALBUM, token: ta });
  caso("Admin aal2 con dos factores: crea el álbum", r.status === 201, r.texto);
  const albumId = r.json?.[0]?.id;
  r = await http("/rest/v1/musica_titulos", { metodo: "POST", token: ta, cuerpo: { tmdb_id: 100, tipo: "movie", album_id: albumId, publicado: true } });
  caso("Admin con MFA: publica el vínculo", r.status === 201, r.texto);
  const borrador = await http("/rest/v1/musica_albumes", { metodo: "POST", token: ta, cuerpo: { titulo: "Borrador", clase: "score", artistas: ["X"] } });
  r = await http("/rest/v1/musica_titulos", { metodo: "POST", token: ta, cuerpo: { tmdb_id: 101, tipo: "movie", album_id: borrador.json?.[0]?.id, publicado: true } });
  caso("Admin con MFA: no puede publicar un borrador", r.status === 400 && r.json?.code === "23514", r.texto);

  console.log("\n--- HTTP: lo que recibe el público ---");
  r = await rpc({ p_tmdb_id: 100, p_tipo: "movie" });
  caso("anon: ve el álbum publicado", r.status === 200 && r.json?.length === 1, r.texto);
  caso("anon: columnas exactas", JSON.stringify(Object.keys(r.json?.[0] ?? {}).sort()) === JSON.stringify(
    ["anio", "artistas", "clase", "destacadas", "edicion", "relacion", "spotify_album_id", "temporada", "titulo", "youtube_music_id"]), r.texto);
  caso("anon: sin texto interno", !r.texto.includes("NOTA_SECRETA") && !r.texto.includes("musicbrainz"));
  r = await rpc({ p_tmdb_id: -1, p_tipo: "movie" });
  caso("HTTP: ID negativo, 200 y vacío", r.status === 200 && r.json?.length === 0, r.texto);
  r = await rpc({ p_tmdb_id: null, p_tipo: null });
  caso("HTTP: nulos, 200 y vacío", r.status === 200 && r.json?.length === 0, r.texto);
  r = await rpc({ p_tmdb_id: "abc", p_tipo: "movie" });
  caso("HTTP: ID no numérico, error sin datos", r.status >= 400 && !r.texto.includes("Album de prueba"), r.texto);

  console.log("\n--- Reversión no destructiva ---");
  const filas = () => psql("select (select count(*) from public.musica_albumes), (select count(*) from public.musica_titulos);", { uno: false }).stdout.trim();
  const antes = filas();
  aplicar("CORTAR_LECTURA", bloque("CORTAR_LECTURA"));
  r = await rpc({ p_tmdb_id: 100, p_tipo: "movie" });
  caso("Cortar: la RPC queda rechazada", r.status === 401 && r.json?.code === "42501", r.texto);
  caso("Cortar: no se pierde ningún dato", filas() === antes);
  aplicar("RESTAURAR_LECTURA", bloque("RESTAURAR_LECTURA"));
  r = await rpc({ p_tmdb_id: 100, p_tipo: "movie" });
  caso("Restaurar: la RPC vuelve a responder", r.status === 200 && r.json?.length === 1, r.texto);
  aplicar("DESPUBLICAR", bloque("DESPUBLICAR"), { uno: false });
  r = await rpc({ p_tmdb_id: 100, p_tipo: "movie" });
  caso("Despublicar: la RPC no devuelve nada", r.status === 200 && r.json?.length === 0, r.texto);
  caso("Despublicar: no se pierde ningún dato", filas() === antes);
  r = await http("/rest/v1/musica_respaldo_publicados?select=*");
  caso("Despublicar: el respaldo no es legible por anon", r.status === 401 || r.status === 404, r.texto);
  aplicar("RESTAURAR_PUBLICADOS", bloque("RESTAURAR_PUBLICADOS"), { uno: false });
  r = await rpc({ p_tmdb_id: 100, p_tipo: "movie" });
  caso("Restaurar: vuelve lo que estaba publicado", r.status === 200 && r.json?.length === 1, r.texto);
  caso("Restaurar: no se pierde ningún dato", filas() === antes);
  // Regresión: ELIMINAR tiene que negarse con datos. Antes, su "confirmación" la
  // fijaba el mismo bloque y no frenaba nada.
  const conDatos = psql(bloque("ELIMINAR"), { uno: false });
  caso("Eliminar: se niega mientras haya datos", conDatos.status !== 0 && /tiene datos/.test(conDatos.stderr), conDatos.stderr.slice(0, 300));
  caso("Eliminar: el intento fallido no borró nada", filas() === antes);
  aplicar("vaciar el catálogo (paso previo y deliberado)", "delete from public.musica_titulos; delete from public.musica_albumes;");
  aplicar("ELIMINAR (solo en esta base descartable)", bloque("ELIMINAR"), { uno: false });
  const sigue = psql("select to_regclass('public.musica_albumes') is null and to_regclass('public.musica_titulos') is null;", { uno: false }).stdout.trim();
  caso("Eliminar: el esquema desaparece", sigue === "t", sigue);
  aplicar("023 sobre la base limpia (reaplicación tras eliminar)", archivo("supabase/migrations/023_musica.sql"));
  caso("La migración se puede volver a aplicar tras eliminar", true);
}

async function main() {
  const version = execFileSync("docker", ["version", "--format", "{{.Server.Version}}"], { encoding: "utf8" }).trim();
  console.log(`Docker ${version}. Proyecto descartable: ${PROYECTO}, en ${DIR}`);
  // Una corrida anterior con --dejar: se descarta, siempre se parte de cero.
  if (fs.existsSync(path.join(DIR, "supabase", "config.toml"))) {
    try { supabase("stop", "--no-backup"); } catch { /* no estaba corriendo */ }
  }
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIR, "supabase"), { recursive: true });
  fs.writeFileSync(path.join(DIR, "supabase", "config.toml"), CONFIG);

  supabase("start", "-x", "studio,imgproxy,mailpit,realtime,storage-api,logflare,vector,edge-runtime,postgres-meta,supavisor");
  const estado = supabase("status", "-o", "env");
  const valor = (k) => new RegExp(`^${k}="?([^"\\r\\n]+)"?`, "m").exec(estado)?.[1] ?? "";
  ANON = valor("ANON_KEY");
  const apiUrl = valor("API_URL");
  const dbUrl = valor("DB_URL");
  if (!ANON || !apiUrl.includes("127.0.0.1:55321") || !dbUrl.includes("127.0.0.1:55322")) {
    throw new Error(`El entorno no es el descartable: ${apiUrl} ${dbUrl}`);
  }
  const nombre = execFileSync("docker", ["inspect", "--format", "{{.Name}}", CONTENEDOR], { encoding: "utf8" }).trim();
  if (nombre !== `/${CONTENEDOR}`) throw new Error(`Contenedor inesperado: ${nombre}`);
  console.log(`Entorno comprobado: ${apiUrl}, contenedor ${CONTENEDOR}`);

  aplicar("schema.sql", archivo("supabase/schema.sql"));
  aplicar("007_top_manual.sql", archivo("supabase/migrations/007_top_manual.sql"));
  aplicar("023_musica.sql", archivo("supabase/migrations/023_musica.sql"));

  console.log("\n--- SQL: supabase/verificar-023.sql ---");
  const v = psql(archivo("supabase/verificar-023.sql"), { uno: false, opciones: "-c yump.prueba_descartable=si" });
  const lineas = v.stdout.split(/\r?\n/).filter((l) => /^\d+\|/.test(l));
  for (const l of lineas) {
    const [, resultado, ...resto] = l.split("|");
    caso(`SQL: ${resto.join("|")}`, resultado === "OK");
  }
  if (v.status !== 0 && !lineas.length) throw new Error(`verificar-023.sql: ${v.stderr}`);
  caso("SQL: verificar-023 no falló", v.status === 0 && lineas.length > 0, v.stderr.slice(0, 400));
  const resto = psql("select count(*) from public.musica_albumes;", { uno: false }).stdout.trim();
  caso("SQL: la verificación no dejó filas (ROLLBACK)", resto === "0", resto);

  await pruebasHttp();
}

let codigo = 0;
try {
  await main();
} catch (e) {
  console.error(`\nABORTADO: ${e.message}`);
  codigo = 2;
} finally {
  console.log(`\nRESULTADO: ${total - fallas} de ${total} casos OK, ${fallas} fallas`);
  if (!DEJAR) {
    try {
      supabase("stop", "--no-backup");
      console.log("Proyecto descartable detenido y su volumen eliminado.");
    } catch (e) {
      console.error(`No se pudo detener el proyecto: ${e.message}`);
    }
  }
}
process.exit(codigo || (fallas ? 1 : 0));
