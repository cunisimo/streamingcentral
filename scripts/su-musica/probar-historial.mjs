// Compatibilidad de 023_musica.sql con el historial COMPLETO de migraciones,
// en una base DESCARTABLE.
//
//   node scripts/su-musica/probar-historial.mjs --con-023 [--dejar]
//   node scripts/su-musica/probar-historial.mjs --sin-023 [--dejar]
//
// Se corre desde la RAÍZ de una COPIA del repositorio cuyo supabase/config.toml
// tiene otro `project_id` y otros puertos (lo prepara quien lo invoca; ver
// docs/SU-MUSICA.md). Así las baterías existentes, que eligen el contenedor por
// ese `project_id`, apuntan a la base descartable y nunca a la compartida.
//
// RECONSTRUCCIÓN. El proyecto no usa el historial del CLI: Producción se armó con
// schema.sql y las migraciones aplicadas a mano. Orden reproducido, el de
// docs/ESTADO.md: schema.sql, 001–003, 005–010, 022 y después 011–021.
// 004_news.sql no está en el repositorio y no se puede reproducir.
//
// Con --con-023, además:
//   1. volcado del esquema antes y después de 023: lo único que puede aparecer
//      son objetos de música, y no puede desaparecer ni cambiar nada;
//   2. supabase/verificar-023.sql;
//   3. el bloque ELIMINAR de la reversión deja el volcado IDÉNTICO al previo, y la
//      023 se vuelve a aplicar;
//   4. las baterías existentes, sobre la base CON 023.
// Con --sin-023 corre sólo las baterías, como línea de base para atribuir fallas.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const CON = process.argv.includes("--con-023");
const SIN = process.argv.includes("--sin-023");
if (CON === SIN) { console.error("Indicar --con-023 o --sin-023"); process.exit(2); }
const DEJAR = process.argv.includes("--dejar");

const config = fs.readFileSync("supabase/config.toml", "utf8");
const PROYECTO = /^\s*project_id\s*=\s*"([^"]+)"/m.exec(config)?.[1];
if (!PROYECTO || PROYECTO === "streamingcentral") {
  console.error("Este script corre sólo en una copia con un project_id propio, nunca sobre la base compartida.");
  process.exit(2);
}
const CONTENEDOR = `supabase_db_${PROYECTO}`;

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
    fs.readdirSync("supabase/migrations").find((f) => f.startsWith(`0${n}_`) && !f.endsWith("_down.sql"))).map((f) => `supabase/migrations/${f}`),
];

const BATERIAS = [
  "scripts/sala/pruebas-rls.mjs",
  ...fs.readdirSync("scripts/comunidad")
    .filter((f) => /^pruebas-.*\.mjs$/.test(f))
    .map((f) => `scripts/comunidad/${f}`),
];

let fallas = 0, total = 0;
function caso(nombre, ok, detalle = "") {
  total++; if (!ok) fallas++;
  console.log(`${ok ? "OK   " : "FALLA"} ${nombre}${!ok && detalle ? ` -> ${detalle}` : ""}`);
}

function supabase(...args) {
  const r = spawnSync("supabase", args, { encoding: "utf8", shell: process.platform === "win32", maxBuffer: 1 << 26, env: { ...process.env, SUPABASE_ACCESS_TOKEN: "" } });
  if (r.status !== 0) throw new Error(`supabase ${args.join(" ")}: ${r.stderr || r.stdout}`);
  return r.stdout;
}
function psql(sql, { uno = true, opciones = "" } = {}) {
  const args = ["exec", "-i", "-e", `PGOPTIONS=${opciones}`, CONTENEDOR, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-X", "-q", "-A", "-t"];
  if (uno) args.push("-1");
  return spawnSync("docker", args, { input: sql, encoding: "utf8", maxBuffer: 1 << 27 });
}
function aplicar(ruta, sql = fs.readFileSync(ruta, "utf8"), opts) {
  const r = psql(sql, opts);
  if (r.status !== 0) throw new Error(`${ruta}: ${r.stderr.trim()}`);
  console.log(`aplicado: ${ruta}`);
}

// Volcado del esquema en bloques (pg_dump separa cada objeto con una línea vacía).
function volcado() {
  const r = spawnSync("docker", ["exec", CONTENEDOR, "pg_dump", "-U", "postgres", "-d", "postgres", "--schema-only"], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`pg_dump: ${r.stderr}`);
  const texto = r.stdout.replace(/\r\n/g, "\n").split("\n").filter((l) => !/^\\(un)?restrict /.test(l)).join("\n");
  return new Set(texto.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean));
}
const menos = (a, b) => [...a].filter((x) => !b.has(x));
const esDeMusica = (bloque) => /musica_(albumes|titulos|de_titulo|cantidad_fuentes|validar_publicacion)/.test(bloque);

function bloqueReversion(nombre) {
  const t = fs.readFileSync("supabase/musica-reversion.sql", "utf8").replace(/\r\n/g, "\n");
  const m = new RegExp(`-- @bloque ${nombre}\\n([\\s\\S]*?)-- @fin`).exec(t);
  return m[1].split("\n").filter((l) => l.startsWith("--| ")).map((l) => l.slice(4)).join("\n");
}

function correrBaterias(env) {
  const resumen = [];
  for (const b of BATERIAS) {
    const t0 = Date.now();
    const r = spawnSync(process.execPath, [b], { encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 1 << 27, timeout: 15 * 60_000 });
    const salida = `${r.stdout}\n${r.stderr}`;
    const ok = (salida.match(/^\s*(✔|OK\b|ok\b)/gm) ?? []).length;
    const mal = (salida.match(/^\s*(✖|FALLA|not ok)/gm) ?? []).length;
    resumen.push({ bateria: b, salida: r.status, ok, mal, s: Math.round((Date.now() - t0) / 1000) });
    console.log(`bateria ${b}: código ${r.status} · ${ok} ok · ${mal} fallas · ${Math.round((Date.now() - t0) / 1000)} s`);
    fs.writeFileSync(path.join(process.env.REGISTROS ?? ".", `${path.basename(b)}.${CON ? "con" : "sin"}.log`), salida);
  }
  return resumen;
}

async function main() {
  try { supabase("stop", "--no-backup"); } catch { /* no estaba corriendo */ }
  supabase("start", "-x", "studio,imgproxy,realtime,storage-api,logflare,vector,edge-runtime,postgres-meta,supavisor,mailpit");
  const estado = supabase("status", "-o", "env");
  const valor = (k) => new RegExp(`^${k}="?([^"\\r\\n]+)"?`, "m").exec(estado)?.[1] ?? "";
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: valor("API_URL"),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: valor("ANON_KEY"),
    SUPABASE_SERVICE_ROLE_KEY: valor("SERVICE_ROLE_KEY"),
    // Secreto de prueba que las baterías de reseñas exigen con este prefijo. Se
    // genera en cada corrida: no es ni puede ser el de Producción.
    COMUNIDAD_HMAC_DUPLICADOS: `local-prueba-${randomBytes(24).toString("hex")}`,
  };
  const host = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname;
  if (!["127.0.0.1", "localhost"].includes(host)) throw new Error(`API no local: ${env.NEXT_PUBLIC_SUPABASE_URL}`);
  console.log(`Entorno: ${env.NEXT_PUBLIC_SUPABASE_URL}, contenedor ${CONTENEDOR}`);

  for (const f of ORDEN) aplicar(f);
  caso("Reconstrucción completa en el orden de Producción", true);

  if (CON) {
    const antes = volcado();
    aplicar("supabase/migrations/023_musica.sql");
    const despues = volcado();
    const nuevos = menos(despues, antes);
    const perdidos = menos(antes, despues);
    caso("023 no quita ni cambia ningún objeto existente", perdidos.length === 0, perdidos.slice(0, 3).join(" | ").slice(0, 600));
    const ajenos = nuevos.filter((b) => !esDeMusica(b));
    caso(`023 sólo agrega objetos de música (${nuevos.length} bloques nuevos)`, ajenos.length === 0, ajenos.slice(0, 3).join(" | ").slice(0, 600));

    const v = psql(fs.readFileSync("supabase/verificar-023.sql", "utf8"), { uno: false, opciones: "-c yump.prueba_descartable=si" });
    const lineas = v.stdout.split(/\r?\n/).filter((l) => /^\d+\|/.test(l));
    const malas = lineas.filter((l) => l.split("|")[1] !== "OK");
    caso(`verificar-023 sobre el historial completo (${lineas.length} casos)`, v.status === 0 && lineas.length > 0 && malas.length === 0, (malas.join(" ; ") || v.stderr).slice(0, 600));

    aplicar("ELIMINAR (reversión, sólo en esta base)", bloqueReversion("ELIMINAR"), { uno: false });
    const revertido = volcado();
    caso("Tras ELIMINAR el esquema queda idéntico al previo a 023",
      menos(revertido, antes).length === 0 && menos(antes, revertido).length === 0);
    aplicar("supabase/migrations/023_musica.sql");
    caso("023 se vuelve a aplicar sobre el historial completo", true);
  }

  aplicar("scripts/sala/fixtures-local.sql");
  console.log("\n--- Baterías existentes ---");
  const resumen = correrBaterias(env);
  fs.writeFileSync(path.join(process.env.REGISTROS ?? ".", `resumen.${CON ? "con" : "sin"}.json`), JSON.stringify(resumen, null, 2));
}

let codigo = 0;
try { await main(); } catch (e) { console.error(`\nABORTADO: ${e.message}`); codigo = 2; }
finally {
  console.log(`\nRESULTADO: ${total - fallas} de ${total} comprobaciones propias OK`);
  if (!DEJAR) { try { supabase("stop", "--no-backup"); console.log("Base descartable eliminada."); } catch (e) { console.error(e.message); } }
}
process.exit(codigo || (fallas ? 1 : 0));
