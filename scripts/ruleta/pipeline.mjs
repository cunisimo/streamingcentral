// Ejecución de una corrida de mantenimiento de la ruleta.
//
// Tres fases, en este orden, cada una saltable:
//   descubrir      → páginas de discover (todas las de cada ventana, un orden)
//   enriquecer     → detalle SOLO de títulos nuevos o con datos faltantes, y
//                    colección SOLO de sagas que no se conocían
//   disponibilidad → `/watch/providers` SOLO de títulos con disponibilidad
//                    vencida (más vieja que el TTL)
//   reserva        → lo mismo para la RESERVA (se pide explícitamente). Corre
//                    ANTES de enriquecer: así la selección promueve con datos
//                    de hoy y no con los de cuando se enriqueció.
//   chip           → lo mismo para las filas de title_availability que son
//                    SÓLO del chip "Mágica Navidad" (ids de la foto).
//
// Cada operación terminada se anota en el diario antes de pasar a la otra. Si
// algo corta la corrida (presupuesto, Ctrl+C, un fallo), NO se toca el estado:
// se devuelve `completo: false` y la próxima corrida retoma desde el diario.
// Sólo una corrida sin pendientes ni fallos produce el estado nuevo.

import { PresupuestoAgotado, FalloTmdb, Detenido429, OperacionProhibida } from "./cliente-tmdb.mjs";
import {
  FAMILIAS, IDIOMA, paramsDescubrir, claveDescubrir, claveDetalle, claveDisp, claveColeccion,
  claveDispReserva, claveDispChip, construirTitulo, proveedoresDe, flatrateDe, esSecuelaInferida,
  sagaDeColeccion, dispVencida, faltanDatos, descarteVigente, progresoDesdeDiario,
  reservaARefrescar, chipARefrescar, resumenPlataformas, informeTandaPool,
} from "./nucleo.mjs";
import { llenarObjetivo, FIN_DE_DATOS, motivoNoServible, decadaDe } from "./seleccion.mjs";
import { colaVigente } from "./reconciliar.mjs";

/** Una consulta de la cola falló: se corta en vez de decidir sin el dato. */
export class FalloEnCola extends Error {
  constructor(id) { super(`falló el detalle de ${id}`); this.name = "FalloEnCola"; }
}

export class Interrumpido extends Error {
  constructor() { super("interrumpido"); this.name = "Interrumpido"; }
}

/**
 * @param {object} p
 * @param {object} p.estado       estado actual (no se modifica)
 * @param {object} p.diario       diario de operaciones (persistente o en memoria)
 * @param {object} p.cliente      cliente de TMDB (cliente-tmdb.mjs)
 * @param {object} p.cfg          { fases, ttlDispDias, ttlDescartesDias, maxDisponibilidad, ahoraMs }
 * @param {() => boolean} [p.detener]  true si hay que cortar (Ctrl+C)
 */
export async function ejecutar({ estado, diario, cliente, cfg, detener = () => false, log = () => {} }) {
  const ahoraIso = new Date(cfg.ahoraMs).toISOString();
  const fallos = [];
  let corte = null;
  const progreso = {};

  // Una operación: si ya está en el diario no se pide. Devuelve el resultado
  // anotado, o `undefined` si falló (queda pendiente para la próxima corrida).
  async function operacion(clave, hacer) {
    if (diario.tiene(clave)) return diario.leer(clave);
    if (detener()) throw new Interrumpido();
    try {
      const r = await hacer();
      diario.anotar(clave, r);
      return r;
    } catch (e) {
      if (e instanceof PresupuestoAgotado || e instanceof Interrumpido || e instanceof Detenido429 || e instanceof OperacionProhibida) throw e;
      if (e instanceof FalloTmdb) { fallos.push({ clave, error: e.message }); return undefined; }
      throw e;
    }
  }

  const titulos = estado.titulos;
  // id → { familia, fams, wp, wc, vc, va, pop }. `familia` es la primera que lo
  // encontró (principal se recorre antes y no tiene filtro de duración); `fams`
  // y las ventanas (wp = principal, wc = cortas) son lo que usa la selección.
  const candidatos = new Map();
  let sagasNuevas = {};

  try {
    // ── 1. Descubrir ──────────────────────────────────────────────────────
    if (cfg.fases.descubrir) {
      let hechas = 0;
      for (const [fam, f] of Object.entries(FAMILIAS)) {
        for (const v of f.ventanas) {
          let total = 1;
          for (let pagina = 1; pagina <= total; pagina++) {
            const r = await operacion(claveDescubrir(fam, v, pagina), async () => {
              const data = await cliente.pedir("descubrir", "/discover/movie", paramsDescubrir(fam, v, pagina));
              return {
                total_pages: Math.min(data?.total_pages ?? 1, 500),
                items: (data?.results ?? []).map((x) => ({ id: x.id, vc: x.vote_count, va: x.vote_average, pop: x.popularity })),
              };
            });
            if (!r) break; // falló esta página: el resto de la ventana queda pendiente
            hechas++;
            total = r.total_pages;
            const ventana = `${v[0].slice(0, 4)}-${v[1].slice(0, 4)}`;
            for (const it of r.items) acumularCandidato(candidatos, fam, ventana, it);
          }
        }
      }
      progreso.descubrir = { paginas: hechas, candidatos: candidatos.size };
      log(`descubrir: ${hechas} páginas, ${candidatos.size} candidatos`);
    } else if (estado.descubrimiento?.candidatos) {
      // Descubrimiento de una corrida anterior: se reutiliza sin pedir nada.
      for (const [id, c] of Object.entries(estado.descubrimiento.candidatos)) {
        candidatos.set(Number(id), { ...c, id: Number(id), familia: c.fams[0], reutilizado: true });
      }
      progreso.descubrir = { reutilizado: estado.descubrimiento.at, candidatos: candidatos.size };
    }

    // ── 1b. Reserva ───────────────────────────────────────────────────────
    // Misma consulta que el pool, con su propio espacio de claves en el
    // diario. Va antes de enriquecer: la selección usa la reserva YA refrescada.
    const dispReserva = {};
    if (cfg.fases.reserva) {
      const objetivo = reservaARefrescar(estado, cfg);
      for (const t of objetivo) {
        const r = await operacion(claveDispReserva(t.tmdb_id), async () => {
          const wp = await cliente.pedir("disponibilidad-reserva", `/movie/${t.tmdb_id}/watch/providers`);
          return { providers: wp ? proveedoresDe(wp) : [], providers_flatrate: wp ? flatrateDe(wp) : [], at: ahoraIso, existe: !!wp };
        });
        if (r) dispReserva[t.tmdb_id] = r;
      }
      progreso.reserva = { objetivo: objetivo.length, hechas: Object.keys(dispReserva).length };
      log(`reserva: ${Object.keys(dispReserva).length}/${objetivo.length}`);
    }
    const reservaActual = Object.fromEntries(Object.entries(estado.reserva ?? {}).map(([id, t]) => [id, dispReserva[id] ? { ...t, ...dispReserva[id], disp_at: dispReserva[id].at } : t]));

    // ── 2. Enriquecer ─────────────────────────────────────────────────────
    const nuevos = [];
    const reservaNueva = [];
    const descartados = {};
    let descartesReusados = 0;
    let seleccion = null;
    if (cfg.fases.enriquecer) {
      const detalle = (id, familia) => operacion(claveDetalle(id), async () => {
        const d = await cliente.pedir("detalle", `/movie/${id}`, {
          language: IDIOMA, append_to_response: "release_dates,watch/providers",
        });
        return construirTitulo(d, familia, ahoraIso);
      });
      const faltantes = Object.values(titulos).filter(faltanDatos).map((t) => ({ id: t.tmdb_id, familia: t.familia ?? "principal", existente: true }));
      let objetivo = [];

      const reservaPromovible = Object.values(reservaActual).filter((t) => !dispVencida(t, cfg.ahoraMs, cfg.ttlDispDias));
      const reservaVencida = Object.keys(reservaActual).length - reservaPromovible.length;
      if (cfg.seleccion?.soloReserva) {
        // Enriquecimiento DIRIGIDO (ampliacion.mjs → colaDirigida): se consulta
        // TODA la cola dada y lo servible queda en la RESERVA. Nada pasa al pool
        // ni a carga_pendiente, y la reserva previa no se promueve: la selección
        // final se decide después, con los textos.
        const familiaDe = (id) => candidatos.get(id)?.familia ?? "principal";
        const { cola } = colaVigente(cfg.seleccion.cola, estado, { ahoraMs: cfg.ahoraMs, ttlDescartesDias: cfg.ttlDescartesDias });
        const cont = { cortas: 0, decadas: {} };
        let consultas = 0;
        for (const c of cola) {
          if (cfg.sinNuevosDetalles && !diario.tiene(claveDetalle(c.id))) break;
          const r = await detalle(c.id, familiaDe(c.id));
          if (!r) throw new FalloEnCola(c.id);
          consultas++;
          if (r.descartado) { descartados[c.id] = { motivo: r.descartado, at: ahoraIso }; continue; }
          const motivo = motivoNoServible(r.titulo, { excluidos: cfg.seleccion.excluidos ?? null });
          if (motivo) { descartados[c.id] = { motivo, at: ahoraIso }; continue; }
          if (r.titulo.runtime <= 90) cont.cortas++;
          const d = decadaDe(r.titulo.year); cont.decadas[d] = (cont.decadas[d] ?? 0) + 1;
          reservaNueva.push({ ...r.titulo, _pos: c.pos, _motivo: cfg.seleccion.motivo ?? "ampliacion-dirigida" });
        }
        seleccion = { soloReserva: true, consultas, cont, cuotas: { total: cola.length }, completo: consultas === cola.length };
      } else if (cfg.seleccion) {
        // Con COLA (el modo normal): se recorre en orden hasta llenar el
        // objetivo de títulos SERVIBLES; lo que sirve pero no entra va a reserva.
        const familiaDe = (id) => candidatos.get(id)?.familia ?? "principal";
        // Defensa: aunque la cola venga vieja, nada del pool, la reserva o los
        // excluidos se vuelve a proponer como nuevo.
        const { cola } = colaVigente(cfg.seleccion.cola, estado, { ahoraMs: cfg.ahoraMs, ttlDescartesDias: cfg.ttlDescartesDias });
        seleccion = await llenarObjetivo(cola, cfg.seleccion.cuotas, async (c) => {
          // --sin-nuevos-detalles: sólo lo que ya está en el diario. Lo demás
          // termina el recorrido (y el cliente además prohíbe "detalle").
          if (cfg.sinNuevosDetalles && !diario.tiene(claveDetalle(c.id))) return FIN_DE_DATOS;
          const r = await detalle(c.id, familiaDe(c.id));
          if (!r) throw new FalloEnCola(c.id); // falló la consulta: no se decide a ciegas
          if (r.descartado) { descartados[c.id] = { motivo: r.descartado, at: ahoraIso }; return null; }
          return r.titulo;
        }, {
          // Reglas editoriales (anime, stand-up, lista versionada) y la reserva
          // previa, para que el último recurso nunca promueva un excluido.
          excluidos: cfg.seleccion.excluidos ?? null,
          // Sólo reserva con disponibilidad VIGENTE: lo que no se refrescó
          // (fase `reserva`) no se promueve con el dato de cuando se enriqueció.
          reservaInicial: reservaPromovible.map((t) => ({ ...t, _pos: t.reserva_pos ?? Infinity })),
        });
        for (const d of seleccion.descartes) descartados[d.id] ??= { motivo: d.motivo, at: ahoraIso };
        for (const t of seleccion.aceptados) nuevos.push({ ...t, _existente: false });
        for (const t of seleccion.reserva) reservaNueva.push(t);
      } else {
        for (const [id, c] of candidatos) {
          if (titulos[id]) continue;
          if (descarteVigente(estado.descartados[id], cfg.ahoraMs, cfg.ttlDescartesDias)) { descartesReusados++; continue; }
          objetivo.push({ id, familia: c.familia });
        }
        for (const o of objetivo) {
          const r = await detalle(o.id, o.familia);
          if (!r) continue;
          if (r.descartado) descartados[o.id] = { motivo: r.descartado, at: ahoraIso };
          else nuevos.push({ ...r.titulo, _existente: false });
        }
      }
      for (const o of faltantes) {
        const r = await detalle(o.id, o.familia);
        if (r?.titulo) nuevos.push({ ...r.titulo, _existente: true });
      }

      // Sagas de los nuevos: primero lo que ya se sabe; colección sólo si no alcanza.
      // En el modo dirigido las sagas de lo que va a la reserva también se
      // resuelven: la clasificación de contexto las necesita.
      for (const t of seleccion?.soloReserva ? [...nuevos, ...reservaNueva] : nuevos) {
        if (!t.coleccion) continue;
        const cid = t.coleccion.id;
        let saga = sagasNuevas[cid] ?? estado.sagas[cid];
        let sec = esSecuelaInferida(saga, t);
        if (sec === null) {
          const col = await operacion(claveColeccion(cid), async () =>
            sagaDeColeccion(await cliente.pedir("coleccion", `/collection/${cid}`, { language: IDIOMA }), ahoraIso));
          if (!col) continue;
          saga = sagasNuevas[cid] = { ...(estado.sagas[cid] ?? {}), ...col };
          sec = esSecuelaInferida(saga, t) ?? false;
        }
        t.es_secuela = sec;
        t.coleccion_at = ahoraIso;
      }
      progreso.enriquecer = {
        objetivo: seleccion ? seleccion.cuotas.total : objetivo.length, faltantes: faltantes.length,
        incorporados: nuevos.filter((t) => !t._existente).length, reserva: reservaNueva.length,
        descartados: Object.keys(descartados).length, descartesReusados, sagasConsultadas: Object.keys(sagasNuevas).length,
        ...(seleccion ? { consultasDeCola: seleccion.consultas, cortas: seleccion.cont.cortas, decadas: seleccion.cont.decadas, completo: seleccion.completo, reservaVencida } : {}),
      };
      log(`enriquecer: ${progreso.enriquecer.incorporados} nuevos, ${progreso.enriquecer.descartados} descartados`);
    }

    // ── 3. Disponibilidad ─────────────────────────────────────────────────
    const disp = {};
    if (cfg.fases.disponibilidad) {
      const vencidas = Object.values(titulos)
        .filter((t) => dispVencida(t, cfg.ahoraMs, cfg.ttlDispDias))
        // Lo más viejo primero: si el presupuesto corta, cortó en lo más fresco.
        .sort((a, b) => (a.disp_at ?? "").localeCompare(b.disp_at ?? "") || a.tmdb_id - b.tmdb_id)
        .slice(0, cfg.maxDisponibilidad ?? Infinity);
      for (const t of vencidas) {
        const r = await operacion(claveDisp(t.tmdb_id), async () => {
          const wp = await cliente.pedir("disponibilidad", `/movie/${t.tmdb_id}/watch/providers`);
          return { providers: wp ? proveedoresDe(wp) : [], at: ahoraIso, existe: !!wp };
        });
        if (r) disp[t.tmdb_id] = r;
      }
      progreso.disponibilidad = { objetivo: vencidas.length, hechas: Object.keys(disp).length };
      log(`disponibilidad: ${Object.keys(disp).length}/${vencidas.length}`);
    }

    // ── 4. Chip "Mágica Navidad" ──────────────────────────────────────────
    // Filas de title_availability que no son de la ruleta. Mismo cliente,
    // presupuesto, ritmo, 429 y diario; claves propias.
    const dispChip = {};
    if (cfg.fases.chip) {
      const ids = chipARefrescar(estado, cfg);
      for (const id of ids) {
        const r = await operacion(claveDispChip(id), async () => {
          const wp = await cliente.pedir("disponibilidad-chip", `/movie/${id}/watch/providers`);
          return { providers: wp ? proveedoresDe(wp) : [], at: ahoraIso, existe: !!wp };
        });
        if (r) dispChip[id] = r;
      }
      progreso.chip = { objetivo: ids.length, hechas: Object.keys(dispChip).length };
      log(`chip: ${Object.keys(dispChip).length}/${ids.length}`);
    }

    if (fallos.length) return { completo: false, motivo: "fallos", fallos, progreso: progresoDesdeDiario(diario.entradas(), estado, cfg) };
    return {
      completo: true, fallos, progreso,
      ...fusionar(estado, { candidatos, nuevos, reservaNueva, descartados, disp, dispReserva, dispChip, sagasNuevas, ahoraIso, cfg }),
    };
  } catch (e) {
    if (e instanceof PresupuestoAgotado) corte = "presupuesto";
    else if (e instanceof Interrumpido) corte = "interrumpido";
    else if (e instanceof Detenido429) { corte = "429"; fallos.push({ clave: "429", error: e.message }); }
    else if (e instanceof OperacionProhibida) { corte = `${e.op}-prohibido`; fallos.push({ clave: e.op, error: e.message }); }
    // La cola es ordenada: saltear un título que falló cambiaría qué entra.
    // Se corta y la próxima corrida lo reintenta en su lugar.
    else if (e instanceof FalloEnCola) corte = "fallos";
    else throw e;
    // El progreso en memoria se arma al final de cada fase, así que una fase
    // cortada a la mitad no lo tiene: se reconstruye del diario, que es lo real.
    return { completo: false, motivo: corte, fallos, progreso: progresoDesdeDiario(diario.entradas(), estado, cfg) };
  }
}

/**
 * Estado nuevo + diferencias. Pura: no toca `estado`.
 * Los textos editoriales no viven en el estado (están en copy-ruleta.json y en
 * la base): ninguna fusión puede tocarlos. `con_texto` se conserva tal cual.
 */
/** Suma un ítem de discover al inventario de candidatos de la corrida. */
export function acumularCandidato(candidatos, fam, ventana, it) {
  const c = candidatos.get(it.id) ?? { id: it.id, familia: fam, fams: [], wp: null, wc: null, vc: it.vc, va: it.va, pop: it.pop };
  if (!c.fams.includes(fam)) c.fams.push(fam);
  if (fam === "principal") c.wp = ventana; else c.wc = ventana;
  candidatos.set(it.id, c);
}

export function fusionar(estado, { candidatos, nuevos, reservaNueva = [], descartados, disp, dispReserva = {}, dispChip = {}, sagasNuevas, ahoraIso, cfg }) {
  const sig = structuredClone(estado);
  const pendientes = new Set(sig.metadatos_pendientes_sql ?? []);
  const dif = { incorporados: [], datosCompletados: [], metadatosDesdeDescubrir: 0, disponibilidad: { cambiadas: [], sinPlataforma: [], sinCambios: 0 }, descartados: Object.keys(descartados).length, noReaparecen: 0 };

  // Metadatos gratis: lo que discover ya trajo de los títulos existentes.
  for (const [id, c] of candidatos) {
    const t = sig.titulos[id];
    if (!t || c.reutilizado) continue;
    if (t.vote_count !== c.vc || t.vote_average !== c.va) {
      t.vote_count = c.vc; t.vote_average = c.va; t.popularity = c.pop;
      dif.metadatosDesdeDescubrir++;
      // Todavía no fueron a ningún SQL: quedan anotados hasta la próxima carga.
      pendientes.add(Number(id));
    }
  }
  // Reserva refrescada: antes de incorporar, así lo promovido entra con el dato nuevo.
  dif.reserva = { refrescadas: 0, cambiadas: [], sinFlatrateYump: [], sinCambios: 0 };
  const paresReserva = [];
  for (const [id, r] of Object.entries(dispReserva)) {
    const t = sig.reserva?.[id];
    if (!t) continue;
    dif.reserva.refrescadas++;
    paresReserva.push({ tmdb_id: Number(id), title: t.title, antes: [...(t.providers ?? [])], despues: [...r.providers], existe: r.existe });
    const antes = JSON.stringify([...(t.providers_flatrate ?? [])].sort());
    if (antes !== JSON.stringify([...r.providers_flatrate].sort())) dif.reserva.cambiadas.push({ tmdb_id: Number(id), title: t.title, antes: t.providers_flatrate ?? [], despues: r.providers_flatrate });
    else dif.reserva.sinCambios++;
    t.providers = r.providers; t.providers_flatrate = r.providers_flatrate; t.disp_at = r.at;
    if (motivoNoServible(t) === "sin-flatrate-yump") dif.reserva.sinFlatrateYump.push(Number(id));
  }
  if (paresReserva.length) dif.plataformasReserva = resumenPlataformas(paresReserva);
  if (Object.keys(dispChip).length) {
    sig.chip_disponibilidad ??= {};
    dif.plataformasChip = resumenPlataformas(Object.entries(dispChip).map(([id, r]) => ({
      tmdb_id: Number(id), antes: sig.chip_disponibilidad[id] ? [...(sig.chip_disponibilidad[id].providers ?? [])] : null, despues: [...r.providers], existe: r.existe,
    })));
    for (const [id, r] of Object.entries(dispChip)) sig.chip_disponibilidad[id] = { providers: r.providers, at: r.at, existe: r.existe };
  }
  const descubiertoAhora = [...candidatos.values()].some((c) => !c.reutilizado);
  if (descubiertoAhora) dif.noReaparecen = Object.keys(sig.titulos).filter((id) => !candidatos.has(Number(id))).length;

  for (const n of nuevos) {
    const { _existente, _pos, _motivo, ...t } = n;
    if (_existente) {
      const prev = sig.titulos[t.tmdb_id];
      sig.titulos[t.tmdb_id] = { ...t, con_texto: prev.con_texto, coleccion: prev.coleccion ?? t.coleccion, es_secuela: prev.es_secuela ?? t.es_secuela, coleccion_at: prev.coleccion_at ?? t.coleccion_at, familia: prev.familia ?? t.familia };
      dif.datosCompletados.push(t.tmdb_id);
    } else {
      sig.titulos[t.tmdb_id] = t;
      // Si venía de la reserva (último recurso), deja de estar ahí.
      if (sig.reserva) delete sig.reserva[t.tmdb_id];
      dif.incorporados.push({ tmdb_id: t.tmdb_id, title: t.title, year: t.year, familia: t.familia, providers: t.providers, es_secuela: t.es_secuela });
    }
  }
  for (const [id, d] of Object.entries(descartados)) sig.descartados[id] = d;
  // Servibles que no entraron por cupo: quedan enriquecidos para la próxima
  // ampliación. Al promoverlos, su disponibilidad se revisa por TTL como la de
  // cualquier título.
  sig.reserva ??= {};
  // `?? r.reserva_motivo`: lo que ya estaba en reserva y no se promovió vuelve
  // sin `_motivo`; antes perdía el suyo (quedaba undefined).
  for (const t of reservaNueva) { const { _pos, _motivo, ...r } = t; sig.reserva[r.tmdb_id] = { ...r, reserva_motivo: _motivo ?? r.reserva_motivo, reserva_pos: _pos }; }
  dif.reservaNueva = reservaNueva.length;
  for (const [cid, s] of Object.entries(sagasNuevas)) sig.sagas[cid] = s;

  for (const [id, r] of Object.entries(disp)) {
    const t = sig.titulos[id];
    const antes = [...(t.providers ?? [])].sort();
    const despues = [...r.providers].sort();
    if (JSON.stringify(antes) !== JSON.stringify(despues)) {
      dif.disponibilidad.cambiadas.push({
        tmdb_id: Number(id), title: t.title,
        suman: despues.filter((p) => !antes.includes(p)), pierden: antes.filter((p) => !despues.includes(p)),
      });
      if (!despues.length) dif.disponibilidad.sinPlataforma.push(Number(id));
    } else dif.disponibilidad.sinCambios++;
    // Registro de la consulta EN el estado (el diario se borra al terminar):
    // a qué tanda pertenece, si TMDB respondió 404 y qué había antes. Con eso
    // el informe de la tanda se reconstruye entero desde el estado.
    t.disp_registro = {
      tanda: ahoraIso,
      existe: r.existe ?? null,
      anterior: { providers: [...(t.providers ?? [])], at: t.disp_at ?? null },
    };
    t.providers = r.providers;
    t.disp_at = r.at;
  }
  // El desglose sale del estado mismo, no de una cuenta aparte: lo que dice el
  // informe es exactamente lo que se puede reconstruir después.
  if (Object.keys(disp).length) dif.plataformasPool = informeTandaPool(sig, ahoraIso);

  sig.metadatos_pendientes_sql = [...pendientes].sort((a, b) => a - b);
  sig.ultima_corrida = { at: ahoraIso, ttl_disp_dias: cfg.ttlDispDias };
  if (descubiertoAhora) {
    sig.descubrimiento = {
      at: ahoraIso,
      candidatos: Object.fromEntries([...candidatos].map(([id, c]) => [id, { fams: c.fams, wp: c.wp, wc: c.wc, vc: c.vc, va: c.va, pop: c.pop }])),
    };
  }
  return { estado: sig, diferencias: dif, dispActualizada: disp, chipActualizada: dispChip };
}
