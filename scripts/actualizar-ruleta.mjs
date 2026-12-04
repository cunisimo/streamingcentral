#!/usr/bin/env node
/**
 * Mantenimiento INCREMENTAL del catálogo de la ruleta ("no sé qué ver").
 * Reemplaza la secuencia build-roulette-pool → build-shorts-pool →
 * enrich-roulette-collections para todo lo que consulta TMDB. Los pasos con
 * LLM (generate-copy, classify-context) no cambian y siguen después.
 *
 * Por defecto PLANIFICA: no consulta TMDB, no escribe nada, ni siquiera el
 * estado inicial. Para ejecutar hay que pedirlo y fijar un presupuesto.
 *
 *   node scripts/actualizar-ruleta.mjs                       # plan
 *   node scripts/actualizar-ruleta.mjs --fases descubrir     # plan de una fase
 *   node --env-file=.env.local scripts/actualizar-ruleta.mjs --ejecutar --presupuesto 300 --fases descubrir
 *
 * Opciones:
 *   --datos <dir>               carpeta de datos (default: data)
 *   --fases a,b,c               descubrir,enriquecer,disponibilidad (default: las tres);
 *                               además, a pedido: reserva, chip (ver abajo)
 *   --ttl-disponibilidad <días> antigüedad a partir de la cual se reconsulta (default 30)
 *   --ttl-descartes <días>      cuánto vale un descarte antes de reintentarlo (default 90)
 *   --max-disponibilidad <n>    tope de títulos a reconsultar en esta corrida
 *   --max-reserva <n>           ídem para la fase reserva
 *   --chip-foto <foto.json>     fase chip: las filas AR de title_availability que no
 *                               están en roulette_titles (foto de snapshot-produccion)
 *   --max-chip <n>              ídem para la fase chip
 *   --presupuesto <n>           máximo de intentos HTTP (obligatorio con --ejecutar)
 *   --ritmo-ms <ms>             separación mínima entre pedidos (default 250 = 4/s)
 *   --ahora <ISO>               fija "hoy" (para medir o reproducir un plan)
 *   --informe <archivo.json>    en modo plan, guarda el plan además de mostrarlo
 *   --reconciliar <foto.json>   deja el estado igual a Producción después de una
 *                               carga manual (foto de snapshot-produccion.mjs).
 *                               Sin TMDB y sin SQL; sólo escribe el estado y el pool.
 *   --generar-sql               UN SQL consolidado con todo lo pendiente (tandas
 *                               --sin-sql, votos, chip). Sin TMDB; no cambia el estado.
 *   --reserva-para-textos <f>   ids + datos de la reserva servible HOY (vigente, con
 *                               flatrate de Yump tras supresiones, sin texto), para
 *                               generate-copy --ids <f>. Sin TMDB.
 *
 *   --proponer-ampliacion <N>   propuesta determinística de N títulos de la RESERVA
 *                               (no en Producción, vigentes, servibles, sin contexto
 *                               requerido), con --tope-2020 <fracción> (default 0.4).
 *                               --solo-listos: sólo texto completo y contexto resuelto.
 *                               Exige --foto <snapshot-produccion>. Sin TMDB ni Claude;
 *                               escribe SÓLO <datos>/ruleta-propuesta-ampliacion-<sello>.json.
 *   --cola-textos <N> --foto <f>  cola determinista de hasta N títulos de la reserva que
 *                               todavía necesitan texto (nuevos, después sin "pero"; nunca
 *                               "no conoce"), lista para generate-copy --ids. Sin TMDB ni
 *                               Claude; escribe SÓLO <datos>/ruleta-cola-textos-<sello>.json.
 *
 *   --plan-ampliacion           plan de enriquecimiento DIRIGIDO desde la cola ya
 *                               descubierta (sin rediscover): cola sólo anterior a 2020,
 *                               simulación con las tasas reales de octubre para
 *                               --tamanos a,b,c (default 100,150,200,250,300) y la
 *                               cola del menor tamaño con P ≥ --prob-minima (0.9) con
 *                               las tasas de octubre Y con --pesimismo (0.05) peores, en
 *                               <datos>/ruleta-cola-dirigida-<sello>.json (se ejecuta
 *                               con --cola <ese archivo> --fases enriquecer). Exige
 *                               --foto. Sin TMDB ni Claude; no modifica el estado.
 *
 *   --informe-pool [tanda]      reconstruye desde el estado el desglose de una tanda
 *                               de disponibilidad del pool (sin tanda: la lista de
 *                               tandas). Sin TMDB y sin escribir nada.
 *
 * Reanudable: lo terminado queda en <datos>/ruleta-progreso.jsonl. Correr el
 * MISMO comando retoma sin repetir. Ctrl+C corta limpio.
 */

import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { OBJETIVO_500, construirCola, cuotasConReserva, estimarConsultas, estimarPendientes } from "./ruleta/seleccion.mjs";

// Tasas SUPUESTAS para estimar el presupuesto (no son medición): proporción de
// candidatos de discover que resultan servibles (flatrate Yump + datos), por
// década prevista, y proporción de "probables cortas" (60–100 min) que duran
// ≤ 90 min de verdad. Salen del pool actual (2026-10-07): plataforma Yump 63%
// antes de 1980, 81% en los 80, 97-100% después; 44% de las de 60–100 min
// duran ≤ 90. Se descuenta un 10% más por discover que no coincide con
// watch/providers y por sinopsis faltantes.
const TASAS_SUPUESTAS = {
  servible: { "<1980": 0.55, "1980s": 0.72, "1990s": 0.85, "2000s": 0.87, "2010s": 0.87, "2020s": 0.88 },
  cortaReal: 0.44,
  cortaRealResto: 0.03,
};
import { cargarEstado, leerDiario, crearDiario } from "./ruleta/estado.mjs";
import { planificar, fechaAR, selloAR } from "./ruleta/nucleo.mjs";
import { crearClienteTmdb } from "./ruleta/cliente-tmdb.mjs";
import { ejecutar } from "./ruleta/pipeline.mjs";
import { escribirSalidas, informeMarkdown, archivosDeSalida, poolLegado, tandasPool, informeTandaPool } from "./ruleta/salidas.mjs";
import { cargarExclusiones, aplicarExclusiones } from "./ruleta/exclusiones.mjs";
import { sincronizarTextos } from "./ruleta/textos.mjs";
import { escribirAtomico } from "./ruleta/estado.mjs";
import { reconciliarConProduccion, colaVigente, resumenEstado } from "./ruleta/reconciliar.mjs";
import { escribirCargaConsolidada } from "./ruleta/salidas.mjs";
import { reservaParaTextos } from "./ruleta/reserva.mjs";
import { elegiblesAmpliacion, proponerAmpliacion, resumenPropuesta, colaDirigida, colaTextos, estratoVotos, tasasObservadas, probDesdeTasas, probPesimista, simularAmpliacion } from "./ruleta/ampliacion.mjs";
import { flatrateYumpEfectivo, NOMBRES_POR_CODIGO, decadaDe } from "./ruleta/seleccion.mjs";
import { createHash } from "node:crypto";
const codigosYump = (t) => { const p = flatrateYumpEfectivo(t); return Object.entries(NOMBRES_POR_CODIGO).filter(([, l]) => l.some((n) => p.includes(n))).map(([c]) => c); };
import { idsExclusivosDeFoto } from "./ruleta/chip.mjs";

const args = process.argv.slice(2);
const arg = (f, d = null) => { const i = args.indexOf(f); return i !== -1 ? (args[i + 1] ?? d) : d; };
const numero = (f, d) => { const v = arg(f); if (v == null) return d; const n = Number(v); if (!Number.isFinite(n) || n < 0) throw new Error(`${f} inválido: ${v}`); return n; };

const DATOS = resolve(arg("--datos", "data"));
const EJECUTAR = args.includes("--ejecutar");
const fasesLista = (arg("--fases") ?? "descubrir,enriquecer,disponibilidad").split(",").map((s) => s.trim());
for (const f of fasesLista) if (!["descubrir", "enriquecer", "disponibilidad", "reserva", "chip"].includes(f)) throw new Error(`fase desconocida: ${f}`);
const fases = Object.fromEntries(["descubrir", "enriquecer", "disponibilidad", "reserva", "chip"].map((f) => [f, fasesLista.includes(f)]));
const ahoraMs = arg("--ahora") ? Date.parse(arg("--ahora")) : Date.now();
if (!Number.isFinite(ahoraMs)) throw new Error("--ahora inválido");
const SIN_NUEVOS_DETALLES = args.includes("--sin-nuevos-detalles");
const cfg = {
  fases, ahoraMs, sinNuevosDetalles: SIN_NUEVOS_DETALLES,
  ttlDispDias: numero("--ttl-disponibilidad", 30),
  ttlDescartesDias: numero("--ttl-descartes", 90),
  maxDisponibilidad: numero("--max-disponibilidad", Infinity),
  maxReserva: numero("--max-reserva", Infinity),
  maxChip: numero("--max-chip", Infinity),
};
if (fases.chip) {
  if (!arg("--chip-foto")) throw new Error("la fase chip exige --chip-foto <foto de snapshot-produccion.mjs>");
  cfg.chipIds = idsExclusivosDeFoto(JSON.parse(readFileSync(resolve(arg("--chip-foto")), "utf8")));
}

const { estado, origen } = cargarEstado(DATOS);
const diarioPrevio = leerDiario(DATOS);
// Día argentino, no UTC: a partir de las 21 h la fecha UTC ya es mañana.
const fecha = fechaAR(ahoraMs);
const sello = selloAR(ahoraMs);

// ── Cola de selección (sin TMDB) ─────────────────────────────────────────────
// `--armar-cola` ordena TODOS los candidatos nuevos del inventario según la
// distribución acordada y la guarda en <datos>/ruleta-cola.json. Los primeros
// son los elegidos; los siguientes, los suplentes. No consulta TMDB.
const RUTA_COLA = resolve(arg("--cola") ?? `${DATOS}/ruleta-cola.json`);

// ── Exclusiones editoriales (sin TMDB) ───────────────────────────────────────
// Anime, stand-up y especiales no narrativos salen de los NUEVOS y de la
// reserva (los ya cargados sólo se informan). La lista versionada es
// <datos>/ruleta-exclusiones.json; lo excluido queda en excluidos_editoriales.
const EXCLUIDOS = cargarExclusiones(resolve(DATOS, "ruleta-exclusiones.json"));
// ── con_texto (sin TMDB) ─────────────────────────────────────────────────────
// generate-copy escribe los textos pero no el estado: esto lo refleja.
if (args.includes("--sincronizar-textos")) {
  if (origen !== "estado") throw new Error("--sincronizar-textos necesita un ruleta-estado.json existente");
  const filas = JSON.parse(readFileSync(resolve(DATOS, "copy-ruleta.json"), "utf8")).rows ?? [];
  const { estado: sig, cambios } = sincronizarTextos(estado, filas);
  escribirAtomico(resolve(DATOS, "ruleta-estado.json"), JSON.stringify(sig));
  const conTexto = (g) => Object.values(g ?? {}).filter((t) => t.con_texto).length;
  console.log(JSON.stringify({ cambios, poolConTexto: conTexto(sig.titulos), pool: Object.keys(sig.titulos).length, reservaConTexto: conTexto(sig.reserva), reserva: Object.keys(sig.reserva ?? {}).length }, null, 1));
  console.log("\nNo se consultó TMDB. Escrito: ruleta-estado.json.");
  process.exit(0);
}

// ── Informe de una tanda del pool, desde el estado (sin TMDB, sin escribir) ──
if (args.includes("--informe-pool")) {
  if (origen !== "estado") throw new Error("--informe-pool necesita un ruleta-estado.json existente");
  const tandas = tandasPool(estado);
  const pedida = arg("--informe-pool");
  if (!pedida || pedida.startsWith("--")) {
    console.log(JSON.stringify(tandas, null, 1));
    process.exit(0);
  }
  if (!tandas.some((t) => t.tanda === pedida)) throw new Error(`no hay ninguna tanda ${pedida} en el estado`);
  const p = informeTandaPool(estado, pedida);
  const md = informeMarkdown({ modo: "reconstruido", fecha: pedida, completo: true, metricas: { porOperacion: {} }, archivos: [], diferencias: { incorporados: [], datosCompletados: [], disponibilidad: { cambiadas: [], sinPlataforma: [], sinCambios: 0 }, plataformasPool: p } });
  console.log(md.slice(md.indexOf("## Disponibilidad del pool")).split("\n## ")[0]);
  console.log(JSON.stringify({ tanda: pedida, consultadas: p.consultadas, iguales: p.iguales, ganaron: p.ganaron.length, perdieron: p.perdieron.length, cambiaron: p.cambiaron.length, sinNingunaPlataforma: p.sinNingunaPlataforma.length, inexistentes: p.inexistentes.length, sinDatoPrevio: p.sinDatoPrevio }, null, 1));
  console.log("\nNo se consultó TMDB y no se escribió nada.");
  process.exit(0);
}

// ── Reconciliación con Producción (sin TMDB, sin SQL) ───────────────────────
// La carga la aplica el dueño a mano y puede diferir de carga_pendiente (se
// cargó una selección). La foto de sólo lectura manda: ver ruleta/reconciliar.mjs.
if (arg("--reconciliar")) {
  if (origen !== "estado") throw new Error("--reconciliar necesita un ruleta-estado.json existente");
  const foto = JSON.parse(readFileSync(resolve(arg("--reconciliar")), "utf8"));
  const ahoraIso = new Date(ahoraMs).toISOString();
  // Motivo de lo que vuelve a reserva: por qué no entró a la carga.
  const filas = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")).rows ?? [] : []);
  const copy = new Map(filas(resolve(DATOS, "copy-ruleta.json")).map((r) => [r.tmdb_id, r]));
  const ctx = new Map(filas(resolve(DATOS, "contexto-ruleta.json")).map((r) => [r.tmdb_id, r]));
  const motivoDe = (id) => {
    const c = copy.get(id);
    if (!c?.razon) return "no-cargado-sin-texto";
    if (!c.advertencia) return "no-cargado-sin-pero";
    if (ctx.get(id)?.requiere_contexto) return "no-cargado-requiere-contexto";
    return "no-cargado";
  };
  const { estado: sig, resumen } = reconciliarConProduccion(estado, foto, { ahoraIso, motivoDe });
  const rutaPool = resolve(DATOS, "pool-ruleta.json");
  const poolAnterior = existsSync(rutaPool) ? JSON.parse(readFileSync(rutaPool, "utf8")) : null;
  escribirAtomico(rutaPool, JSON.stringify(poolLegado(sig, poolAnterior, ahoraIso), null, 2));
  escribirAtomico(resolve(DATOS, "ruleta-estado.json"), JSON.stringify(sig));
  console.log(JSON.stringify(resumen, null, 1));
  console.log("\nNo se consultó TMDB ni Supabase. Escritos: ruleta-estado.json y pool-ruleta.json.");
  process.exit(0);
}

// ── SQL consolidado (sin TMDB) ──────────────────────────────────────────────
// Junta lo que dejaron pendiente las tandas --sin-sql. No cambia el estado:
// lo pendiente se limpia con --reconciliar sobre una foto POSTERIOR a la carga.
if (args.includes("--generar-sql")) {
  if (origen !== "estado") throw new Error("--generar-sql necesita un ruleta-estado.json existente");
  const out = escribirCargaConsolidada(DATOS, estado, new Date(ahoraMs).toISOString());
  console.log(JSON.stringify({ filas: out.filas, archivos: out.escritos, manifiesto: out.manifiesto }, null, 1));
  console.log("\nNo se consultó TMDB ni Supabase. El estado no cambió.");
  process.exit(0);
}

// ── Reserva para generate-copy (sin TMDB) ────────────────────────────────────
if (args.includes("--plan-ampliacion")) {
  if (origen !== "estado") throw new Error("--plan-ampliacion necesita un ruleta-estado.json existente");
  if (!arg("--foto")) throw new Error("--plan-ampliacion exige --foto <foto de snapshot-produccion.mjs>");
  const leerJson = (f) => JSON.parse(readFileSync(resolve(DATOS, f), "utf8"));
  const foto = JSON.parse(readFileSync(resolve(arg("--foto")), "utf8"));
  const produccion = new Set(foto.rt.map((r) => r.id));
  if (produccion.size !== Object.keys(estado.titulos).length || Object.keys(estado.titulos).some((id) => !produccion.has(Number(id)))) throw new Error("el estado no está reconciliado con la foto: reconciliá primero");
  const filas = (f) => new Map((leerJson(f).rows ?? []).map((r) => [r.tmdb_id, r]));
  const copy = filas("copy-ruleta.json"), contexto = filas("contexto-ruleta.json");
  const inventario = leerJson("ruleta-inventario.json");
  const colaOctubre = leerJson("ruleta-cola.json").cola;
  const tasas = tasasObservadas({ colaOctubre, inventario, estado, copy, contexto });
  const deriva = numero("--deriva", 0.035);
  const escenarios = {
    "sin-reintentos": probDesdeTasas(tasas, inventario, { deriva }),
    "con-reintentos": probDesdeTasas(tasas, inventario, { deriva, reintento: { "reintento-incompleto": 0.3, "reintento-no-conoce": 0.1 } }),
  };
  // Robustez: las tasas de octubre son una muestra; el recomendado tiene que
  // aguantar que salgan un `--pesimismo` peores (default 5%).
  const pesimismo = numero("--pesimismo", 0.05);
  escenarios.pesimista = probPesimista(escenarios["sin-reintentos"], pesimismo);
  const { candidatos: reserva } = elegiblesAmpliacion(estado, { produccion, copy, contexto, ahoraMs, ttlDispDias: cfg.ttlDispDias, excluidos: EXCLUIDOS });
  const { cola, omitidos } = colaDirigida(inventario, estado, { ahoraMs, ttlDescartesDias: cfg.ttlDescartesDias, cadaMenosConocidas: numero("--cada-menos-conocidas", 5) });
  const tamanos = (arg("--tamanos") ?? "100,150,200,250,300").split(",").map(Number).filter((n) => n > 0 && n <= cola.length);
  const umbral = numero("--prob-minima", 0.9);
  const p = escenarios["sin-reintentos"];
  const esperado = (lista) => {
    const dec = {}; let serv = 0, cortas = 0, sagas = 0;
    for (const c of lista) { const ps = p.servible(c); serv += ps; cortas += ps * p.cortaReal(c); sagas += ps * p.saga(c); for (const [d, q] of p.decadaReal(c)) dec[d] = (dec[d] ?? 0) + ps * q; }
    const r1 = (x) => Math.round(x * 10) / 10;
    const contar = (f) => lista.reduce((m, c) => { const k = f(c); m[k] = (m[k] ?? 0) + 1; return m; }, {});
    return { candidatos: lista.length, porGrupo: contar((c) => c.grupo), porDecadaPrevista: contar((c) => c.prevista), porVotos: contar((c) => (c.votos < 300 ? "<300" : c.votos < 1000 ? "300-999" : "1000+")),
      servibles: r1(serv), cortasReales: r1(cortas), sagas: r1(sagas), decadasReales: Object.fromEntries(Object.entries(dec).map(([d, x]) => [d, r1(x)])) };
  };
  const comparacion = tamanos.map((n) => ({
    tamano: n, esperado: esperado(cola.slice(0, n)),
    ...Object.fromEntries(Object.entries(escenarios).map(([k, pr]) => [k, simularAmpliacion(cola.slice(0, n), reserva, pr, { corridas: numero("--corridas", 2000) })])),
  }));
  const sinNada = Object.fromEntries(Object.entries(escenarios).map(([k, pr]) => [k, simularAmpliacion([], reserva, pr, { corridas: numero("--corridas", 2000) })]));
  const recomendado = comparacion.find((x) => x["sin-reintentos"].probCompleta >= umbral && x.pesimista.probCompleta >= umbral) ?? null;
  const plan = {
    generado_at: new Date(ahoraMs).toISOString(), umbral, deriva, pesimismo, colaDisponible: cola.length, omitidos, reservaElegible: reserva.length,
    tasas, sinEnriquecer: sinNada, comparacion, recomendado: recomendado?.tamano ?? null,
  };
  const rutaPlan = resolve(DATOS, `ruleta-plan-ampliacion-${sello}.json`);
  if (existsSync(rutaPlan)) throw new Error(`${rutaPlan} ya existe: no se sobrescribe`);
  writeFileSync(rutaPlan, JSON.stringify(plan, null, 1));
  let rutaCola = null;
  if (recomendado) {
    rutaCola = resolve(DATOS, `ruleta-cola-dirigida-${sello}.json`);
    if (existsSync(rutaCola)) throw new Error(`${rutaCola} ya existe: no se sobrescribe`);
    writeFileSync(rutaCola, JSON.stringify({ generada_at: plan.generado_at, fecha, soloReserva: true, motivo: `ampliacion-dirigida-${fecha}`, tamano: recomendado.tamano, candidatosDisponibles: cola.length, inventario_descubierto_at: inventario.descubierto_at, cola: cola.slice(0, recomendado.tamano) }, null, 1));
  }
  const corto = (sim) => ({ probCompleta: sim.probCompleta, finales: sim.finales, margen: sim.margen, previos: sim.previos, de2020: sim.de2020, cortas: sim.cortas, colecciones: sim.colecciones, textos: sim.textos });
  console.log(JSON.stringify({ colaDisponible: cola.length, omitidos, reservaElegible: reserva.length, sinEnriquecer: Object.fromEntries(Object.entries(sinNada).map(([k, v]) => [k, corto(v)])),
    comparacion: comparacion.map((x) => ({ tamano: x.tamano, esperado: x.esperado, ...Object.fromEntries(Object.keys(escenarios).map((k) => [k, corto(x[k])])) })), recomendado: plan.recomendado, rutaPlan, rutaCola }, null, 1));
  console.log("\nNo se consultó TMDB, JustWatch ni Claude, y no se modificó el estado.");
  process.exit(0);
}

if (arg("--proponer-ampliacion")) {
  if (origen !== "estado") throw new Error("--proponer-ampliacion necesita un ruleta-estado.json existente");
  const total = numero("--proponer-ampliacion", 0);
  if (!Number.isInteger(total) || total < 1) throw new Error("--proponer-ampliacion espera un entero positivo");
  const tope = numero("--tope-2020", 0.4);
  if (!arg("--foto")) throw new Error("--proponer-ampliacion exige --foto <foto de snapshot-produccion.mjs>");
  const rutaFoto = resolve(arg("--foto"));
  const foto = JSON.parse(readFileSync(rutaFoto, "utf8"));
  const produccion = new Set(foto.rt.map((r) => r.id));
  const fueraDeFoto = Object.keys(estado.titulos).map(Number).filter((id) => !produccion.has(id));
  if (fueraDeFoto.length || produccion.size !== Object.keys(estado.titulos).length) {
    throw new Error(`el estado no está reconciliado con la foto (${Object.keys(estado.titulos).length} en el estado, ${produccion.size} en la foto): reconciliá primero`);
  }
  const filas = (f) => new Map((JSON.parse(readFileSync(resolve(DATOS, f), "utf8")).rows ?? []).map((r) => [r.tmdb_id, r]));
  const { candidatos, omitidos } = elegiblesAmpliacion(estado, { produccion, copy: filas("copy-ruleta.json"), contexto: filas("contexto-ruleta.json"), ahoraMs, ttlDispDias: cfg.ttlDispDias, excluidos: EXCLUIDOS });
  // --solo-listos: sólo lo cargable YA (texto completo y contexto resuelto, sin requerirlo).
  const soloListos = args.includes("--solo-listos");
  const base = soloListos ? candidatos.filter((t) => t.texto === "listo" && !t.necesitaContexto) : candidatos;
  const r = proponerAmpliacion(base, { total, topes: { "2020s": tope } });
  const plataformaDe = (t) => codigosYump(t);
  const ficha = (t) => ({ tmdb_id: t.tmdb_id, title: t.title, year: t.year, runtime: t.runtime, vote_count: t.vote_count, texto: t.texto, necesita_contexto: t.necesitaContexto, plataformas: plataformaDe(t) });
  const salida = resolve(DATOS, `ruleta-propuesta-ampliacion-${sello}.json`);
  if (existsSync(salida)) throw new Error(`${salida} ya existe: no se sobrescribe`);
  const huella = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const informe = {
    generado_at: new Date(ahoraMs).toISOString(), objetivo: total, topes: r.topes, completa: r.completa, faltan: r.faltan,
    entradas: { estado: huella(resolve(DATOS, "ruleta-estado.json")), foto: huella(rutaFoto), copy: huella(resolve(DATOS, "copy-ruleta.json")), contexto: huella(resolve(DATOS, "contexto-ruleta.json")) },
    elegibles: candidatos.length, omitidos, solo_listos: soloListos, base: base.length,
    resumen: resumenPropuesta(r.elegidos, { plataformaDe }), resumen_reserva: resumenPropuesta(r.reserva, { plataformaDe }),
    cortas_fuera_por_tope: r.cortasFueraPorTope.map(ficha),
    ids: r.elegidos.map((t) => t.tmdb_id), elegidos: r.elegidos.map(ficha), reserva: r.reserva.map(ficha),
  };
  writeFileSync(salida, JSON.stringify(informe, null, 1));
  console.log(JSON.stringify({ ...informe, ids: undefined, elegidos: undefined, reserva: undefined, cortas_fuera_por_tope: informe.cortas_fuera_por_tope.length, salida }, null, 1));
  console.log("\nNo se consultó TMDB, JustWatch ni Claude, y no se modificó el estado.");
  process.exit(0);
}

if (arg("--cola-textos")) {
  if (origen !== "estado") throw new Error("--cola-textos necesita un ruleta-estado.json existente");
  const max = numero("--cola-textos", 0);
  if (!Number.isInteger(max) || max < 1) throw new Error("--cola-textos espera un entero positivo");
  if (!arg("--foto")) throw new Error("--cola-textos exige --foto <foto de snapshot-produccion.mjs>");
  const rutaFoto = resolve(arg("--foto"));
  const produccion = new Set(JSON.parse(readFileSync(rutaFoto, "utf8")).rt.map((r) => r.id));
  if (produccion.size !== Object.keys(estado.titulos).length || Object.keys(estado.titulos).some((id) => !produccion.has(Number(id)))) {
    throw new Error("el estado no está reconciliado con la foto: reconciliá primero");
  }
  const filas = (f) => new Map((JSON.parse(readFileSync(resolve(DATOS, f), "utf8")).rows ?? []).map((r) => [r.tmdb_id, r]));
  const { candidatos, omitidos } = elegiblesAmpliacion(estado, { produccion, copy: filas("copy-ruleta.json"), contexto: filas("contexto-ruleta.json"), ahoraMs, ttlDispDias: cfg.ttlDispDias, excluidos: EXCLUIDOS });
  const { cola, fuera } = colaTextos(candidatos, { max });
  const salida = resolve(DATOS, `ruleta-cola-textos-${sello}.json`);
  if (existsSync(salida)) throw new Error(`${salida} ya existe: no se sobrescribe`);
  const huella = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const cuenta = (f) => cola.reduce((m, t) => ((m[f(t)] = (m[f(t)] ?? 0) + 1), m), {});
  const doc = {
    generado_at: new Date(ahoraMs).toISOString(), max,
    entradas: { estado: huella(resolve(DATOS, "ruleta-estado.json")), foto: huella(rutaFoto), copy: huella(resolve(DATOS, "copy-ruleta.json")), contexto: huella(resolve(DATOS, "contexto-ruleta.json")) },
    elegibles: candidatos.length, omitidos, fuera,
    resumen: { texto: cuenta((t) => t.texto), decada: cuenta((t) => decadaDe(t.year)), duracion: cuenta((t) => (t.runtime <= 90 ? "corta" : "larga")), votos: cuenta((t) => estratoVotos(t.vote_count)), necesita_contexto: cola.filter((t) => t.necesitaContexto).length },
    ids: cola.map((t) => t.tmdb_id),
    cola: cola.map((t) => ({ pos: t.pos, tmdb_id: t.tmdb_id, title: t.title, year: t.year, runtime: t.runtime, vote_count: t.vote_count, texto: t.texto, necesita_contexto: t.necesitaContexto })),
    titulos: cola.map(({ pos, texto, necesitaContexto, ...t }) => t),
  };
  writeFileSync(salida, JSON.stringify(doc, null, 1));
  console.log(JSON.stringify({ ...doc, ids: doc.ids.length, cola: undefined, titulos: undefined, salida }, null, 1));
  console.log("\nNo se consultó TMDB, JustWatch ni Claude, y no se modificó el estado. Usalo con: node scripts/generate-copy.mjs --ids " + salida + " --todos --batch 40 --max-lotes 1 (sin --todos, generate-copy recorta por década y deja afuera casi toda la cola)");
  process.exit(0);
}

if (arg("--reserva-para-textos")) {
  if (origen !== "estado") throw new Error("--reserva-para-textos necesita un ruleta-estado.json existente");
  const r = reservaParaTextos(estado, { ahoraMs, ttlDispDias: cfg.ttlDispDias, excluidos: EXCLUIDOS });
  const salida = resolve(arg("--reserva-para-textos"));
  if (existsSync(salida)) throw new Error(`${salida} ya existe: no se sobrescribe`);
  writeFileSync(salida, JSON.stringify({ generado_at: new Date(ahoraMs).toISOString(), ids: r.ids, omitidos: r.omitidos, titulos: r.titulos }, null, 1));
  console.log(JSON.stringify({ ids: r.ids.length, omitidos: r.omitidos, salida }, null, 1));
  console.log("\nNo se consultó TMDB. Usalo con: node scripts/generate-copy.mjs --ids " + salida);
  process.exit(0);
}

if (args.includes("--aplicar-exclusiones")) {
  if (origen !== "estado") throw new Error("--aplicar-exclusiones necesita un ruleta-estado.json existente");
  const ahoraIso = new Date(ahoraMs).toISOString();
  const { estado: sig, resumen } = aplicarExclusiones(estado, { excluidos: EXCLUIDOS, ahoraIso });
  const rutaPool = resolve(DATOS, "pool-ruleta.json");
  const poolAnterior = existsSync(rutaPool) ? JSON.parse(readFileSync(rutaPool, "utf8")) : null;
  escribirAtomico(rutaPool, JSON.stringify(poolLegado(sig, poolAnterior, ahoraIso), null, 2));
  escribirAtomico(resolve(DATOS, "ruleta-estado.json"), JSON.stringify(sig));
  const n = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.length]));
  console.log(JSON.stringify({ nuevosExcluidos: n(resumen.nuevos), reservaExcluida: n(resumen.reserva), yaCargadosQueSonAnime: resumen.yaCargadosQueSonAnime.length, yaCargadosStandUp: resumen.yaCargadosStandUp.length, pool: Object.keys(sig.titulos).length, reserva: Object.keys(sig.reserva ?? {}).length }, null, 1));
  console.log("\nNo se consultó TMDB. Escritos: ruleta-estado.json y pool-ruleta.json.");
  process.exit(0);
}

if (args.includes("--armar-cola")) {
  const objetivo = { ...OBJETIVO_500, total: numero("--objetivo", OBJETIVO_500.total) };
  if (objetivo.total !== OBJETIVO_500.total) {
    const f = objetivo.total / OBJETIVO_500.total;
    objetivo.cortaMin = Math.round(OBJETIVO_500.cortaMin * f);
    objetivo.decadas = Object.fromEntries(Object.entries(OBJETIVO_500.decadas).map(([d, n]) => [d, Math.round(n * f)]));
  }
  const inventario = JSON.parse(readFileSync(resolve(DATOS, "ruleta-inventario.json"), "utf8"));
  const cola = construirCola(inventario, estado, objetivo, { ahoraMs, ttlDescartesDias: cfg.ttlDescartesDias });
  const cuotas = cuotasConReserva(objetivo);
  const estimacion = await estimarConsultas(cola, cuotas, TASAS_SUPUESTAS);
  const doc = {
    generada_at: new Date(ahoraMs).toISOString(), fecha, objetivo, cuotas, tasas_supuestas: TASAS_SUPUESTAS, estimacion,
    inventario_descubierto_at: inventario.descubierto_at, candidatos: cola.length, cola,
  };
  escribirAtomico(RUTA_COLA, JSON.stringify(doc, null, 1));
  console.log(JSON.stringify({ candidatos: cola.length, objetivo, cuotas, estimacion }, null, 2));
  console.log(`\n✔ ${RUTA_COLA}\nNo se consultó TMDB.`);
  process.exit(0);
}
if (fases.enriquecer) {
  // Sin cola, enriquecer recorrería TODOS los candidatos nuevos (4764 en el
  // inventario de 2026-10-07). Es exactamente lo que el dueño decidió no hacer.
  if (!args.includes("--sin-cola")) {
    if (existsSync(RUTA_COLA)) {
      const c = JSON.parse(readFileSync(RUTA_COLA, "utf8"));
      // Lo ya cargado, en reserva o excluido no se vuelve a proponer aunque la
      // cola sea de una ampliación anterior.
      const { cola, quitados } = colaVigente(c.cola, estado, { ahoraMs, ttlDescartesDias: cfg.ttlDescartesDias });
      if (c.soloReserva) {
        // Cola DIRIGIDA (--plan-ampliacion): se consulta entera, todo a reserva.
        cfg.seleccion = { cola, soloReserva: true, motivo: c.motivo, cuotas: { total: cola.length }, excluidos: EXCLUIDOS, colaArmadaAt: c.generada_at, colaQuitados: quitados, colaOriginal: c.cola.length };
      } else {
      cfg.seleccion = { cola, cuotas: c.cuotas, estimacion: c.estimacion, excluidos: EXCLUIDOS, colaArmadaAt: c.generada_at, colaQuitados: quitados, colaOriginal: c.cola.length };
      // Lo que falta se reconstruye del diario (no se resta de la estimación).
      // Sin ningún detalle en el diario no hay de qué reconstruir: se estima
      // la cola vigente con las tasas supuestas, como al armarla.
      const hayDetalles = [...diarioPrevio.keys()].some((k) => k.startsWith("detalle:"));
      if (hayDetalles) cfg.seleccion.pendientes = await estimarPendientes(cola, c.cuotas, diarioPrevio, { sinNuevosDetalles: SIN_NUEVOS_DETALLES });
      else cfg.seleccion.estimacion = await estimarConsultas(cola, c.cuotas, TASAS_SUPUESTAS);
      }
    } else if (EJECUTAR) {
      throw new Error(`enriquecer exige una cola (${RUTA_COLA}); armala con --armar-cola`);
    }
  }
}

// El plan va DESPUÉS de cargar la cola: con cola, el detalle se estima por su
// simulación y no por todos los candidatos nuevos.
const plan = planificar(estado, diarioPrevio, cfg);

if (!EJECUTAR) {
  const s = archivosDeSalida(DATOS, fecha, sello);
  const inf = {
    modo: "plan", fecha, origenEstado: origen, fases: fasesLista, cfg: { ...cfg, seleccion: cfg.seleccion ? { cola: cfg.seleccion.cola.length, cuotas: cfg.seleccion.cuotas, pendientes: cfg.seleccion.pendientes } : null, maxDisponibilidad: String(cfg.maxDisponibilidad) }, plan,
    estadoOperativo: { ...resumenEstado(estado), cola: cfg.seleccion ? { vigente: cfg.seleccion.cola.length, original: cfg.seleccion.colaOriginal, quitados: cfg.seleccion.colaQuitados, armada_at: cfg.seleccion.colaArmadaAt } : null },
    archivos: [s.estado, s.pool, s.poolRespaldo, s.colecciones, s.sql("N"), s.informeJson, s.informeMd].map((p) => `${p} (se escribiría)`),
  };
  process.stdout.write(informeMarkdown(inf));
  if (origen === "legado") console.log("\nEl estado se armaría desde los archivos actuales (pool, copy, colecciones) sin consultar TMDB.");
  if (arg("--informe")) writeFileSync(resolve(arg("--informe")), JSON.stringify(inf, null, 2), "utf8");
  console.log("\nModo plan: no se consultó TMDB y no se escribió ningún dato.");
  process.exit(0);
}

// ── Ejecución ────────────────────────────────────────────────────────────────
const presupuesto = numero("--presupuesto", null);
if (presupuesto == null) throw new Error("--ejecutar exige --presupuesto <intentos HTTP>");
const token = process.env.TMDB_READ_TOKEN ?? process.env.TMDB_ACCESS_TOKEN;
if (!token) throw new Error("falta TMDB_READ_TOKEN");

let detener = false;
process.on("SIGINT", () => { detener = true; console.log("\nCortando al terminar la operación en curso…"); });

const cliente = crearClienteTmdb({
  token, ritmoMs: numero("--ritmo-ms", 250), presupuesto,
  detenerEn429: args.includes("--detener-en-429"),
  // --sin-nuevos-detalles: el recorrido de la cola usa sólo el diario, y por
  // las dudas el cliente rechaza cualquier pedido de detalle.
  prohibidas: SIN_NUEVOS_DETALLES ? ["detalle"] : [],
});
const diario = crearDiario(DATOS, diarioPrevio);
const t0 = Date.now();
const r = await ejecutar({ estado, diario, cliente, cfg, detener: () => detener, log: (m) => console.log(`  ${m}`) });
const duracionMs = Date.now() - t0;

const s = archivosDeSalida(DATOS, fecha, sello);
let archivosEscritos = [];
if (r.completo) {
  const ahoraIso = new Date(ahoraMs).toISOString();
  const out = escribirSalidas(DATOS, { ...r, estadoAnterior: estado }, ahoraIso, { sql: !args.includes("--sin-sql") });
  archivosEscritos = out.escritos;
  diario.borrar();
}
const pendiente = r.completo ? null : planificar(estado, leerDiario(DATOS), cfg).llamadas;
const inf = {
  modo: "ejecucion", fecha, completo: r.completo, motivo: r.motivo ?? null, duracionMs, fases: fasesLista,
  presupuesto, metricas: cliente.metricas(), progreso: r.progreso, pendiente, fallos: r.fallos,
  diferencias: r.diferencias ?? null, plan, archivos: archivosEscritos,
  reutilizado: plan.reutilizados,
};
escribirAtomico(s.informeJson, JSON.stringify(inf, null, 2));
escribirAtomico(s.informeMd, informeMarkdown(inf));
console.log(informeMarkdown(inf));
console.log(`\n${s.informeJson}\n${s.informeMd}`);
if (!r.completo) {
  console.log(`\nCorrida INCOMPLETA (${r.motivo}). El estado no se tocó; lo hecho quedó en el diario.`);
  console.log("Volvé a correr el mismo comando para continuar.");
  process.exit(2);
}
