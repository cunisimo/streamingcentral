// Lógica PURA del mantenimiento incremental de la ruleta: sin red, sin disco.
// La comparten el plan (que no consulta TMDB) y la ejecución.

// --- Qué se descubre --------------------------------------------------------
//
// Las mismas dos familias que el pipeline anterior (build-roulette-pool y
// build-shorts-pool), con los mismos pisos. Cambia CÓMO se recorre:
//
//   antes: 4 (o 3) ordenamientos × 8 páginas por ventana, porque 8 páginas no
//          alcanzaban a cubrir una ventana y se compensaba con varios órdenes.
//          Resultado: hasta 312 páginas, muchas repetidas entre órdenes, y aun
//          así una cobertura truncada (no hay garantía de ver todo).
//   ahora: UN orden estable por ventana y TODAS sus páginas (`total_pages`).
//          Cobertura completa de la ventana con el mínimo de páginas.
//
// El orden es `original_title.asc` porque no cambia de un día a otro: con
// `popularity.desc` el ranking se mueve entre la página 3 y la 4 y un título
// puede saltearse. Los ventanas son chicas (el tope de TMDB es la página 500).
export const FAMILIAS = {
  principal: {
    filtros: { "vote_count.gte": 300, "vote_average.gte": 6.0 },
    ventanas: [
      ["1920-01-01", "1979-12-31"], ["1980-01-01", "1989-12-31"], ["1990-01-01", "1999-12-31"],
      ["2000-01-01", "2009-12-31"], ["2010-01-01", "2019-12-31"], ["2020-01-01", "2029-12-31"],
    ],
    // Proceso anterior: 4 órdenes × hasta 8 páginas por ventana.
    anterior: { ordenes: 4, paginas: 8 },
  },
  cortas: {
    filtros: {
      "vote_count.gte": 50, "vote_average.gte": 6.0,
      "with_runtime.gte": 60, "with_runtime.lte": 100,
    },
    ventanas: [
      ["1920-01-01", "1969-12-31"], ["1970-01-01", "1989-12-31"], ["1990-01-01", "2004-12-31"],
      ["2005-01-01", "2014-12-31"], ["2015-01-01", "2029-12-31"],
    ],
    anterior: { ordenes: 3, paginas: 8 },
    runtime: [60, 100],
  },
};

export const ORDEN_ESTABLE = "original_title.asc";
export const IDIOMA = "es-ES";
export const REGION = "AR";

export function paramsDescubrir(familia, [desde, hasta], pagina) {
  return {
    watch_region: REGION,
    with_watch_monetization_types: "flatrate",
    ...FAMILIAS[familia].filtros,
    "primary_release_date.gte": desde,
    "primary_release_date.lte": hasta,
    sort_by: ORDEN_ESTABLE,
    include_adult: false,
    language: IDIOMA,
    page: pagina,
  };
}

export const claveDescubrir = (fam, v, pagina) => `descubrir:${fam}:${v[0].slice(0, 4)}-${v[1].slice(0, 4)}:${pagina}`;
export const claveDetalle = (id) => `detalle:${id}`;
export const claveDisp = (id) => `disp:${id}`;
export const claveColeccion = (id) => `coleccion:${id}`;
// La reserva y las filas exclusivas del chip navideño usan su PROPIO espacio de
// claves: un `disp:` del pool no responde por la reserva ni al revés.
export const claveDispReserva = (id) => `disp-reserva:${id}`;
export const claveDispChip = (id) => `disp-chip:${id}`;

// --- Del detalle de TMDB a una fila del pool ----------------------------------
// Misma forma que generaban los scripts anteriores, más `release_date` y la
// saga, que vienen en la MISMA respuesta y antes se tiraban (y después se
// pagaba otro detalle completo sólo para leer `belongs_to_collection`).

function normalizarCert(raw) {
  if (!raw) return "desconocido";
  const c = raw.trim().toUpperCase();
  if (["ATP", "G", "AA"].includes(c)) return "todos";
  if (["PG", "+7", "7"].includes(c)) return "guia";
  if (["PG-13", "+13", "13", "12", "+12"].includes(c)) return "adolescentes";
  if (["R", "NC-17", "+16", "16", "+18", "18", "X"].includes(c)) return "adultos";
  return "desconocido";
}

function certificacion(detail) {
  const listas = detail.release_dates?.results ?? [];
  for (const pais of [REGION, "US"]) {
    const entrada = listas.find((r) => r.iso_3166_1 === pais);
    const cert = entrada?.release_dates?.find((d) => d.certification)?.certification;
    if (cert) return { cert, cert_pais: pais, edad: normalizarCert(cert) };
  }
  return { cert: null, cert_pais: null, edad: "desconocido" };
}

const sinAcentos = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Proveedores de la región: suscripción + gratis + con publicidad (como antes). */
export function proveedoresDe(watchProviders) {
  const r = watchProviders?.results?.[REGION] ?? null;
  return [...new Set([...(r?.flatrate ?? []), ...(r?.free ?? []), ...(r?.ads ?? [])].map((p) => p.provider_name))];
}

/**
 * Desglose de un refresco de disponibilidad (reserva, chip) para el informe.
 * Cada par es { tmdb_id, title, antes, despues, existe }; `antes: null` = no
 * había dato anterior. Categorías por título, excluyentes: iguales, ganaron
 * (sólo suman), perdieron (sólo pierden, incluye quedarse sin nada) y
 * cambiaron (suman y pierden). `sinNingunaPlataforma` e `inexistentes` (TMDB
 * respondió 404) se cuentan aparte y se superponen con las anteriores.
 */
export function resumenPlataformas(pares) {
  const r = { consultadas: 0, iguales: 0, ganaron: [], perdieron: [], cambiaron: [], sinNingunaPlataforma: [], inexistentes: [], sinDatoPrevio: 0, sumadas: {}, perdidas: {} };
  const contar = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
  for (const p of [...pares].sort((a, b) => a.tmdb_id - b.tmdb_id)) {
    r.consultadas++;
    if (p.existe === false) r.inexistentes.push(p.tmdb_id);
    if (!p.despues.length) r.sinNingunaPlataforma.push(p.tmdb_id);
    if (p.antes == null) { r.sinDatoPrevio++; continue; }
    const suman = p.despues.filter((x) => !p.antes.includes(x));
    const pierden = p.antes.filter((x) => !p.despues.includes(x));
    suman.forEach((x) => contar(r.sumadas, x)); pierden.forEach((x) => contar(r.perdidas, x));
    const fila = { tmdb_id: p.tmdb_id, title: p.title ?? null, suman, pierden };
    if (!suman.length && !pierden.length) r.iguales++;
    else if (!pierden.length) r.ganaron.push(fila);
    else if (!suman.length) r.perdieron.push(fila);
    else r.cambiaron.push(fila);
  }
  const ordenar = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  r.sumadas = ordenar(r.sumadas); r.perdidas = ordenar(r.perdidas);
  return r;
}

/**
 * Tandas de disponibilidad del pool que el estado puede reconstruir: cada
 * título guarda en `disp_registro` la tanda de su ÚLTIMA consulta, si existía
 * y lo que tenía antes. Un título reconsultado en una tanda posterior cuenta
 * sólo en esa.
 */
export function tandasPool(estado) {
  const n = new Map();
  for (const t of Object.values(estado.titulos ?? {})) {
    const k = t.disp_registro?.tanda;
    if (k) n.set(k, (n.get(k) ?? 0) + 1);
  }
  return [...n].sort(([a], [b]) => a.localeCompare(b)).map(([tanda, titulos]) => ({ tanda, titulos }));
}

/** Desglose de una tanda del pool, sólo desde el estado (sin diario). */
export function informeTandaPool(estado, tanda) {
  return resumenPlataformas(Object.values(estado.titulos ?? {})
    .filter((t) => t.disp_registro?.tanda === tanda)
    .map((t) => ({
      tmdb_id: t.tmdb_id, title: t.title,
      antes: t.disp_registro.anterior ? [...(t.disp_registro.anterior.providers ?? [])] : null,
      despues: [...(t.providers ?? [])],
      existe: t.disp_registro.existe ?? undefined,
    })));
}

/** Sólo suscripción (flatrate): es lo que decide si un título es servible. */
export function flatrateDe(watchProviders) {
  return [...new Set((watchProviders?.results?.[REGION]?.flatrate ?? []).map((p) => p.provider_name))];
}

/**
 * Detalle → fila, o `{ descartado: motivo }`. Los motivos son los mismos
 * filtros de siempre: sin plataforma, sin sinopsis, o (cortas) fuera de rango.
 */
export function construirTitulo(detail, familia, ahoraIso) {
  if (!detail) return { descartado: "no-existe" };
  const providers = proveedoresDe(detail["watch/providers"]);
  // Sólo suscripción: es lo que decide si un título NUEVO se incorpora.
  const providers_flatrate = [...new Set((detail["watch/providers"]?.results?.[REGION]?.flatrate ?? []).map((p) => p.provider_name))];
  if (!providers.length) return { descartado: "sin-plataforma" };
  const overview = (detail.overview ?? "").trim();
  if (!overview) return { descartado: "sin-sinopsis" };
  const rango = FAMILIAS[familia]?.runtime;
  if (rango && (!detail.runtime || detail.runtime < rango[0] || detail.runtime > rango[1])) {
    return { descartado: "duracion-fuera-de-rango" };
  }
  const { cert, cert_pais, edad } = certificacion(detail);
  const generos = (detail.genres ?? []).map((g) => g.name);
  const infantil = generos.some((g) => ["animacion", "familia"].includes(sinAcentos(g)));
  const col = detail.belongs_to_collection ?? null;
  return {
    titulo: {
      tmdb_id: detail.id,
      media_type: "movie",
      title: detail.title,
      original_title: detail.original_title,
      year: detail.release_date ? Number(detail.release_date.slice(0, 4)) : null,
      release_date: detail.release_date || null,
      overview,
      genres: generos,
      runtime: detail.runtime ?? null,
      original_language: detail.original_language ?? null,
      en_espanol: (detail.original_language ?? "") === "es",
      certificacion: cert,
      certificacion_pais: cert_pais,
      edad,
      apto_chicos: infantil && ["todos", "guia"].includes(edad),
      vote_count: detail.vote_count ?? 0,
      vote_average: detail.vote_average ?? null,
      popularity: detail.popularity ?? null,
      providers,
      providers_flatrate,
      con_texto: false,
      familia,
      meta_at: ahoraIso,
      disp_at: ahoraIso,
      coleccion: col ? { id: col.id, name: col.name } : null,
      es_secuela: col ? null : false,
      coleccion_at: col ? null : ahoraIso,
    },
  };
}

// --- Sagas ------------------------------------------------------------------

/**
 * ¿Es secuela un título NUEVO de una saga ya procesada? Sin consultar TMDB
 * cuando alcanza con lo que ya se sabe. Devuelve `true`/`false`, o `null` si
 * hace falta pedir la colección.
 *
 * Con las partes completas (saga pedida por este pipeline) la respuesta es
 * exacta. Con una saga heredada del pipeline anterior sólo se conoce cuál
 * miembro del pool era la primera de TODA la colección; alcanza para cualquier
 * título posterior. Un empate de año es ambiguo y se consulta.
 */
export function esSecuelaInferida(saga, titulo) {
  if (!saga) return null;
  if (saga.partes?.length) {
    const partes = [...saga.partes];
    if (!partes.some((p) => p.id === titulo.tmdb_id)) partes.push({ id: titulo.tmdb_id, fecha: titulo.release_date ?? `${titulo.year}-12-31` });
    const conFecha = partes.filter((p) => p.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha));
    return conFecha.length ? conFecha[0].id !== titulo.tmdb_id : null;
  }
  if (titulo.year == null) return null;
  if (saga.primera?.year != null && titulo.year > saga.primera.year) return true;
  // Sin primera en el pool: la primera es anterior a todos los miembros
  // conocidos, que son secuelas. Un título posterior a alguno también lo es.
  const masViejo = Math.min(...(saga.miembros ?? []).filter((m) => m.year != null).map((m) => m.year));
  if (!saga.primera && Number.isFinite(masViejo) && titulo.year > masViejo) return true;
  return null;
}

/** De la respuesta de `/collection/{id}` a la saga que se guarda. */
export function sagaDeColeccion(col, ahoraIso) {
  return {
    name: col?.name ?? null,
    partes: (col?.parts ?? []).filter((p) => p.release_date).map((p) => ({ id: p.id, fecha: p.release_date })),
    at: ahoraIso,
  };
}

// --- Vencimientos ---------------------------------------------------------------

const DIA_MS = 86_400_000;

export function dispVencida(titulo, ahoraMs, ttlDias) {
  if (!titulo.disp_at) return true;
  return ahoraMs - Date.parse(titulo.disp_at) > ttlDias * DIA_MS;
}

/**
 * Reserva con disponibilidad vencida, lo más viejo primero (si el presupuesto
 * corta, corta en lo más fresco). La fase del pool NO la mira: hasta diciembre
 * de 2026 la reserva no se refrescaba nunca y se promovía (y se mandaba a
 * Claude) con la disponibilidad con la que se enriqueció.
 */
export function reservaARefrescar(estado, cfg) {
  return Object.values(estado.reserva ?? {})
    .filter((t) => dispVencida(t, cfg.ahoraMs, cfg.ttlDispDias))
    .sort((a, b) => (a.disp_at ?? "").localeCompare(b.disp_at ?? "") || a.tmdb_id - b.tmdb_id)
    .slice(0, cfg.maxReserva ?? Infinity);
}

/**
 * Ids exclusivos del chip a refrescar (salen de la foto de Producción): sólo
 * los que no tienen disponibilidad fresca. Terminada una corrida el diario se
 * borra; sin este filtro, repetir el comando volvía a consultar todo.
 */
export function chipARefrescar(estado, cfg) {
  const hecho = estado.chip_disponibilidad ?? {};
  return [...new Set(cfg.chipIds ?? [])]
    .filter((id) => dispVencida({ disp_at: hecho[id]?.at }, cfg.ahoraMs, cfg.ttlDispDias))
    .sort((a, b) => a - b).slice(0, cfg.maxChip ?? Infinity);
}

/** Datos que faltan de verdad: los que el detalle traería y la fila no tiene. */
export function faltanDatos(t) {
  return t.runtime == null || !t.overview || t.year == null;
}

export function descarteVigente(d, ahoraMs, ttlDias) {
  return !!d?.at && ahoraMs - Date.parse(d.at) <= ttlDias * DIA_MS;
}

// --- Costo del proceso anterior -------------------------------------------------
//
// Modelo de lo que hacían los cinco scripts anteriores en UNA corrida completa
// sobre este mismo pool. Es un PISO: cuenta sólo los pedidos exitosos y supone
// que cada candidato se encontraba una vez (no cuenta los 429 que se
// reintentaban sin registrarlos).
export function costoProcesoAnterior(estado) {
  const titulos = Object.values(estado.titulos);
  const enVentana = (t, [d, h]) => t.year != null && t.year >= Number(d.slice(0, 4)) && t.year <= Number(h.slice(0, 4));
  const paginas = (n) => Math.max(1, Math.ceil(n / 20));

  const cumplePrincipal = (t) => t.vote_count >= 300 && t.vote_average >= 6.0;
  const cumpleCortas = (t) => t.vote_count >= 50 && t.vote_average >= 6.0 && t.runtime >= 60 && t.runtime <= 100;

  let descubrir = 0;
  let detallePrincipal = 0;
  for (const v of FAMILIAS.principal.ventanas) {
    const n = titulos.filter((t) => cumplePrincipal(t) && enVentana(t, v)).length;
    descubrir += FAMILIAS.principal.anterior.ordenes * Math.min(FAMILIAS.principal.anterior.paginas, paginas(n));
    // Cada candidato único recibía un detalle completo, existiera o no.
    detallePrincipal += Math.min(n, FAMILIAS.principal.anterior.ordenes * FAMILIAS.principal.anterior.paginas * 20);
  }
  let detalleCortas = 0;
  for (const v of FAMILIAS.cortas.ventanas) {
    const n = titulos.filter((t) => cumpleCortas(t) && enVentana(t, v)).length;
    descubrir += FAMILIAS.cortas.anterior.ordenes * Math.min(FAMILIAS.cortas.anterior.paginas, paginas(n));
    // Sólo las que no estaban en el pool principal.
    detalleCortas += titulos.filter((t) => cumpleCortas(t) && !cumplePrincipal(t) && enVentana(t, v)).length;
  }
  const conTexto = titulos.filter((t) => t.con_texto).length;
  const sagas = new Set(titulos.filter((t) => t.coleccion?.id).map((t) => t.coleccion.id)).size;
  const porOperacion = {
    descubrir,
    detalle: detallePrincipal + detalleCortas,
    "detalle-solo-para-saga": conTexto,
    coleccion: sagas,
  };
  return { porOperacion, total: Object.values(porOperacion).reduce((a, b) => a + b, 0) };
}

// --- Plan -------------------------------------------------------------------------

/**
 * Qué haría una corrida, sin consultar TMDB ni escribir nada.
 *
 * `diario` es lo ya hecho en una corrida anterior interrumpida: lo que está ahí
 * no se vuelve a pedir. Si el descubrimiento ya se hizo (en el diario), los
 * títulos nuevos son EXACTOS; si no, sólo se puede estimar cuántas páginas de
 * descubrimiento hacen falta, y los nuevos se conocen después de esa fase.
 */
export function planificar(estado, diario, cfg) {
  const { ahoraMs, ttlDispDias, ttlDescartesDias, fases, maxDisponibilidad = Infinity } = cfg;
  const titulos = Object.values(estado.titulos);
  const enVentana = (t, [d, h]) => t.year != null && t.year >= Number(d.slice(0, 4)) && t.year <= Number(h.slice(0, 4));

  // 1. Descubrimiento: páginas ya hechas y páginas que faltan.
  const desc = { paginasHechas: 0, paginasPrevistas: 0, exacto: true, candidatos: new Map() };
  if (fases.descubrir) {
    for (const [fam, f] of Object.entries(FAMILIAS)) {
      for (const v of f.ventanas) {
        const p1 = diario.get(claveDescubrir(fam, v, 1));
        let total;
        if (p1) total = p1.total_pages;
        else {
          // Sin la página 1 no se sabe el total: se estima con lo que el pool
          // ya tiene en esa ventana, más un 10% y una página de margen.
          const cumple = fam === "principal"
            ? (t) => t.vote_count >= 300 && t.vote_average >= 6.0
            : (t) => t.vote_count >= 50 && t.vote_average >= 6.0 && t.runtime >= 60 && t.runtime <= 100;
          const n = titulos.filter((t) => cumple(t) && enVentana(t, v)).length;
          total = Math.ceil((n * 1.1) / 20) + 1;
          desc.exacto = false;
        }
        for (let p = 1; p <= total; p++) {
          const r = diario.get(claveDescubrir(fam, v, p));
          if (r) {
            desc.paginasHechas++;
            for (const it of r.items) if (!desc.candidatos.has(it.id)) desc.candidatos.set(it.id, fam);
          } else desc.paginasPrevistas++;
        }
      }
    }
  } else if (estado.descubrimiento?.candidatos) {
    for (const [id, c] of Object.entries(estado.descubrimiento.candidatos)) desc.candidatos.set(Number(id), c.fams[0]);
  } else desc.exacto = false;

  // 2. Nuevos: candidatos que no están en el pool ni descartados vigentes.
  const nuevos = [];
  let descartesReusados = 0;
  for (const [id, fam] of desc.candidatos) {
    if (estado.titulos[id]) continue;
    if (descarteVigente(estado.descartados[id], ahoraMs, ttlDescartesDias)) { descartesReusados++; continue; }
    nuevos.push({ id, fam });
  }
  const detalleHechos = nuevos.filter((n) => diario.has(claveDetalle(n.id))).length;
  const faltantes = titulos.filter(faltanDatos);

  // 3. Disponibilidad vencida de los que ya están.
  const vencidas = titulos.filter((t) => dispVencida(t, ahoraMs, ttlDispDias));
  const vigentes = titulos.length - vencidas.length;
  const dispObjetivo = fases.disponibilidad ? vencidas.slice(0, maxDisponibilidad) : [];
  const dispHechas = dispObjetivo.filter((t) => diario.has(claveDisp(t.tmdb_id))).length;

  // 3b. Reserva y chip: cada una con su propio espacio de claves en el diario.
  const resObj = fases.reserva ? reservaARefrescar(estado, cfg) : [];
  const resHechas = resObj.filter((t) => diario.has(claveDispReserva(t.tmdb_id))).length;
  const chipObj = fases.chip ? chipARefrescar(estado, cfg) : [];
  const chipHechas = chipObj.filter((id) => diario.has(claveDispChip(id))).length;

  // 4. Sagas: las de los nuevos se conocen recién con su detalle. Estimación
  // con la proporción que tiene hoy el pool.
  const conSaga = titulos.filter((t) => t.coleccion?.id);
  const sagasConocidas = Object.keys(estado.sagas).length;
  const tasaSaga = titulos.length ? conSaga.length / titulos.length : 0;
  const tasaSagaNueva = conSaga.length ? sagasConocidas / conSaga.length : 0;

  // Con cola, el detalle se corta al llenar el objetivo: se estima con la
  // simulación guardada en la cola (p90), no con todos los candidatos nuevos.
  const sel = cfg.seleccion;
  // Pendiente REAL: reconstruido del diario (`sel.pendientes`, ver
  // estimarPendientes). Sin eso, la estimación inicial de la cola.
  const detalleCola = sel ? (sel.pendientes ? sel.pendientes.p90 : Math.min(sel.cola.length, sel.estimacion?.p90 ?? sel.cola.length)) : null;
  const sagasSinResolver = new Set(titulos.filter((t) => t.coleccion?.id && t.es_secuela == null && !estado.sagas?.[t.coleccion.id]).map((t) => t.coleccion.id)).size;
  const llamadas = {
    descubrir: desc.paginasPrevistas,
    detalle: fases.enriquecer ? (sel ? (sel.pendientes ? detalleCola : Math.max(0, detalleCola - detalleHechos)) : nuevos.length - detalleHechos) + faltantes.length : 0,
    disponibilidad: dispObjetivo.length - dispHechas,
    ...(fases.reserva ? { "disponibilidad-reserva": resObj.length - resHechas } : {}),
    ...(fases.chip ? { "disponibilidad-chip": chipObj.length - chipHechas } : {}),
    // Colecciones: las sagas que YA están sin resolver (exacto) más una
    // estimación sólo para los detalles que todavía faltan. Con la selección
    // cerrada (0 detalles pendientes) el número es exacto; antes se aplicaba
    // una tasa sobre el objetivo entero y daba 118 con todo resuelto.
    coleccion: fases.enriquecer
      ? sagasSinResolver + Math.ceil((sel ? (sel.pendientes ? detalleCola : sel.cuotas.total) : nuevos.length) * tasaSaga * tasaSagaNueva)
      : 0,
  };
  const total = Object.values(llamadas).reduce((a, b) => a + b, 0);
  const anterior = costoProcesoAnterior(estado);

  return {
    actuales: titulos.length,
    conTexto: titulos.filter((t) => t.con_texto).length,
    candidatos: { conocidos: desc.candidatos.size, descubrimientoCompleto: desc.exacto && desc.paginasPrevistas === 0 },
    nuevos: { cantidad: nuevos.length, exacto: desc.exacto && desc.paginasPrevistas === 0, yaEnriquecidos: detalleHechos },
    datosFaltantes: faltantes.length,
    disponibilidad: { vencidas: vencidas.length, vigentes, objetivo: dispObjetivo.length, yaHechas: dispHechas, ttlDias: ttlDispDias },
    reserva: { total: Object.keys(estado.reserva ?? {}).length, objetivo: resObj.length, yaHechas: resHechas },
    chip: { objetivo: chipObj.length, yaHechas: chipHechas },
    reutilizados: {
      metadatos: titulos.length - faltantes.length,
      disponibilidadVigente: vigentes,
      sagasConocidas,
      titulosConSagaResuelta: titulos.filter((t) => t.coleccion !== undefined).length,
      descartesVigentes: descartesReusados,
      operacionesEnDiario: diario.size,
    },
    llamadas: { porOperacion: llamadas, total, coleccionEsEstimada: fases.enriquecer },
    anterior,
    evitadas: anterior.total - total,
  };
}

// --- Fecha y progreso ---------------------------------------------------------------

/**
 * Día ARGENTINO de un instante, `YYYY-MM-DD`. Los informes y archivos de una
 * corrida se nombran con esto: con la fecha UTC, a partir de las 21:00 locales
 * ya dice "mañana" (pasó en la primera corrida real: 21:01 → 2026-10-07).
 */
/** Fecha y hora argentinas para nombrar informes: dos corridas del mismo día no se pisan. */
export function selloAR(ms) {
  const hora = new Date(ms).toLocaleTimeString("en-GB", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${fechaAR(ms)}-${hora.replace(":", "")}`;
}

/**
 * Sello con SEGUNDOS para los archivos que no se pueden pisar (SQL y respaldo
 * del pool). Con el día solo, dos tandas del mismo día escribían el mismo
 * `carga-ruleta-incremental-<fecha>-1.sql` y la segunda borraba la primera.
 */
export function selloArchivoAR(ms) {
  const hora = new Date(ms).toLocaleTimeString("en-GB", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  return `${fechaAR(ms)}-${hora.replaceAll(":", "")}`;
}

export function fechaAR(ms) {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
}

/**
 * Progreso reconstruido SÓLO desde el diario. Es lo que hay que mostrar cuando
 * una corrida se corta: el estado no se tocó, pero lo hecho está anotado.
 * `diario` es el Map clave → resultado.
 */
export function progresoDesdeDiario(diario, estado, cfg) {
  const out = {};
  if (cfg.fases.descubrir) {
    const ventanas = [];
    const candidatos = new Set();
    let paginasHechas = 0;
    let pendientes = 0;
    let sinEmpezar = 0;
    for (const [fam, f] of Object.entries(FAMILIAS)) {
      for (const v of f.ventanas) {
        const p1 = diario.get(claveDescubrir(fam, v, 1));
        const prefijo = claveDescubrir(fam, v, "");
        let hechas = 0;
        for (const [k, r] of diario) {
          if (!k.startsWith(prefijo)) continue;
          hechas++;
          for (const it of r.items ?? []) candidatos.add(it.id);
        }
        const total = p1?.total_pages ?? null;
        if (total == null && hechas === 0) sinEmpezar++;
        if (total != null) pendientes += Math.max(0, total - hechas);
        paginasHechas += hechas;
        ventanas.push({ familia: fam, ventana: `${v[0].slice(0, 4)}-${v[1].slice(0, 4)}`, hechas, total });
      }
    }
    out.descubrir = {
      paginasHechas,
      paginasPendientesConocidas: pendientes,
      ventanasSinEmpezar: sinEmpezar,
      candidatos: candidatos.size,
      nuevos: [...candidatos].filter((id) => !estado.titulos[id]).length,
      ventanas,
    };
  }
  const contar = (pref) => [...diario.keys()].filter((k) => k.startsWith(pref)).length;
  if (cfg.fases.enriquecer) {
    const detalles = [...diario].filter(([k]) => k.startsWith("detalle:"));
    out.enriquecer = {
      detallesHechos: detalles.length,
      descartados: detalles.filter(([, r]) => r?.descartado).length,
      coleccionesHechas: contar("coleccion:"),
    };
  }
  if (cfg.fases.disponibilidad) {
    const objetivo = Math.min(
      Object.values(estado.titulos).filter((t) => dispVencida(t, cfg.ahoraMs, cfg.ttlDispDias)).length,
      cfg.maxDisponibilidad ?? Infinity,
    );
    out.disponibilidad = { hechas: contar("disp:"), objetivo };
  }
  if (cfg.fases.reserva) out.reserva = { hechas: contar("disp-reserva:"), objetivo: reservaARefrescar(estado, cfg).length };
  if (cfg.fases.chip) out.chip = { hechas: contar("disp-chip:"), objetivo: chipARefrescar(estado, cfg).length };
  return out;
}
