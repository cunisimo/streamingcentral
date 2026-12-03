// Lo que produce una corrida completa: el estado, los archivos que leen los
// pasos siguientes del pipeline (generate-copy, classify-context), el SQL de
// carga INCREMENTAL y el informe.
//
// 🔴 El SQL de esta corrida NUNCA menciona razon, advertencia, atencion,
// requiere_contexto ni collection_name. Esas columnas son trabajo editorial
// (o de LLM revisado) y en la base hay correcciones hechas a mano que no están
// en los JSON locales (dos `razon` del 23/08, seis `requiere_contexto` de
// Harry Potter y Star Wars). Los textos de los títulos NUEVOS se cargan
// después, con `build-roulette-sql.mjs --textos-nuevos`, que sólo escribe
// donde la base todavía no tiene nada.

import { escribirAtomico, archivos } from "./estado.mjs";
import { fechaAR, selloArchivoAR } from "./nucleo.mjs";
export { tandasPool, informeTandaPool } from "./nucleo.mjs";
import { readFileSync, existsSync, copyFileSync, constants as fsc } from "node:fs";
import { join, basename } from "node:path";
import { createHash } from "node:crypto";

const q = (v) => (v === null || v === undefined || v === "" ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const num = (v) => (v === null || v === undefined || Number.isNaN(v) ? "NULL" : String(v));
const arr = (l) => (l?.length ? `ARRAY[${l.map(q).join(", ")}]::text[]` : "'{}'::text[]");

/** Títulos nuevos: sólo columnas de datos; si ya existiera la fila, no se toca. */
export function sqlNuevos(titulos) {
  if (!titulos.length) return "";
  return [
    "insert into roulette_titles (tmdb_id, media_type, title, year, runtime, genres, edad, apto_chicos, vote_count, vote_average) values",
    titulos.map((t) =>
      `  (${num(t.tmdb_id)}, 'movie', ${q(t.title)}, ${num(t.year)}, ${num(t.runtime)}, ${arr(t.genres)}, ` +
      `${q(t.edad ?? "desconocido")}, ${t.apto_chicos ? "true" : "false"}, ${num(t.vote_count)}, ${num(t.vote_average)})`,
    ).join(",\n"),
    "on conflict (tmdb_id, media_type) do nothing;",
  ].join("\n");
}

/** Metadatos que cambiaron (votos, o datos completados): sólo columnas de datos. */
export function sqlMetadatos(titulos) {
  if (!titulos.length) return "";
  return [
    "update roulette_titles rt set",
    "  runtime = v.runtime, year = v.year, vote_count = v.vote_count, vote_average = v.vote_average",
    "from (values",
    titulos.map((t) => `  (${num(t.tmdb_id)}, ${num(t.runtime)}, ${num(t.year)}, ${num(t.vote_count)}, ${num(t.vote_average)}::numeric)`).join(",\n"),
    ") as v(tmdb_id, runtime, year, vote_count, vote_average)",
    "where rt.tmdb_id = v.tmdb_id and rt.media_type = 'movie';",
  ].join("\n");
}

/**
 * Votos traídos por discover (`metadatos_pendientes_sql`): SÓLO vote_count y
 * vote_average. Discover no trae duración ni año, así que mandar `runtime` y
 * `year` del estado local sería reescribir en Producción datos que nadie
 * volvió a consultar (y `runtime` decide el escenario corta/larga).
 */
export function sqlVotos(titulos) {
  if (!titulos.length) return "";
  return [
    "update roulette_titles rt set",
    "  vote_count = v.vote_count, vote_average = v.vote_average",
    "from (values",
    titulos.map((t) => `  (${num(t.tmdb_id)}, ${num(t.vote_count)}, ${num(t.vote_average)}::numeric)`).join(",\n"),
    ") as v(tmdb_id, vote_count, vote_average)",
    "where rt.tmdb_id = v.tmdb_id and rt.media_type = 'movie';",
  ].join("\n");
}

/**
 * Disponibilidad SÓLO de lo que se consultó en esta corrida, con la fecha REAL
 * de la consulta. El generador anterior ponía `now()` a las 2401 filas aunque
 * no se hubieran vuelto a mirar.
 */
export function sqlDisponibilidad(filas, region = "AR") {
  if (!filas.length) return "";
  return [
    "insert into title_availability (tmdb_id, media_type, region, providers, rent_only, checked_at) values",
    filas.map((f) => `  (${num(f.tmdb_id)}, 'movie', ${q(region)}, ${arr(f.providers)}, false, ${q(f.at)}::timestamptz)`).join(",\n"),
    "on conflict (tmdb_id, media_type, region) do update set",
    "  providers = excluded.providers, checked_at = excluded.checked_at;",
  ].join("\n");
}

/** Partes de ≤ `trozo` filas por sentencia, cada una en su transacción. */
export function armarCargaIncremental({ nuevos, metadatos, votos = [], disponibilidad }, { trozo = 400, region = "AR" } = {}) {
  const partes = [];
  const cortar = (l) => { const out = []; for (let i = 0; i < l.length; i += trozo) out.push(l.slice(i, i + trozo)); return out; };
  for (const t of cortar(nuevos)) partes.push(sqlNuevos(t));
  for (const t of cortar(metadatos)) partes.push(sqlMetadatos(t));
  for (const t of cortar(votos)) partes.push(sqlVotos(t));
  for (const t of cortar(disponibilidad)) partes.push(sqlDisponibilidad(t, region));
  return partes.map((cuerpo, i) => [
    `-- Ruleta — carga incremental, parte ${i + 1} de ${partes.length}`,
    "-- Sólo columnas de datos: ningún texto editorial ni marca de saga se toca.",
    "", "begin;", "", cuerpo, "", "commit;", "",
  ].join("\n"));
}

// --- Archivos del pipeline ------------------------------------------------------

/** Lo que leen generate-copy y build-roulette-sql: misma forma de siempre. */
export function poolLegado(estado, poolAnterior, ahoraIso) {
  const titles = Object.values(estado.titulos)
    .map(({ con_texto, meta_at, disp_at, disp_registro, coleccion, es_secuela, coleccion_at, familia, release_date, ...t }) => t)
    .sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0) || a.tmdb_id - b.tmdb_id);
  return { ...(poolAnterior ?? {}), region: estado.region, generated_at: ahoraIso, incremental: true, total: titles.length, titles };
}

/** colecciones-ruleta.json: se AGREGAN los nuevos; las filas existentes no cambian. */
export function coleccionesLegado(anterior, incorporados, estado, ahoraIso) {
  const rows = [...(anterior?.rows ?? [])];
  const ya = new Set(rows.map((r) => r.tmdb_id));
  for (const i of incorporados) {
    if (ya.has(i.tmdb_id)) continue;
    const t = estado.titulos[i.tmdb_id];
    rows.push({
      tmdb_id: t.tmdb_id, title: t.title, year: t.year,
      collection_id: t.coleccion?.id ?? null, collection_name: t.coleccion?.name ?? null,
      es_secuela: !!t.es_secuela,
    });
  }
  return { ...(anterior ?? {}), fetched_at: anterior?.fetched_at ?? ahoraIso, actualizado_at: ahoraIso, total: rows.length, rows };
}

/**
 * Qué archivos escribiría (o escribió) una corrida completa. Separado de la
 * escritura para que el plan pueda listarlos sin escribir nada.
 */
export function archivosDeSalida(dir, fecha, sello = fecha, selloArchivo = sello) {
  const a = archivos(dir);
  return {
    estado: a.estado,
    pool: a.pool,
    // Con SEGUNDOS: con la fecha sola, la segunda tanda del día pisaba el
    // respaldo (y perdía el pool original) y los SQL de la primera.
    poolRespaldo: join(dir, `pool-ruleta.antes-${selloArchivo}.json`),
    colecciones: a.colecciones,
    coleccionesRespaldo: join(dir, `colecciones-ruleta.antes-${selloArchivo}.json`),
    sql: (n) => join(dir, `carga-ruleta-incremental-${selloArchivo}-${n}.sql`),
    inventario: join(dir, "ruleta-inventario.json"),
    informeJson: join(dir, `ruleta-informe-${sello}.json`),
    informeMd: join(dir, `ruleta-informe-${sello}.md`),
  };
}

/**
 * Inventario del descubrimiento, aparte del estado: es lo que se reutiliza en
 * las ampliaciones siguientes sin repetir las ~470 páginas de discover. Se
 * versiona en git (ver .gitignore), como los textos que costaron cuota.
 */
export function inventarioDeEstado(estado) {
  const d = estado.descubrimiento;
  if (!d?.candidatos) return null;
  return {
    descubierto_at: d.at,
    region: estado.region,
    nota: "Candidatos de discover (flatrate AR) con familia y ventana. No es el pool: incluye los que ya están y los que nunca se enriquecieron.",
    total: Object.keys(d.candidatos).length,
    candidatos: d.candidatos,
  };
}

/** Falla si alguno ya existe: un SQL o un respaldo NUNCA se sobrescribe. */
export function exigirInexistentes(rutas) {
  const ya = rutas.filter((r) => existsSync(r));
  if (ya.length) throw new Error(`${ya.map((r) => basename(r)).join(", ")} ya existe: no se sobrescribe (esperá un segundo y repetí)`);
}

/** Separa los metadatos a cargar en votos solos (discover) y datos completos (detalle). */
function metadatosACargar(estado, idsVotos, idsDatos) {
  const datos = [...new Set(idsDatos)].map((id) => estado.titulos[id]).filter(Boolean);
  const enDatos = new Set(datos.map((t) => t.tmdb_id));
  const votos = [...new Set(idsVotos)].filter((id) => !enDatos.has(id)).map((id) => estado.titulos[id]).filter(Boolean);
  const porId = (a, b) => a.tmdb_id - b.tmdb_id;
  return { datos: datos.sort(porId), votos: votos.sort(porId) };
}

export function escribirSalidas(dir, { estado, diferencias, dispActualizada, chipActualizada = {}, estadoAnterior }, ahoraIso, { sql: conSql = true } = {}) {
  const ms = Date.parse(ahoraIso);
  const fecha = fechaAR(ms);
  const s = archivosDeSalida(dir, fecha, fecha, selloArchivoAR(ms));
  const leer = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null);
  const escritos = [];

  // Lo traído por una corrida anterior --sin-sql (carga_pendiente) entra en la
  // primera carga con SQL, junto con lo de esta corrida.
  const pend = conSql ? (estado.carga_pendiente ?? {}) : {};
  const idsNuevos = [...new Set([...(pend.nuevos ?? []), ...diferencias.incorporados.map((i) => i.tmdb_id)])];
  const incorporados = idsNuevos.map((id) => estado.titulos[id]).filter(Boolean);
  const dispPend = (pend.disponibilidad ?? []).filter((id) => !idsNuevos.includes(id) && !dispActualizada[id])
    .map((id) => estado.titulos[id]).filter(Boolean).map((t) => ({ tmdb_id: t.tmdb_id, providers: t.providers, at: t.disp_at }));
  const disponibilidad = [
    ...incorporados.map((t) => ({ tmdb_id: t.tmdb_id, providers: t.providers, at: t.disp_at })),
    ...dispPend,
    ...Object.entries(dispActualizada).map(([id, r]) => ({ tmdb_id: Number(id), providers: r.providers, at: r.at })),
  ];
  const chipIds = [...new Set([...(pend.chip ?? []), ...Object.keys(chipActualizada).map(Number)])].sort((a, b) => a - b);
  const chipFilas = chipIds.map((id) => ({ id, r: estado.chip_disponibilidad?.[id] })).filter((x) => x.r)
    .map(({ id, r }) => ({ tmdb_id: id, providers: r.providers, at: r.at }));
  const tocaPool = incorporados.length > 0 || disponibilidad.length > 0 || diferencias.datosCompletados.length > 0;
  const hayCarga = tocaPool || chipFilas.length > 0;

  const inventario = inventarioDeEstado(estado);
  const descubiertoAhora = estado.descubrimiento?.at && estado.descubrimiento.at !== estadoAnterior.descubrimiento?.at;
  if (inventario && descubiertoAhora) {
    escribirAtomico(s.inventario, JSON.stringify(inventario));
    escritos.push(s.inventario);
  }

  let filasSql = { nuevos: 0, metadatos: 0, disponibilidad: 0, partes: 0 };
  let sig = estado;
  if (hayCarga) {
    // Una corrida que sólo descubre NO genera carga: ni pool nuevo ni SQL. Los
    // votos que discover actualizó quedan en `metadatos_pendientes_sql` y van
    // en la primera carga real.
    const poolAnterior = tocaPool ? leer(s.pool) : null;
    // colecciones-ruleta.json sólo cambia si se AGREGAN filas (incorporados).
    // Una tanda de disponibilidad lo reescribía igual, sólo para mover
    // `actualizado_at`, y sin respaldo: ahora no se toca, y cuando cambia de
    // verdad el anterior queda copiado al lado, como el pool.
    const colAnterior = tocaPool ? leer(s.colecciones) : null;
    const colSiguiente = tocaPool ? coleccionesLegado(colAnterior, diferencias.incorporados, estado, ahoraIso) : null;
    const cambiaCol = !!colSiguiente && (!colAnterior || colSiguiente.rows.length !== (colAnterior.rows ?? []).length);
    const respaldarCol = cambiaCol && existsSync(s.colecciones);
    // Votos que trajo discover (pendientes) → sólo votos. Lo que cambió por
    // DETALLE (duración, año, o votos sin pasar por discover) → datos completos.
    const pendientes = new Set(estado.metadatos_pendientes_sql ?? []);
    const porDetalle = Object.values(estado.titulos).filter((t) => {
      const a = estadoAnterior.titulos[t.tmdb_id];
      if (!a) return false;
      return a.runtime !== t.runtime || a.year !== t.year || (!pendientes.has(t.tmdb_id) && (a.vote_count !== t.vote_count || a.vote_average !== t.vote_average));
    }).map((t) => t.tmdb_id);
    const idsDatos = [...(conSql ? estado.datos_pendientes_sql ?? [] : []), ...porDetalle];
    const { datos, votos } = metadatosACargar(estado, [...pendientes].filter((id) => estadoAnterior.titulos[id]), idsDatos);
    // Sin SQL (corrida autorizada sólo para consultar): no se escribe ningún
    // .sql y lo pendiente sigue pendiente para la carga que se autorice.
    const sql = conSql ? armarCargaIncremental({ nuevos: incorporados, metadatos: datos, votos, disponibilidad: [...disponibilidad, ...chipFilas] }, { region: estado.region }) : [];
    // Nada se escribe si algún destino ya existe (antes de tocar ningún archivo).
    exigirInexistentes([...sql.map((_, i) => s.sql(i + 1)), ...(poolAnterior ? [s.poolRespaldo] : []), ...(respaldarCol ? [s.coleccionesRespaldo] : [])]);
    if (poolAnterior) { copyFileSync(s.pool, s.poolRespaldo, fsc.COPYFILE_EXCL); escritos.push(s.poolRespaldo); }
    if (respaldarCol) { copyFileSync(s.colecciones, s.coleccionesRespaldo, fsc.COPYFILE_EXCL); escritos.push(s.coleccionesRespaldo); }
    sql.forEach((contenido, i) => { escribirAtomico(s.sql(i + 1), contenido); escritos.push(s.sql(i + 1)); });
    if (tocaPool) {
      escribirAtomico(s.pool, JSON.stringify(poolLegado(estado, poolAnterior, ahoraIso), null, 2)); escritos.push(s.pool);
      if (cambiaCol) { escribirAtomico(s.colecciones, JSON.stringify(colSiguiente, null, 2)); escritos.push(s.colecciones); }
    }
    if (conSql) {
      const { carga_pendiente, datos_pendientes_sql, ...resto } = estado;
      sig = { ...resto, metadatos_pendientes_sql: [] };
      filasSql = { nuevos: incorporados.length, metadatos: datos.length, votos: votos.length, disponibilidad: disponibilidad.length + chipFilas.length, partes: sql.length };
    } else {
      // Lo que esta corrida trajo también queda pendiente de SQL, y también lo
      // que el DETALLE corrigió (antes se perdía: la corrida siguiente ya lo
      // tenía en su estado anterior y no lo veía como cambio).
      const prev = estado.carga_pendiente ?? {};
      const uniq = (l) => [...new Set(l)].sort((a, b) => a - b);
      sig = { ...estado, carga_pendiente: {
        nuevos: uniq([...(prev.nuevos ?? []), ...incorporados.map((t) => t.tmdb_id)]),
        disponibilidad: uniq([...(prev.disponibilidad ?? []), ...disponibilidad.map((d) => d.tmdb_id)]),
        ...(prev.chip?.length || chipFilas.length ? { chip: uniq([...(prev.chip ?? []), ...chipFilas.map((d) => d.tmdb_id)]) } : {}),
        desde: prev.desde ?? ahoraIso,
      } };
      if (porDetalle.length || estado.datos_pendientes_sql?.length) sig.datos_pendientes_sql = uniq([...(estado.datos_pendientes_sql ?? []), ...porDetalle]);
    }
  }
  // El estado va ÚLTIMO: si algo de arriba falla, la próxima corrida retoma del diario.
  escribirAtomico(s.estado, JSON.stringify(sig)); escritos.push(s.estado);
  return { escritos, filasSql, estado: sig };
}

/**
 * UN SQL con todo lo que dejaron pendiente las tandas --sin-sql (y los votos
 * de octubre). No consulta TMDB ni cambia el estado: lo pendiente se limpia
 * recién cuando `--reconciliar` comprueba en una foto de Producción que la
 * carga se aplicó. Se puede repetir: cada corrida escribe archivos nuevos
 * (sello con segundos) y nunca pisa los anteriores.
 *
 * Archivos: carga-ruleta-consolidada-<sello>-<n>-de-<N>.sql y un manifiesto
 * .json con los ids de cada sección y el SHA-256 de cada parte.
 */
export function escribirCargaConsolidada(dir, estado, ahoraIso, { trozo = 400 } = {}) {
  const sello = selloArchivoAR(Date.parse(ahoraIso));
  const pend = estado.carga_pendiente ?? {};
  const uniq = (l) => [...new Set(l ?? [])].sort((a, b) => a - b);
  const idsNuevos = uniq(pend.nuevos);
  const faltan = [...idsNuevos, ...uniq(pend.disponibilidad)].filter((id) => !estado.titulos[id]);
  if (faltan.length) throw new Error(`carga_pendiente nombra títulos que no están en el pool: ${faltan.slice(0, 10).join(", ")}`);
  const nuevos = idsNuevos.map((id) => estado.titulos[id]);
  const fila = (t) => ({ tmdb_id: t.tmdb_id, providers: t.providers, at: t.disp_at });
  const dispPool = uniq([...idsNuevos, ...uniq(pend.disponibilidad)]).map((id) => fila(estado.titulos[id]));
  const chip = uniq(pend.chip).map((id) => {
    const r = estado.chip_disponibilidad?.[id];
    if (!r) throw new Error(`carga_pendiente.chip nombra ${id} sin chip_disponibilidad`);
    if (estado.titulos[id]) throw new Error(`${id} es del pool, no exclusivo del chip`);
    return { tmdb_id: id, providers: r.providers, at: r.at };
  });
  const { datos, votos } = metadatosACargar(estado, estado.metadatos_pendientes_sql ?? [], estado.datos_pendientes_sql ?? []);
  const disponibilidad = [...dispPool, ...chip];
  const repetidos = disponibilidad.map((f) => f.tmdb_id).filter((id, i, l) => l.indexOf(id) !== i);
  if (repetidos.length) throw new Error(`disponibilidad repetida: ${repetidos.join(", ")}`);
  const partes = armarCargaIncremental({ nuevos, metadatos: datos, votos, disponibilidad }, { trozo, region: estado.region });
  if (!partes.length) throw new Error("no hay nada pendiente de SQL");
  const ruta = (i) => join(dir, `carga-ruleta-consolidada-${sello}-${i + 1}-de-${partes.length}.sql`);
  const manifiesto = join(dir, `carga-ruleta-consolidada-${sello}.json`);
  exigirInexistentes([...partes.map((_, i) => ruta(i)), manifiesto]);
  const escritos = partes.map((contenido, i) => { escribirAtomico(ruta(i), contenido); return ruta(i); });
  const filas = { nuevos: nuevos.length, metadatos: datos.length, votos: votos.length, disponibilidad: disponibilidad.length, chip: chip.length, partes: partes.length };
  escribirAtomico(manifiesto, JSON.stringify({
    generado_at: ahoraIso, sello, filas,
    ids: { nuevos: idsNuevos, metadatos: datos.map((t) => t.tmdb_id), votos: votos.map((t) => t.tmdb_id), disponibilidad: dispPool.map((f) => f.tmdb_id), chip: chip.map((f) => f.tmdb_id) },
    archivos: escritos.map((p, i) => ({ archivo: basename(p), sha256: createHash("sha256").update(partes[i]).digest("hex") })),
    nota: "No cambia el estado. Lo pendiente se limpia con --reconciliar contra una foto tomada DESPUÉS de aplicar estas partes.",
  }, null, 2));
  return { escritos, filas, manifiesto };
}

// --- Informe ----------------------------------------------------------------------

export function informeMarkdown(inf) {
  const l = [];
  const fila = (k, v) => l.push(`| ${k} | ${v} |`);
  l.push(`# Ruleta — ${inf.modo === "plan" ? "plan" : "corrida"} ${inf.fecha}`, "");
  if (inf.modo !== "plan") l.push(`**Resultado:** ${inf.completo ? "completa" : `INCOMPLETA (${inf.motivo})`} · duración ${(inf.duracionMs / 1000).toFixed(1)} s`, "");
  if (inf.estadoOperativo) {
    const e = inf.estadoOperativo;
    const obj = (o) => Object.entries(o ?? {}).map(([k, v]) => `${k} ${v}`).join(", ") || "—";
    l.push("## Estado operativo", "", "| | |", "|---|---|");
    fila("Producción verificada", e.produccionVerificada ? `${e.produccionVerificada.roulette_titles} títulos · foto ${e.produccionVerificada.foto_at}` : "nunca (correr --reconciliar tras cada carga)");
    fila("Títulos en el pool (= Producción)", e.titulos);
    fila("…excluidos en Producción (010)", e.excluidosEnProduccion);
    fila("Última carga confirmada", e.ultimaCarga ? `${e.ultimaCarga.total} (${e.ultimaCarga.desde_reserva} desde reserva) · ${e.ultimaCarga.confirmada_at}` : "—");
    fila("Reserva enriquecida", `${e.reserva} (${obj(e.reservaPorMotivo)})`);
    fila("Excluidos editoriales", obj(e.excluidosEditoriales));
    fila("Descartados", obj(e.descartados));
    fila("Carga pendiente", e.cargaPendiente ? obj(e.cargaPendiente) : "ninguna");
    fila("Metadatos pendientes de SQL", e.metadatosPendientesSql);
    if (e.cola) fila("Cola", `${e.cola.vigente} vigentes de ${e.cola.original} (quitados ${e.cola.quitados} ya en pool/reserva/excluidos) · armada ${e.cola.armada_at}`);
    l.push("");
  }
  if (inf.plan) {
    const p = inf.plan;
    l.push("## Inventario", "", "| | |", "|---|---|");
    fila("Títulos actuales", p.actuales);
    fila("Con texto editorial", p.conTexto);
    fila("Candidatos conocidos", p.candidatos.conocidos + (p.candidatos.descubrimientoCompleto ? "" : " (descubrimiento pendiente)"));
    fila("Títulos nuevos", p.nuevos.exacto ? p.nuevos.cantidad : "se conocen después de descubrir");
    fila("Con datos faltantes", p.datosFaltantes);
    fila(`Disponibilidad vencida (> ${p.disponibilidad.ttlDias} d)`, `${p.disponibilidad.vencidas} (objetivo de esta corrida: ${p.disponibilidad.objetivo})`);
    fila("Disponibilidad vigente (se reutiliza)", p.disponibilidad.vigentes);
    l.push("", "## Se reutiliza sin consultar TMDB", "", "| | |", "|---|---|");
    for (const [k, v] of Object.entries(p.reutilizados)) fila(k, v);
    l.push("", "## Llamadas previstas", "", "| Operación | Ahora | Proceso anterior |", "|---|---|---|");
    const ops = new Set([...Object.keys(p.llamadas.porOperacion), ...Object.keys(p.anterior.porOperacion)]);
    for (const o of ops) fila(o, `${p.llamadas.porOperacion[o] ?? 0} | ${p.anterior.porOperacion[o] ?? 0}`);
    fila("**Total**", `**${p.llamadas.total}** | **${p.anterior.total}**`);
    l.push("", `Llamadas evitadas frente al proceso anterior: **${p.evitadas}**.`);
    if (p.llamadas.coleccionEsEstimada) l.push("", "`coleccion` es una estimación: las sagas de los títulos nuevos se conocen con su detalle.");
  }
  if (inf.metricas) {
    const m = inf.metricas;
    l.push("", "## Medición real", "", "| | |", "|---|---|");
    fila("Intentos HTTP", m.intentos); fila("Éxitos", m.exitos); fila("Fallos", m.fallos);
    fila("Reintentos", m.reintentos); fila("Respuestas 429", m.r429);
    fila("Espera por ritmo", `${(m.esperaRitmoMs / 1000).toFixed(1)} s`); fila("Espera por Retry-After", `${(m.esperaRetryAfterMs / 1000).toFixed(1)} s`);
    l.push("", "| Operación | Intentos | Éxitos | Fallos | Reintentos | 429 |", "|---|---|---|---|---|---|");
    for (const [o, v] of Object.entries(m.porOperacion)) l.push(`| ${o} | ${v.intentos} | ${v.exitos} | ${v.fallos} | ${v.reintentos} | ${v.r429} |`);
  }
  if (inf.progreso) l.push("", "## Progreso", "", "```json", JSON.stringify(inf.progreso, null, 2), "```");
  if (inf.pendiente) l.push("", "## Pendiente", "", "```json", JSON.stringify(inf.pendiente, null, 2), "```");
  if (inf.diferencias) {
    const d = inf.diferencias;
    l.push("", "## Diferencias", "", "| | |", "|---|---|");
    fila("Títulos incorporados", d.incorporados.length); fila("Datos completados", d.datosCompletados.length);
    fila("Metadatos actualizados desde discover (sin llamada extra)", d.metadatosDesdeDescubrir);
    fila("Disponibilidad cambiada", d.disponibilidad.cambiadas.length); fila("Quedaron sin plataforma", d.disponibilidad.sinPlataforma.length);
    fila("Disponibilidad sin cambios", d.disponibilidad.sinCambios); fila("Descartados nuevos", d.descartados);
    fila("Existentes que no reaparecen en discover (se conservan)", d.noReaparecen);
    const lista = (o) => Object.entries(o ?? {}).map(([k, n]) => `${k} ${n}`).join(", ") || "—";
    const seccion = (titulo, p, extra = []) => {
      if (!p) return;
      l.push("", `## ${titulo}`, "", "| | |", "|---|---|");
      fila("Consultadas", p.consultadas); fila("Iguales", p.iguales);
      fila("Ganaron plataformas (sin perder ninguna)", p.ganaron.length);
      fila("Perdieron plataformas (sin ganar ninguna)", p.perdieron.length);
      fila("Cambiaron (ganaron y perdieron)", p.cambiaron.length);
      fila("Quedaron sin ninguna plataforma", p.sinNingunaPlataforma.length);
      fila("Inexistentes en TMDB", p.inexistentes.length);
      if (p.sinDatoPrevio) fila("Sin dato anterior (no se compara)", p.sinDatoPrevio);
      for (const [rotulo, v] of extra) fila(rotulo, v);
      l.push("", `Plataformas sumadas: ${lista(p.sumadas)}`, "", `Plataformas perdidas: ${lista(p.perdidas)}`);
    };
    seccion("Disponibilidad del pool", d.plataformasPool);
    seccion("Disponibilidad de la reserva", d.plataformasReserva, d.reserva ? [["Sin flatrate de Yump (no servibles)", d.reserva.sinFlatrateYump.length]] : []);
    seccion("Disponibilidad del chip", d.plataformasChip);
  }
  if (inf.fallos?.length) l.push("", "## Fallos", "", ...inf.fallos.map((f) => `- ${f.clave}: ${f.error}`));
  if (inf.archivos?.length) l.push("", "## Archivos", "", ...inf.archivos.map((a) => `- ${a}`));
  return l.join("\n") + "\n";
}
