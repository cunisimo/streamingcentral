#!/usr/bin/env node
// SÓLO LOCAL. Corre los jobs `syncProviders` y `syncUpcoming` de la Edge Function
// `tmdb-sync` contra la base de `supabase start`, con Node en vez de Deno.
//
//   node --env-file=<env local con TMDB_READ_TOKEN> scripts/sala/sync-catalogo-local.mjs
//
// Por qué existe: en Producción esas tablas las llena el cron diario de la Edge
// Function. El stack local se levanta sin Edge Runtime, así que `providers` y
// `upcoming_content` quedaban vacías y el onboarding y «Próximamente» no tenían qué
// mostrar. Ejecuta el MISMO código de los jobs (supabase/functions/tmdb-sync), sin
// copiarlo: el compilador de TypeScript del proyecto los transpila al cargarlos y
// `Deno.env` se reemplaza por process.env.
//
// Escribe SÓLO las tablas del catálogo (providers, upcoming_content y su tabla de
// unión); no toca cuentas, juegos ni nada del recorrido manual. Gasta llamadas a
// TMDB con el token del entorno local (una por serie descubierta, más discover).
//
// Base: la de `supabase/config.toml`, o `YUMP_PROYECTO_LOCAL` (instancia aislada).
// La URL de la API tiene que ser local y del puerto de esa instancia.
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { createClient } from "@supabase/supabase-js";
import { proyectoLocal, sqlOk, urlLocal } from "../comunidad/local.mjs";

const url = urlLocal(process.env.API_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL);
const clave = process.env.SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!clave) throw new Error("Falta la service role LOCAL (SERVICE_ROLE_KEY o SUPABASE_SERVICE_ROLE_KEY)");
if (!process.env.TMDB_READ_TOKEN) throw new Error("Falta TMDB_READ_TOKEN en el entorno");
const puerto = proyectoLocal() === "yump-pruebas" ? "55421" : "54321";
if (new URL(url).port !== puerto) throw new Error(`La API (${url}) no es la de la base elegida (${proyectoLocal()}, puerto ${puerto})`);

// Los jobs leen la configuración con Deno.env.get, y sus imports de sólo tipos
// necesitan transpilarse (ver cargador-ts.mjs).
globalThis.Deno = { env: { get: (k) => process.env[k] } };
register("./cargador-ts.mjs", import.meta.url);
const { syncProviders } = await import("../../supabase/functions/tmdb-sync/jobs/sync-providers.ts");
const { syncUpcoming } = await import("../../supabase/functions/tmdb-sync/jobs/sync-upcoming.ts");

const sb = createClient(url, clave, { auth: { persistSession: false } });
console.log(`base: ${proyectoLocal()} · API ${url}`);
console.log("syncProviders:", JSON.stringify(await syncProviders(sb)));
// Habilita y ordena las soportadas: el mismo UPDATE de supabase/schema.sql (sólo
// corre al aplicar el esquema, cuando la tabla todavía estaba vacía).
const habilitar = readFileSync("supabase/schema.sql", "utf8").match(/update providers set enabled = true[\s\S]*?where providers\.id = v\.pid;/);
if (!habilitar) throw new Error("No encontré en schema.sql el UPDATE que habilita las plataformas");
sqlOk(habilitar[0]);
console.log("habilitadas:", sqlOk("select count(*) from providers where enabled"));
console.log("syncUpcoming:", JSON.stringify(await syncUpcoming(sb)));
console.log("upcoming_content:", sqlOk("select count(*) from upcoming_content"));
