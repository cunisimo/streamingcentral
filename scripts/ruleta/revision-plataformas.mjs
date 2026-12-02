#!/usr/bin/env node
// Revisión mensual de plataformas (issue #24) SIN consultar TMDB.
//
// Reutiliza el refresco de disponibilidad de la ruleta (fases disponibilidad,
// reserva y chip de actualizar-ruleta.mjs): el estado ya tiene lo que TMDB
// dice HOY de cada título, con la fecha de la consulta. Antes el cruce pedía
// su propio discover de Disney+ (5 páginas + 100 watch/providers); con el
// refresco hecho, eso son llamadas repetidas.
//
// Sólo genera CANDIDATOS en una planilla para el dueño:
//   1. las supresiones activas, con lo que TMDB dice hoy de cada una;
//   2. discrepancias posibles: títulos que TMDB ubica en la plataforma
//      (los que la sumaron desde la foto anterior, y una muestra fija);
//   3. controles en otras plataformas.
// JustWatch sigue siendo SÓLO medición (el dueño lo cruza desde el navegador,
// como el 2026-09-20), nunca fuente de Producción. 🔴 Nada de esto agrega ni
// quita una supresión: eso exige la verificación manual del dueño DENTRO de la
// plataforma y un cambio a mano en lib/supresiones-disponibilidad.ts (con
// VERSION_DISPONIBILIDAD y VERSION_HOME), que este script no toca.
//
//   node scripts/ruleta/revision-plataformas.mjs --foto data/produccion-foto-AAAA-MM-DD.json --salida data/revision-plataformas-AAAA-MM-DD.md
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dispVencida } from "./nucleo.mjs";
import { hashId, NOMBRES_POR_CODIGO } from "./seleccion.mjs";

const NOMBRE = { d: "Disney+", n: "Netflix", m: "Max", p: "Prime Video" };

export function armarRevision(estado, foto, supresiones, { plataforma = "d", muestra = 100, controles = 30, ahoraMs, ttlDispDias = 30, semilla = "revision" } = {}) {
  const nombres = new Set(NOMBRES_POR_CODIGO[plataforma] ?? []);
  const fotoDe = new Map((foto?.ta ?? []).map((r) => [r.id, r]));
  // Lo que TMDB dice hoy: pool, reserva y filas del chip, con su fecha.
  const hoy = new Map();
  for (const t of Object.values(estado.reserva ?? {})) hoy.set(t.tmdb_id, { t, origen: "reserva", providers: t.providers ?? [], at: t.disp_at });
  for (const [id, r] of Object.entries(estado.chip_disponibilidad ?? {})) hoy.set(Number(id), { t: { tmdb_id: Number(id) }, origen: "chip", providers: r.providers, at: r.at });
  for (const t of Object.values(estado.titulos)) hoy.set(t.tmdb_id, { t, origen: "pool", providers: t.providers ?? [], at: t.disp_at });
  const vigente = (h) => h && !dispVencida({ disp_at: h.at }, ahoraMs, ttlDispDias);
  const en = (providers, codigo) => (providers ?? []).some((p) => (NOMBRES_POR_CODIGO[codigo] ?? []).includes(p));

  const activas = supresiones.filter((s) => s.activa && s.region === "AR" && s.plataforma === plataforma && s.clave.startsWith("movie:"));
  const suprimidos = new Set(activas.map((s) => Number(s.clave.slice(6))));
  const filaSupresion = (s) => {
    const id = Number(s.clave.slice(6));
    const h = hoy.get(id);
    return {
      id, titulo: h?.t.title ?? null, origen: h?.origen ?? "sin dato", verificado: s.verificado, proximaRevision: s.proximaRevision,
      tmdbHoy: vigente(h) ? (en(h.providers, plataforma) ? "sigue afirmándolo" : "ya no lo afirma") : "sin dato fresco",
      tmdbConsultado: h?.at ?? null,
      produccion: fotoDe.has(id) ? (en(fotoDe.get(id).p, plataforma) ? "lo lista" : "no lo lista") : "sin fila",
    };
  };

  // Candidatos: títulos que TMDB ubica HOY en la plataforma (dato fresco).
  const enPlataforma = [...hoy.values()].filter((h) => vigente(h) && en(h.providers, plataforma) && !suprimidos.has(h.t.tmdb_id));
  const sumaron = enPlataforma.filter((h) => fotoDe.has(h.t.tmdb_id) && !en(fotoDe.get(h.t.tmdb_id).p, plataforma));
  const yaEnSumaron = new Set(sumaron.map((h) => h.t.tmdb_id));
  const ordenFijo = (l) => [...l].sort((a, b) => hashId(a.t.tmdb_id, semilla) - hashId(b.t.tmdb_id, semilla) || a.t.tmdb_id - b.t.tmdb_id);
  // Primero los que la tienen como ÚNICA plataforma de Yump: si TMDB se
  // equivoca, son los que quedan servidos sin ninguna plataforma real.
  const yump = new Set(Object.values(NOMBRES_POR_CODIGO).flat());
  const unica = (h) => h.providers.filter((p) => yump.has(p)).every((p) => nombres.has(p));
  const resto = enPlataforma.filter((h) => !yaEnSumaron.has(h.t.tmdb_id));
  const elegidos = [...ordenFijo(resto.filter(unica)), ...ordenFijo(resto.filter((h) => !unica(h)))].slice(0, muestra);
  const fila = (h) => ({ id: h.t.tmdb_id, titulo: h.t.title ?? null, anio: h.t.year ?? null, origen: h.origen, tmdbConsultado: h.at, unica: unica(h), providers: h.providers });

  const ctrl = {};
  for (const c of ["n", "m", "p"].filter((c) => c !== plataforma)) {
    ctrl[c] = ordenFijo([...hoy.values()].filter((h) => h.origen === "pool" && vigente(h) && en(h.providers, c) && !en(h.providers, plataforma))).slice(0, controles).map(fila);
  }
  const sinFresco = [...hoy.values()].filter((h) => h.origen === "pool" && !vigente(h)).length;
  return {
    plataforma, generado_at: new Date(ahoraMs).toISOString(), foto_at: foto?.at ?? null,
    advertencia: sinFresco ? `${sinFresco} títulos del pool tienen disponibilidad vencida: el refresco no está completo y la revisión no los ve.` : null,
    supresiones: activas.map(filaSupresion),
    sumaronDesdeLaFoto: sumaron.map(fila),
    muestra: elegidos.map(fila),
    controles: ctrl,
    totales: { enPlataformaHoy: enPlataforma.length, unica: enPlataforma.filter(unica).length, suprimidas: activas.length },
  };
}

export function planillaMarkdown(r) {
  const p = NOMBRE[r.plataforma] ?? r.plataforma;
  const l = [`# Revisión de plataformas — ${p} AR — ${r.generado_at.slice(0, 10)}`, ""];
  l.push("Generada SIN consultar TMDB, con el refresco de disponibilidad. **Son candidatos.** Ninguna supresión se agrega ni se quita desde acá:",
    `cada cambio exige verificación manual del dueño DENTRO de ${p} y editar \`lib/supresiones-disponibilidad.ts\` (subiendo VERSION_DISPONIBILIDAD y VERSION_HOME). JustWatch: sólo medición.`, "");
  if (r.advertencia) l.push(`> ⚠️ ${r.advertencia}`, "");
  l.push(`Foto de Producción comparada: ${r.foto_at ?? "—"}. En ${p} según TMDB hoy: ${r.totales.enPlataformaHoy} (${r.totales.unica} con ${p} como única plataforma de Yump).`, "");
  const cols = "| id | título | TMDB hoy | consultado | Producción | JustWatch (medición) | Verificación del dueño (fecha) | Decisión |";
  l.push(`## 1. Supresiones activas (${r.supresiones.length})`, "", "Se levanta sólo con una verificación POSITIVA directa (el título está). Que TMDB deje de afirmarlo no la levanta.", "", cols, "|---|---|---|---|---|---|---|---|");
  for (const s of r.supresiones) l.push(`| ${s.id} | ${s.titulo ?? "(fuera del pool)"} | ${s.tmdbHoy} | ${s.tmdbConsultado?.slice(0, 10) ?? "—"} | ${s.produccion} | | | |`);
  const tabla = (titulo, filas, nota) => {
    l.push("", `## ${titulo} (${filas.length})`, "", ...(nota ? [nota, ""] : []), "| id | título | año | origen | única | JustWatch (medición) | Verificación del dueño (fecha) | Decisión |", "|---|---|---|---|---|---|---|---|");
    for (const f of filas) l.push(`| ${f.id} | ${f.titulo ?? "—"} | ${f.anio ?? "—"} | ${f.origen} | ${f.unica ? "sí" : "no"} | | | |`);
  };
  tabla(`2. Sumaron ${p} desde la foto`, r.sumaronDesdeLaFoto, "Títulos que Producción no listaba en la plataforma y TMDB sí lista hoy.");
  tabla(`3. Muestra fija en ${p}`, r.muestra, `Primero los que tienen ${p} como única plataforma de Yump; orden por hash del id (reproducible).`);
  for (const [c, filas] of Object.entries(r.controles)) tabla(`Control: ${NOMBRE[c]}`, filas);
  return l.join("\n") + "\n";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const arg = (f, d = null) => { const i = args.indexOf(f); return i !== -1 ? (args[i + 1] ?? d) : d; };
  const datos = resolve(arg("--datos", "data"));
  const salida = arg("--salida");
  if (!arg("--foto") || !salida) throw new Error("uso: revision-plataformas.mjs --foto <foto.json> --salida <planilla.md> [--muestra 100] [--controles 30]");
  if (existsSync(resolve(salida))) throw new Error(`${salida} ya existe: no se sobrescribe`);
  const { SUPRESIONES } = await import("../../lib/supresiones-disponibilidad.ts");
  const estado = JSON.parse(readFileSync(resolve(datos, "ruleta-estado.json"), "utf8"));
  const foto = JSON.parse(readFileSync(resolve(arg("--foto")), "utf8"));
  const r = armarRevision(estado, foto, SUPRESIONES, { muestra: Number(arg("--muestra", 100)), controles: Number(arg("--controles", 30)), ahoraMs: arg("--ahora") ? Date.parse(arg("--ahora")) : Date.now() });
  writeFileSync(resolve(salida), planillaMarkdown(r), "utf8");
  writeFileSync(resolve(salida).replace(/\.md$/, ".json"), JSON.stringify(r, null, 1), "utf8");
  console.log(JSON.stringify({ ...r.totales, sumaron: r.sumaronDesdeLaFoto.length, muestra: r.muestra.length, advertencia: r.advertencia, salida }, null, 1));
  console.log("\nNo se consultó TMDB, JustWatch ni Supabase. No se tocó ninguna supresión.");
}
