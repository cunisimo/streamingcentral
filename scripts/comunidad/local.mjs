// Ayudas compartidas por las baterías de reseñas de la comunidad. SÓLO LOCAL.
//
// Antes de mandar una sola sentencia SQL se comprueba que la base sea la de
// `supabase start` de ESTE proyecto:
//   - Docker habla con un motor de ESTA computadora: contexto efectivo y su
//     endpoint, con la precedencia del CLI (docker-local.mjs, auditoría A2);
//     cada `docker` recibe ese endpoint fijo;
//   - el contenedor es exactamente `supabase_db_<project_id>` (mismo selector
//     que scripts/sala/db-local.mjs);
//   - adentro del contenedor, la base escucha en el socket local y se llama
//     `postgres`.
// Para REST, la URL tiene que ser 127.0.0.1 o localhost.
//
// No lee `.env.local` (el de Producción). Las claves locales salen de
// `.env.comunidad-local`, generado con `supabase status -o env` e ignorado por
// Git.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { elegirContenedor, projectIdDe } from "../sala/db-local.mjs";
import { dockerVerificado } from "./docker-local.mjs";

/**
 * El `project_id` de la base local a usar. Por defecto, el de supabase/config.toml.
 * `YUMP_PROYECTO_LOCAL` elige OTRA instancia local de este repo (p. ej. `yump-pruebas`,
 * la que levanta scripts/trivia/instancia-pruebas.mjs) para que las baterías corran con
 * datos aislados, sin tocar la base del recorrido manual. Sólo nombres simples.
 */
export function proyectoLocal(env = process.env) {
  const elegido = env.YUMP_PROYECTO_LOCAL;
  if (elegido) {
    if (!/^[a-z0-9][a-z0-9_-]{0,40}$/.test(elegido)) throw new Error(`YUMP_PROYECTO_LOCAL inválido: ${elegido}`);
    return elegido;
  }
  return projectIdDe(readFileSync("supabase/config.toml", "utf8"));
}

/**
 * Freno de las baterías que reescriben la trivia (relojes de prueba, tandas de hoy,
 * bajar y subir migraciones): NO corren sobre una base que tiene un recorrido manual
 * preparado (cuentas `@recorrido.test`). Así no lo borran ni lo alteran mientras el dueño
 * lo usa. La salida es correrlas en la instancia de pruebas (`YUMP_PROYECTO_LOCAL`).
 */
export function exigirBaseSinRecorrido(nombreBateria, sql = sqlOk) {
  const n = Number(sql("select count(*) from auth.users where email like '%@recorrido.test'"));
  if (n > 0) {
    throw new Error(`${nombreBateria}: esta base local tiene un recorrido manual preparado (${n} cuentas @recorrido.test). ` +
      "No se toca. Corré la batería en la instancia aislada: node scripts/trivia/instancia-pruebas.mjs (ver docs/YUMP-PLAY-ETAPA3.md §10.8).");
  }
}

/** `docker` contra el motor local verificado. Mismas opciones que spawnSync. */
export function docker(args, opciones = {}) {
  return spawnSync("docker", args, { ...opciones, env: dockerVerificado().env });
}

/** Lanza si la URL de la API no es local. */
export function urlLocal(url) {
  if (!url) throw new Error("Falta NEXT_PUBLIC_SUPABASE_URL (¿--env-file=.env.comunidad-local?)");
  const u = new URL(url);
  if (!["127.0.0.1", "localhost"].includes(u.hostname)) throw new Error(`La URL no es local: ${url}`);
  return url;
}

let contenedorElegido = null;

/** El contenedor de la base local del proyecto, verificado una vez. */
export function contenedor() {
  if (contenedorElegido) return contenedorElegido;
  const projectId = proyectoLocal();
  const nombres = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8", env: dockerVerificado().env })
    .trim().split("\n").filter(Boolean);
  const nombre = elegirContenedor(nombres, projectId);
  const r = psqlCrudo(nombre, "select current_database() || '|' || coalesce(inet_server_addr()::text, 'socket')");
  if (r.status !== 0 || r.stdout.trim() !== "postgres|socket") {
    throw new Error(`La base del contenedor ${nombre} no es la esperada: ${r.stdout || r.stderr}`);
  }
  contenedorElegido = nombre;
  return nombre;
}

function psqlCrudo(nombre, sql, { usuario = "postgres", detenerEnError = true } = {}) {
  return docker([
    "exec", "-i", nombre, "psql", "-X", "-q", "-t", "-A",
    "-v", `ON_ERROR_STOP=${detenerEnError ? 1 : 0}`, "-U", usuario, "-d", "postgres",
  ], { input: sql, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/** Corre SQL en la base local verificada. Devuelve { status, stdout, stderr }. */
export function psql(sql, opciones) {
  return psqlCrudo(contenedor(), sql, opciones);
}

/** Corre SQL y lanza si falla; devuelve stdout recortado. */
export function sqlOk(sql, opciones) {
  const r = psql(sql, opciones);
  if (r.status !== 0) throw new Error(r.stderr.trim() || `psql salió con ${r.status}`);
  return r.stdout.trim();
}

/** Corre un archivo .sql del repo, con ON_ERROR_STOP. */
export function aplicarArchivo(ruta) {
  const r = psql(readFileSync(ruta, "utf8"));
  if (r.status !== 0) throw new Error(`${ruta}: ${r.stderr.trim()}`);
  return r;
}

/** Las líneas `RES|…` que emiten los bloques DO con `raise notice`. */
export function resultados(stderr) {
  return stderr.split("\n")
    .map((l) => l.match(/RES\|(.*)$/))
    .filter(Boolean)
    .map((m) => m[1].trim().split("|"));
}

/** Arnés mínimo, mismo estilo que scripts/sala/pruebas-rls.mjs. */
export function arnes() {
  const fallos = [];
  let total = 0;
  return {
    prueba: async (nombre, fn) => {
      total++;
      try { await fn(); console.log("✔", nombre); }
      // DETALLE=1: el mensaje entero (el diff de assert), para diagnosticar.
      catch (e) { fallos.push(nombre); console.log("✖", nombre, "\n   ", process.env.DETALLE ? String(e.message ?? e) : String(e.message ?? e).split("\n")[0]); }
    },
    cerrar: () => {
      console.log(`\n${total - fallos.length} de ${total} pasaron.`);
      if (fallos.length) { console.log("Fallaron:\n - " + fallos.join("\n - ")); process.exit(1); }
    },
  };
}

/**
 * E5a: la lectura REAL (`public.comunidad_resenas`) como la cuenta `uid`, por
 * psql con `role authenticated` y los claims de su JWT (sub), igual que las
 * sesiones del admin de E4. Reemplaza en las baterías a la lectura provisional
 * de service_role (`comunidad_leer_titulo`, borrada en 017). Devuelve la
 * respuesta de la función (JSON) o lanza con el error de la base.
 */
export function leerComo(uid, tipo, tmdbId, { cursor = null, limite = 20 } = {}) {
  if (!/^[0-9a-f-]{36}$/.test(uid) || !["movie", "tv"].includes(tipo) || !Number.isSafeInteger(tmdbId)) throw new Error("leerComo: argumentos inválidos");
  const c = cursor === null ? "null" : `'${JSON.stringify(cursor).replace(/'/g, "''")}'::jsonb`;
  const out = sqlOk(`begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', true);
select 'LECTURA|' || public.comunidad_resenas('${tipo}', ${tmdbId}, 'recientes', ${c}, ${Number(limite)})::text;
commit;`);
  const l = out.split("\n").find((x) => x.startsWith("LECTURA|"));
  if (!l) throw new Error(`leerComo: sin respuesta (${out.slice(0, 200)})`);
  return JSON.parse(l.slice("LECTURA|".length));
}
