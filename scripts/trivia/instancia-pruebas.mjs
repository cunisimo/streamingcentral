#!/usr/bin/env node
// Instancia LOCAL AISLADA para las baterías de «Yump Play» (etapas 1, 2 y 3).
//
//   node scripts/trivia/instancia-pruebas.mjs preparar   # levanta, arma el esquema y aplica 026-028
//   node scripts/trivia/instancia-pruebas.mjs detener    # la apaga y borra sus datos
//
// Por qué existe: las baterías de las etapas 1 y 2 FIJAN RELOJES DE PRUEBA (redefinen
// `trivia_hoy_ar()` y `trivia_cierre()` en la base), crean la tanda de hoy y la de la
// etapa 1 baja y sube 026/027. En la base del recorrido manual eso borra o altera lo que
// el dueño está probando. Esta instancia es OTRO `supabase start` del mismo repo, con
// `project_id = "yump-pruebas"` y otros puertos (554xx), así que su base, su API y sus
// cuentas no tienen nada que ver con la del recorrido (`streamingcentral`, 543xx).
//
// Las baterías la usan con:
//   YUMP_PROYECTO_LOCAL=yump-pruebas node --env-file=.env.pruebas-local scripts/trivia/<batería>.mjs
// (`YUMP_PROYECTO_LOCAL` elige el contenedor; `.env.pruebas-local`, la URL y las claves).
//
// Se arma en `.supabase-pruebas/` (ignorado por Git): copia de supabase/config.toml con el
// otro project_id y los puertos corridos, sin Studio, Realtime ni Storage (no hacen falta).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const PROYECTO = "yump-pruebas";
const DIR = ".supabase-pruebas";
const ENV = ".env.pruebas-local";
/** Puertos de la base del recorrido → los de la instancia aislada. */
export const PUERTOS = { 54321: 55421, 54322: 55422, 54320: 55420, 54329: 55429, 54323: 55423, 54324: 55424, 54327: 55427, 8083: 8183 };
const EXCLUIR = "studio,realtime,storage-api,imgproxy,logflare,vector,edge-runtime,supavisor,postgres-meta";

/** config.toml de la instancia: otro project_id y otros puertos. Pura, para el test. */
export function configAislada(toml) {
  let s = toml.replace(/^(\s*project_id\s*=\s*)"[^"]+"/m, `$1"${PROYECTO}"`);
  for (const [de, a] of Object.entries(PUERTOS)) s = s.replace(new RegExp(`^(\\s*(?:port|shadow_port|inspector_port)\\s*=\\s*)${de}\\b`, "gm"), `$1${a}`);
  return s;
}

/** El CLI de Supabase. En Windows, `supabase` es un shim de npm que `spawn` sin shell no
 *  ejecuta: se llama a su script con este mismo Node. `SUPABASE_JS` permite otra ruta. */
function cli() {
  const js = process.env.SUPABASE_JS ?? (process.env.APPDATA ? join(process.env.APPDATA, "npm", "node_modules", "supabase", "dist", "supabase.js") : null);
  return js && existsSync(js) ? [process.execPath, [js]] : ["supabase", []];
}
function supabase(args, opciones = {}) {
  const [cmd, pre] = cli();
  return correr(cmd, [...pre, ...args], opciones);
}
function supabaseSalida(args) {
  const [cmd, pre] = cli();
  return execFileSync(cmd, [...pre, ...args], { encoding: "utf8" });
}

function correr(cmd, args, opciones = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: false, ...opciones });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} salió con ${r.status}`);
}

function preparar() {
  mkdirSync(join(DIR, "supabase"), { recursive: true });
  writeFileSync(join(DIR, "supabase", "config.toml"), configAislada(readFileSync("supabase/config.toml", "utf8")));
  supabase(["start", "--workdir", DIR, "-x", EXCLUIR]);
  const env = supabaseSalida(["status", "-o", "env", "--workdir", DIR]);
  if (!/API_URL="?http:\/\/127\.0\.0\.1:55421/.test(env)) throw new Error("La instancia no quedó en el puerto 55421");
  writeFileSync(ENV, env);
  const conProyecto = { env: { ...process.env, YUMP_PROYECTO_LOCAL: PROYECTO } };
  // El esquema base (schema.sql + migraciones previas) y después las de Yump Play.
  correr(process.execPath, ["scripts/sala/db-local.mjs"], conProyecto);
  correr(process.execPath, ["--input-type=module", "-e", `
    const { aplicarArchivo, sqlOk } = await import("./scripts/comunidad/local.mjs");
    for (const f of ["026_trivia_partidas", "027_trivia_ranking", "028_torneos", "029_yump_play_acceso_home"]) aplicarArchivo("supabase/migrations/" + f + ".sql");
    console.log("026 a 029 aplicadas en", sqlOk("select current_database()"), "de ${PROYECTO}");`], conProyecto);
  console.log(`\nInstancia aislada lista. Baterías:\n  YUMP_PROYECTO_LOCAL=${PROYECTO} node --env-file=${ENV} scripts/trivia/<batería>.mjs`);
}

function detener() {
  supabase(["stop", "--workdir", DIR, "--no-backup"]);
  rmSync(ENV, { force: true });
}

if (process.argv[1]?.endsWith("instancia-pruebas.mjs")) {
  const orden = process.argv[2];
  if (orden === "preparar") preparar();
  else if (orden === "detener") detener();
  else { console.error("Uso: preparar | detener"); process.exit(2); }
}
