// Reconciliación del estado local con lo que REALMENTE quedó en Producción.
//
// La carga a Producción la hace el dueño a mano (SQL Editor) y puede no ser
// exactamente lo que el estado anotó como pendiente: el 2026-10-08 se cargaron
// 500 elegidos de 545 traídos (los otros 145 no tenían texto, "pero" o pedían
// contexto) y 100 de los 500 salieron de la reserva. Este paso NO consulta
// TMDB ni escribe en Supabase: recibe una foto de sólo lectura de
// roulette_titles y title_availability (snapshot-produccion.mjs) y deja el
// estado igual a esa foto.
//
//   - titulos   = exactamente las filas de roulette_titles (Producción).
//   - reserva   = enriquecidos que NO están en Producción (incluye los que se
//                 trajeron y no se cargaron, con su motivo).
//   - cargas    = historial de cargas confirmadas (los ids de cada una).
//   - carga_pendiente se vacía de lo confirmado; lo que no se cargó vuelve a
//                 reserva y deja de estar pendiente.
//
// Lo que no se puede explicar (un id de Producción que el estado no conoce, o
// uno marcado como descartado/excluido) es un CONFLICTO: se aborta sin escribir.

export class ConflictoReconciliacion extends Error {
  constructor(motivo, ids) {
    super(`${motivo}: ${ids.slice(0, 20).join(", ")}${ids.length > 20 ? ` (+${ids.length - 20})` : ""}`);
    this.name = "ConflictoReconciliacion";
    this.motivo = motivo;
    this.ids = ids;
  }
}

const porId = (a, b) => a - b;

/**
 * Redondeo de Postgres a numeric(3,1): un decimal, la mitad lejos del cero.
 * Sobre el texto decimal, sin coma flotante (8.05 * 10 no es 80.5 exacto).
 */
export function redondeoNumeric31(v) {
  if (v == null || v === "") return null;
  const s = typeof v === "number" ? v.toFixed(6) : String(v).trim();
  const m = /^(-?)(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m) return Number.NaN;
  const dec = ((m[3] ?? "") + "00").slice(0, 2);
  const decimas = (BigInt(m[2] + dec) + 5n) / 10n; // redondea en la segunda cifra decimal
  return (m[1] ? -1 : 1) * Number(decimas) / 10;
}
const mismoNumeric31 = (prod, local) => {
  const a = redondeoNumeric31(prod), b = redondeoNumeric31(local);
  if (a === null || b === null) return a === b; // sin promedio en los dos lados
  return !Number.isNaN(a) && a === b;
};

/**
 * @param estado  ruleta-estado.json
 * @param foto    { at, rt: [{ id, mt, excl }], ta: [{ id, mt }] } (sólo región AR)
 * @param opts    { ahoraIso, motivoDe?: (id) => string }  motivo para lo que vuelve a reserva
 */
export function reconciliarConProduccion(estado, foto, { ahoraIso, motivoDe = () => "no-cargado" }) {
  const otros = [...foto.rt, ...foto.ta].filter((r) => r.mt !== "movie").map((r) => r.id);
  if (otros.length) throw new ConflictoReconciliacion("la ruleta sólo maneja películas y Producción tiene otro media_type", otros);

  const prod = new Set(foto.rt.map((r) => r.id));
  const conDisp = new Set(foto.ta.map((r) => r.id));
  const taDe = new Map(foto.ta.map((r) => [r.id, r]));
  const rtDe = new Map(foto.rt.map((r) => [r.id, r]));
  // Una disponibilidad pendiente se da por CARGADA sólo si Producción tiene
  // esos mismos proveedores con esa fecha (o una posterior). Que la fila exista
  // no prueba nada: las 2901 filas existen desde agosto, y con la regla
  // anterior una reconciliación hecha ANTES de aplicar el SQL vaciaba
  // carga_pendiente y perdía el refresco entero.
  const mismos = (a, b) => JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort());
  const dispCargada = (id, local) => {
    const r = taDe.get(id);
    if (!r || !Array.isArray(r.p) || !local) return false;
    if (!mismos(r.p, local.providers)) return false;
    return !local.disp_at || (r.at != null && Date.parse(r.at) >= Date.parse(local.disp_at));
  };
  const sig = structuredClone(estado);
  sig.reserva ??= {};

  const desconocidos = [...prod].filter((id) => !sig.titulos[id] && !sig.reserva[id]).sort(porId);
  if (desconocidos.length) throw new ConflictoReconciliacion("hay títulos en Producción que el estado no conoce (no se pueden inventar sus datos)", desconocidos);
  const vetados = [...prod].filter((id) => sig.excluidos_editoriales?.[id] || sig.descartados?.[id]).sort(porId);
  if (vetados.length) throw new ConflictoReconciliacion("hay títulos en Producción que el estado tiene como excluidos o descartados", vetados);

  const pend = sig.carga_pendiente ?? { nuevos: [], disponibilidad: [] };
  const pendNuevos = new Set(pend.nuevos ?? []);

  // 1. Del estado a la reserva: lo que el estado cree cargado y no está.
  const aReserva = {};
  for (const [idTxt, t] of Object.entries(sig.titulos)) {
    const id = Number(idTxt);
    if (prod.has(id)) continue;
    if (!pendNuevos.has(id)) {
      // Un título "viejo" que desapareció de Producción no es algo que esta
      // reconciliación deba decidir: lo borró alguien a mano.
      throw new ConflictoReconciliacion("hay títulos ya cargados antes que no están en Producción", [id]);
    }
    const motivo = motivoDe(id);
    sig.reserva[id] = { ...t, reserva_motivo: motivo, reserva_pos: Infinity };
    delete sig.titulos[id];
    aReserva[motivo] = (aReserva[motivo] ?? 0) + 1;
  }

  // 2. De la reserva al estado: lo que se promovió y sí se cargó.
  const desdeReserva = [];
  for (const id of Object.keys(sig.reserva).map(Number)) {
    if (!prod.has(id)) continue;
    const { reserva_motivo, reserva_pos, ...t } = sig.reserva[id];
    sig.titulos[id] = t;
    delete sig.reserva[id];
    desdeReserva.push(id);
  }

  // 3. Carga confirmada = lo pendiente o promovido que ahora está en Producción.
  const confirmados = [...new Set([...pendNuevos, ...desdeReserva])].filter((id) => prod.has(id)).sort(porId);
  const sinDisponibilidad = confirmados.filter((id) => !conDisp.has(id));
  const dispPend = [...new Set([...(pend.disponibilidad ?? []), ...desdeReserva])]
    .filter((id) => prod.has(id) && !dispCargada(id, sig.titulos[id])).sort(porId);
  // Filas exclusivas del chip: mismo criterio, contra chip_disponibilidad.
  const chipPend = [...new Set(pend.chip ?? [])].filter((id) => !dispCargada(id, sig.chip_disponibilidad?.[id] && { providers: sig.chip_disponibilidad[id].providers, disp_at: sig.chip_disponibilidad[id].at })).sort(porId);
  if (dispPend.length || chipPend.length) {
    sig.carga_pendiente = { nuevos: [], disponibilidad: dispPend, ...(chipPend.length ? { chip: chipPend } : {}), desde: pend.desde ?? ahoraIso };
  } else delete sig.carga_pendiente;

  if (confirmados.length) {
    sig.cargas = [...(sig.cargas ?? []), {
      confirmada_at: ahoraIso, foto_at: foto.at, pendiente_desde: pend.desde ?? null,
      total: confirmados.length, desde_reserva: desdeReserva.length, ids: confirmados,
    }];
  }

  // 4. Metadatos pendientes: sólo de títulos que están en Producción, y sólo
  // mientras la foto no muestre ya esos valores. Una foto sin votos (formato
  // anterior al 2026-12) no prueba nada: siguen pendientes.
  const antesMeta = (sig.metadatos_pendientes_sql ?? []).length;
  // vote_average es numeric(3,1) en roulette_titles (migración 002): Postgres
  // guarda el valor del estado redondeado a un decimal. Se compara contra ESE
  // redondeo, nunca con tolerancia: un valor distinto sigue pendiente.
  const votosCargados = (id) => {
    const r = rtDe.get(id); const t = sig.titulos[id];
    return r?.vc !== undefined && t && r.vc === t.vote_count && mismoNumeric31(r.va, t.vote_average);
  };
  const datosCargados = (id) => {
    const r = rtDe.get(id); const t = sig.titulos[id];
    return votosCargados(id) && r.rn !== undefined && r.rn === t.runtime && r.yr === t.year;
  };
  sig.metadatos_pendientes_sql = (sig.metadatos_pendientes_sql ?? []).filter((id) => prod.has(id) && !votosCargados(id));
  if (sig.datos_pendientes_sql) {
    sig.datos_pendientes_sql = sig.datos_pendientes_sql.filter((id) => prod.has(id) && !datosCargados(id));
    if (!sig.datos_pendientes_sql.length) delete sig.datos_pendientes_sql;
  }

  // 5. Exclusiones aplicadas en Producción (010): se registran para el plan.
  sig.excluidos_produccion = Object.fromEntries(foto.rt.filter((r) => r.excl).map((r) => [r.id, r.excl]));
  sig.produccion_verificada = { at: ahoraIso, foto_at: foto.at, roulette_titles: prod.size, disponibilidad_ar: conDisp.size };

  const resumen = {
    produccion: prod.size,
    titulosAntes: Object.keys(estado.titulos).length,
    titulosDespues: Object.keys(sig.titulos).length,
    aReserva, desdeReserva: desdeReserva.length,
    cargaConfirmada: confirmados.length, sinDisponibilidad: sinDisponibilidad.length,
    cargaPendienteRestante: sig.carga_pendiente ?? null,
    metadatosQuitados: antesMeta - sig.metadatos_pendientes_sql.length,
    metadatosPendientes: sig.metadatos_pendientes_sql.length,
    excluidosProduccion: Object.keys(sig.excluidos_produccion).length,
    reserva: Object.keys(sig.reserva).length,
  };
  return { estado: sig, resumen };
}

/**
 * La cola deja afuera lo que ya está en el pool, en la reserva o excluido.
 * Con reloj (`ahoraMs`) también los DESCARTES: los editoriales (anime,
 * stand-up, especial) siempre, y los demás mientras estén vigentes. Sin eso,
 * repetir una cola ya recorrida volvía a pedir el detalle de lo descartado.
 */
const DESCARTES_PERMANENTES = new Set(["anime", "stand-up", "especial-no-narrativo"]);
export function colaVigente(cola, estado, { ahoraMs = null, ttlDescartesDias = 90 } = {}) {
  const descartado = (id) => {
    if (ahoraMs == null) return false;
    const d = estado.descartados?.[id];
    if (!d) return false;
    if (DESCARTES_PERMANENTES.has(d.motivo)) return true;
    return !!d.at && ahoraMs - Date.parse(d.at) <= ttlDescartesDias * 86_400_000;
  };
  const fuera = (id) => !!estado.titulos[id] || !!estado.reserva?.[id] || !!estado.excluidos_editoriales?.[id] || descartado(id);
  const vigente = cola.filter((c) => !fuera(c.id));
  return { cola: vigente, quitados: cola.length - vigente.length };
}

/** Las cuatro poblaciones que el plan tiene que distinguir, para el informe. */
export function resumenEstado(estado) {
  const contar = (o, f) => Object.values(o ?? {}).reduce((acc, x) => { const k = f(x); acc[k] = (acc[k] ?? 0) + 1; return acc; }, {});
  const ultima = estado.cargas?.at(-1) ?? null;
  return {
    produccionVerificada: estado.produccion_verificada ?? null,
    titulos: Object.keys(estado.titulos).length,
    excluidosEnProduccion: Object.keys(estado.excluidos_produccion ?? {}).length,
    ultimaCarga: ultima ? { confirmada_at: ultima.confirmada_at, total: ultima.total, desde_reserva: ultima.desde_reserva } : null,
    reserva: Object.keys(estado.reserva ?? {}).length,
    reservaPorMotivo: contar(estado.reserva, (t) => t.reserva_motivo ?? "?"),
    excluidosEditoriales: contar(estado.excluidos_editoriales, (x) => x.motivo),
    descartados: contar(estado.descartados, (x) => x.motivo),
    cargaPendiente: estado.carga_pendiente ? { nuevos: estado.carga_pendiente.nuevos?.length ?? 0, disponibilidad: estado.carga_pendiente.disponibilidad?.length ?? 0, chip: estado.carga_pendiente.chip?.length ?? 0 } : null,
    metadatosPendientesSql: (estado.metadatos_pendientes_sql ?? []).length,
    datosPendientesSql: (estado.datos_pendientes_sql ?? []).length,
  };
}
