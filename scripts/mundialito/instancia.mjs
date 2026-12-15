#!/usr/bin/env node
// Instancia LOCAL AISLADA de «Mundialito Yump»: baterías y versión navegable para la revisión.
//
//   node scripts/mundialito/instancia.mjs preparar   # levanta, arma el esquema y aplica 026-032 y 034
//   node scripts/mundialito/instancia.mjs detener    # la apaga y borra sus datos
//
// Es OTRO `supabase start` del mismo repo (`project_id = "yump-mundialito"`, puertos 556xx),
// separado de la base del recorrido manual (`streamingcentral`, 543xx) y de la de las baterías
// de la trivia (`yump-pruebas`, 554xx): nada de lo que se prueba acá toca cuentas, partidas ni
// votos de otra base. Las baterías la eligen con:
//   YUMP_PROYECTO_LOCAL=yump-mundialito node --env-file=.env.mundialito-local scripts/mundialito/<batería>.mjs
//
// Se arma en `.supabase-mundialito/` y deja las claves locales en `.env.mundialito-local`
// (los dos ignorados por Git). Las claves del CLI no son secretas; igual no se versionan.
//
// `MUNDIALITO_INSTANCIA=bateria` arma OTRA instancia descartable sólo para la batería
// (`yump-mundialito-bateria`, puertos 557xx, `.supabase-mundialito-bateria/`,
// `.env.mundialito-bateria-local`): la batería se niega a correr donde hay un recorrido manual
// preparado, y así no hace falta desarmar la revisión del dueño para correrla (15/12/2026).
//   MUNDIALITO_INSTANCIA=bateria node scripts/mundialito/instancia.mjs preparar
//   YUMP_PROYECTO_LOCAL=yump-mundialito-bateria node --env-file=.env.mundialito-bateria-local scripts/mundialito/pruebas-local.mjs
//   MUNDIALITO_INSTANCIA=bateria node scripts/mundialito/instancia.mjs detener
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BATERIA = process.env.MUNDIALITO_INSTANCIA === "bateria";
export const PROYECTO = BATERIA ? "yump-mundialito-bateria" : "yump-mundialito";
const DIR = BATERIA ? ".supabase-mundialito-bateria" : ".supabase-mundialito";
const ENV = BATERIA ? ".env.mundialito-bateria-local" : ".env.mundialito-local";
const BASE = { 54321: 55621, 54322: 55622, 54320: 55620, 54329: 55629, 54323: 55623, 54324: 55624, 54327: 55627, 8083: 8283 };
export const PUERTOS = Object.fromEntries(Object.entries(BASE).map(([de, a]) => [de, BATERIA ? a + 100 : a]));
const API = PUERTOS[54321];
const EXCLUIR = "studio,realtime,storage-api,imgproxy,logflare,vector,edge-runtime,supavisor,postgres-meta";
export const MIGRACIONES = [
  "026_trivia_partidas", "027_trivia_ranking", "028_torneos", "029_yump_play_acceso_home",
  "030_trivia_ranking_movimiento", "031_torneos_inscripcion_tardia", "032_yump_play_presentacion", "034_mundialito",
];

export function configAislada(toml) {
  let s = toml.replace(/^(\s*project_id\s*=\s*)"[^"]+"/m, `$1"${PROYECTO}"`);
  for (const [de, a] of Object.entries(PUERTOS)) s = s.replace(new RegExp(`^(\\s*(?:port|shadow_port|inspector_port)\\s*=\\s*)${de}\\b`, "gm"), `$1${a}`);
  return s;
}

function cli() {
  const js = process.env.SUPABASE_JS ?? (process.env.APPDATA ? join(process.env.APPDATA, "npm", "node_modules", "supabase", "dist", "supabase.js") : null);
  return js && existsSync(js) ? [process.execPath, [js]] : ["supabase", []];
}
function correr(cmd, args, opciones = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: false, ...opciones });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} salió con ${r.status}`);
}
const supabase = (args) => { const [cmd, pre] = cli(); correr(cmd, [...pre, ...args]); };
const supabaseSalida = (args) => { const [cmd, pre] = cli(); return execFileSync(cmd, [...pre, ...args], { encoding: "utf8" }); };

function preparar() {
  mkdirSync(join(DIR, "supabase"), { recursive: true });
  writeFileSync(join(DIR, "supabase", "config.toml"), configAislada(readFileSync("supabase/config.toml", "utf8")));
  supabase(["start", "--workdir", DIR, "-x", EXCLUIR]);
  const env = supabaseSalida(["status", "-o", "env", "--workdir", DIR]);
  if (!new RegExp(`API_URL="?http://127\\.0\\.0\\.1:${API}`).test(env)) throw new Error(`La instancia no quedó en el puerto ${API}`);
  // Las variables que lee la app (Next) además de las del CLI que usan los arneses.
  const v = (k) => (env.match(new RegExp(`^${k}="?([^"\\n]+)"?`, "m")) || [])[1] ?? "";
  writeFileSync(ENV, `${env.trim()}\nNEXT_PUBLIC_SUPABASE_URL=${v("API_URL")}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${v("ANON_KEY")}\nSUPABASE_SERVICE_ROLE_KEY=${v("SERVICE_ROLE_KEY")}\n`);
  const conProyecto = { env: { ...process.env, YUMP_PROYECTO_LOCAL: PROYECTO } };
  correr(process.execPath, ["scripts/sala/db-local.mjs"], conProyecto);
  correr(process.execPath, ["--input-type=module", "-e", `
    const { aplicarArchivo, sqlOk } = await import("./scripts/comunidad/local.mjs");
    for (const f of ${JSON.stringify(MIGRACIONES)}) aplicarArchivo("supabase/migrations/" + f + ".sql");
    console.log("migraciones aplicadas en", sqlOk("select current_database()"), "de ${PROYECTO}");`], conProyecto);
  console.log(`\nInstancia lista (API http://127.0.0.1:${API}).\n  YUMP_PROYECTO_LOCAL=${PROYECTO} node --env-file=${ENV} scripts/mundialito/pruebas-local.mjs`);
}

function detener() {
  supabase(["stop", "--workdir", DIR, "--no-backup"]);
  rmSync(ENV, { force: true });
}

if (process.argv[1]?.endsWith("instancia.mjs")) {
  const orden = process.argv[2];
  if (orden === "preparar") preparar();
  else if (orden === "detener") detener();
  else { console.error("Uso: preparar | detener"); process.exit(2); }
}
