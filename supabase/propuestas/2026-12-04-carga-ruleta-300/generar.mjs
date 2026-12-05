// Genera (SIN EJECUTAR NADA) el paquete SQL de la ampliación de 300 de la ruleta
// y su auditoría automática. No llama a TMDB, JustWatch, Claude ni Supabase.
//
// Uso, desde la raíz del worktree:
//   node supabase/propuestas/2026-12-04-carga-ruleta-300/generar.mjs
//
// Entradas: la propuesta de 300 (sólo `ids`; la reserva NO se carga), el estado
// local, los textos, el contexto y la foto de Producción posterior al SQL del
// 2026-12-03. Si algún archivo de salida ya existe, aborta sin escribir nada.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";

const DIR = "supabase/propuestas/2026-12-04-carga-ruleta-300";
const PROPUESTA = "data/ruleta-propuesta-ampliacion-2026-12-04-1704.json";
const FOTO = "data/produccion-foto-2026-12-03-post-sql.json";
const J = (p) => JSON.parse(readFileSync(p, "utf8"));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const md5 = (s) => createHash("md5").update(s, "utf8").digest("hex");

const prop = J(PROPUESTA), estado = J("data/ruleta-estado.json"), foto = J(FOTO);
const copy = new Map(J("data/copy-ruleta.json").rows.map((r) => [r.tmdb_id, r]));
const ctx = new Map(J("data/contexto-ruleta.json").rows.map((r) => [r.tmdb_id, r]));
const excl = new Map(Object.entries(J("data/ruleta-exclusiones.json").excluidos).map(([k, v]) => [Number(k), v]));
const { NOMBRES_YUMP, motivoNoServible, flatrateYumpEfectivo } = await import(`file:///${resolve("scripts/ruleta/seleccion.mjs")}`);
const { dispVencida } = await import(`file:///${resolve("scripts/ruleta/nucleo.mjs")}`);

// ── Los 300 (y sólo ellos)
const ids = [...prop.ids].sort((a, b) => a - b);
const reserva = prop.reserva.map((r) => r.tmdb_id ?? r);
if (ids.length !== 300 || new Set(ids).size !== 300) throw new Error("la propuesta no tiene 300 ids únicos");
if (reserva.some((id) => ids.includes(id))) throw new Error("reserva solapada con la propuesta");
const T = ids.map((id) => {
  const t = estado.reserva[id];
  if (!t) throw new Error(`${id} no está en la reserva local`);
  const c = copy.get(id);
  if (!(c?.conoce && c.razon && c.advertencia && c.atencion)) throw new Error(`${id} sin texto completo`);
  if (ctx.get(id)?.requiere_contexto === true) throw new Error(`${id} requiere contexto`);
  if (motivoNoServible(t, { excluidos: excl })) throw new Error(`${id} no servible`);
  if (!flatrateYumpEfectivo(t).length) throw new Error(`${id} sin plataforma de Yump`);
  return t;
});

// ── Producción según la foto
const rt0 = new Map(foto.rt.map((r) => [r.id, r]));
const ta0 = new Map(foto.ta.map((r) => [r.id, r]));
if ([...rt0.values(), ...ta0.values()].some((r) => r.mt !== "movie")) throw new Error("la foto trae filas que no son movie");
const yaEnRt = ids.filter((id) => rt0.has(id));
if (yaEnRt.length) throw new Error(`ya están en roulette_titles: ${yaEnRt}`);
const taPrevias = ids.filter((id) => ta0.has(id)); // disponibilidad que ya existe (chips)
const taNuevas = ids.filter((id) => !ta0.has(id));

// ── Formatos (los mismos en SQL y en JS para que las huellas coincidan)
const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
const arr = (l) => (l?.length ? `ARRAY[${l.map(q).join(", ")}]::text[]` : "'{}'::text[]");
const r1 = (v) => (v == null ? null : (Math.round(Number(`${v}e1`)) / 10).toFixed(1)); // numeric(3,1), mitad hacia arriba
const tsUS = (s) => { // timestamptz → 'YYYY-MM-DDTHH:MI:SS.US' en UTC (como to_char … 'US')
  const d = new Date(s); if (Number.isNaN(+d)) throw new Error(`fecha inválida ${s}`);
  const m = String(s).match(/\.(\d+)/); const frac = (m ? m[1] : "").padEnd(6, "0").slice(0, 6);
  if (!/(Z|\+00:00)$/.test(s)) throw new Error(`fecha sin UTC: ${s}`);
  return d.toISOString().slice(0, 19) + "." + frac;
};
const lista = (l) => l.join(", ");
const Y = `array[${NOMBRES_YUMP.map(q).join(", ")}]::text[]`;
const IDS = lista(ids), NUEVAS_TA = lista(taNuevas);

// Filas tal como quedarían
const filaRt = (t) => {
  const c = copy.get(t.tmdb_id);
  return { id: t.tmdb_id, title: t.title, year: t.year, runtime: t.runtime, genres: t.genres ?? [], edad: t.edad ?? "desconocido",
    apto: !!t.apto_chicos, vc: t.vote_count ?? 0, va: r1(t.vote_average), razon: c.razon, adv: c.advertencia, atencion: c.atencion,
    saga: t.coleccion?.name ?? null };
};
const R = T.map(filaRt);
const conSaga = R.filter((r) => r.saga);
const filaTa = (t) => ({ id: t.tmdb_id, p: t.providers ?? [], at: t.disp_at });
const TA = T.map(filaTa);
for (const id of taPrevias) { // Deben coincidir con Producción: si no, no se ocultan.
  const a = ta0.get(id).p, b = estado.reserva[id].providers;
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`disponibilidad previa distinta de la local: ${id}`);
}

// ── Huellas (expresión SQL + valor calculado en JS sobre el mismo texto)
const H = {
  ta: { // tmdb_id:providers:checked_at
    sql: (where) => `select count(*) as filas, md5(string_agg(tmdb_id::text || ':' || array_to_string(providers, '|') || ':' || to_char(checked_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), ',' order by tmdb_id)) as huella\nfrom title_availability where region = 'AR' and media_type = 'movie' and ${where};`,
    js: (filas) => md5(filas.sort((a, b) => a.id - b.id).map((r) => `${r.id}:${r.p.join("|")}:${tsUS(r.at)}`).join(",")),
  },
  rtPrevias: { // las 2901: datos + presencia de textos (no vacío, como la foto: !!razon) + contexto + exclusión
    sql: `select count(*) as filas, md5(string_agg(concat_ws(':', tmdb_id::text, coalesce(year::text, ''), coalesce(runtime::text, ''), vote_count::text, coalesce(vote_average::text, ''), (coalesce(razon, '') <> '')::text, (coalesce(advertencia, '') <> '')::text, requiere_contexto::text, coalesce(excluido_motivo, '')), ',' order by tmdb_id)) as huella\nfrom roulette_titles where media_type = 'movie' and tmdb_id not in (${IDS});`,
    js: () => md5([...rt0.values()].sort((a, b) => a.id - b.id).map((r) => [r.id, r.yr ?? "", r.rn ?? "", r.vc, r.va == null ? "" : r1(r.va), !!r.razon, !!r.pero, !!r.ctx, r.excl ?? ""].join(":")).join(",")),
  },
  datos300: {
    sql: `select count(*) as filas, md5(string_agg(concat_ws(':', tmdb_id::text, title, coalesce(year::text, ''), coalesce(runtime::text, ''), array_to_string(genres, '|'), edad, apto_chicos::text, vote_count::text, coalesce(vote_average::text, '')), ',' order by tmdb_id)) as huella\nfrom roulette_titles where media_type = 'movie' and tmdb_id in (${IDS});`,
    js: () => md5(R.map((r) => [r.id, r.title, r.year ?? "", r.runtime ?? "", r.genres.join("|"), r.edad, r.apto, r.vc, r.va ?? ""].join(":")).join(",")),
  },
  textos300: {
    sql: `select count(*) as filas, md5(string_agg(concat_ws(':', tmdb_id::text, coalesce(md5(razon), ''), coalesce(md5(advertencia), ''), coalesce(atencion, ''), requiere_contexto::text, coalesce(collection_name, ''), coalesce(excluido_motivo, '')), ',' order by tmdb_id)) as huella\nfrom roulette_titles where media_type = 'movie' and tmdb_id in (${IDS});`,
    js: (conTextos = true, conSagas = true) => md5(R.map((r) => [r.id, conTextos ? md5(r.razon) : "", conTextos ? md5(r.adv) : "", conTextos ? r.atencion : "", false, conSagas ? r.saga ?? "" : "", ""].join(":")).join(",")),
  },
};
// La huella de los TEXTOS existentes no se puede calcular desde la foto (guarda booleanos):
// se anota en la previa y se compara en la posterior.
const sqlTextosPrevios = `select count(*) as filas, md5(string_agg(concat_ws(':', tmdb_id::text, coalesce(md5(razon), ''), coalesce(md5(advertencia), ''), coalesce(atencion, ''), requiere_contexto::text, coalesce(collection_name, ''), coalesce(excluido_motivo, '')), ',' order by tmdb_id)) as huella\nfrom roulette_titles where media_type = 'movie' and tmdb_id not in (${IDS});`;

// ── Estado antes / después (simulado) y conteos de servibles por escenario
const filasTa = (m) => [...m.values()].map((r) => ({ id: r.id, p: r.p, at: r.at }));
const ta1 = new Map(ta0); for (const f of TA) if (!ta1.has(f.id)) ta1.set(f.id, { id: f.id, mt: "movie", p: f.p, at: f.at }); // on conflict do nothing
const apto = (id) => (estado.titulos[id] ?? estado.reserva[id])?.apto_chicos;
const yump = new Set(NOMBRES_YUMP);
const rtModelo0 = [...rt0.values()].map((r) => ({ id: r.id, razon: !!r.razon, adv: !!r.pero, ctx: !!r.ctx, excl: r.excl, rn: r.rn, apto: !!apto(r.id), saga: null }));
const rtModelo1 = [...rtModelo0, ...R.map((r) => ({ id: r.id, razon: true, adv: true, ctx: false, excl: null, rn: r.runtime, apto: r.apto, saga: r.saga }))];
const conteos = (rts, ta) => {
  const c = { roulette_titles: rts.length, title_availability_ar: ta.size, con_razon: 0, con_advertencia: 0, requiere_contexto: 0, excluidos: 0, servibles: { chicos: 0, corta: 0, larga: 0, total: 0 } };
  for (const r of rts) {
    if (r.razon) c.con_razon++; if (r.adv) c.con_advertencia++; if (r.ctx) c.requiere_contexto++; if (r.excl) c.excluidos++;
    if (r.razon && r.adv && !r.ctx && !r.excl && (ta.get(r.id)?.p ?? []).some((x) => yump.has(x))) {
      c.servibles.total++; c.servibles[r.apto ? "chicos" : (r.rn ?? 999) <= 90 ? "corta" : "larga"]++;
    }
  }
  return c;
};
const antes = conteos(rtModelo0, ta0), despues = conteos(rtModelo1, ta1);
const huellas = {
  ta_3000_previas: H.ta.js(filasTa(ta0)),
  ta_300_antes: H.ta.js(taPrevias.map((id) => ({ id, p: ta0.get(id).p, at: ta0.get(id).at }))),
  ta_300_despues: H.ta.js(ids.map((id) => ({ id, p: ta1.get(id).p, at: ta1.get(id).at }))),
  rt_2901_previas: H.rtPrevias.js(),
  datos_300: H.datos300.js(),
  textos_300_tras_parte1: H.textos300.js(false, false),
  textos_300_tras_parte3: H.textos300.js(true, false),
  textos_300_final: H.textos300.js(true, true),
};

// ── SQL
const ENC = (n, titulo) => `-- ${n} · ${titulo}\n-- Ruleta "No sé qué ver" — ampliación de 300 (2026-12-04). PREPARADO LOCALMENTE, NO EJECUTADO.\n-- Propuesta: ${PROPUESTA} · Foto de referencia: ${FOTO} (${foto.at}).\n`;
const afirmar = (cond, msg) => `  if not (${cond}) then raise exception '${msg.replace(/'/g, "''")}'; end if;`;
const bloque = (lineas) => `do $$\ndeclare n bigint; h text;\nbegin\n${lineas.join("\n")}\nend $$;`;
const contar = (sql) => `  select count(*) into n from ${sql};`;
const huellaEn = (expr) => `  ${expr.replace(/^select count\(\*\) as filas, (md5\([\s\S]*?\)) as huella\n/, "select $1 into h\n").replace(/;$/, ";")}`;
const W300 = `roulette_titles where media_type = 'movie' and tmdb_id in (${IDS})`;

const previas = `${ENC("00", "VERIFICACIONES PREVIAS — SÓLO LECTURA")}-- Ninguna sentencia escribe. Cada consulta trae el valor esperado. Si UNO no coincide, NO seguir.

-- 1. Totales (esperado: roulette_titles ${antes.roulette_titles} · title_availability AR ${antes.title_availability_ar})
select (select count(*) from roulette_titles) as roulette_titles,
       (select count(*) from title_availability where region = 'AR') as title_availability_ar;

-- 2. Ninguno de los 300 está en roulette_titles (esperado: 0)
select count(*) from ${W300};

-- 3. De los 300, sólo estos ${taPrevias.length} tienen ya disponibilidad (chips; se conservan tal cual)
--    esperado: filas ${taPrevias.length} · huella ${huellas.ta_300_antes}
${H.ta.sql(`tmdb_id in (${IDS})`)}

-- 4. Las ${antes.title_availability_ar} disponibilidades actuales (todas menos las ${taNuevas.length} que se insertarían)
--    esperado: filas ${antes.title_availability_ar} · huella ${huellas.ta_3000_previas}
${H.ta.sql(`tmdb_id not in (${NUEVAS_TA})`)}

-- 5. Los ${antes.roulette_titles} títulos actuales: datos, presencia de textos, contexto y exclusión
--    esperado: filas ${antes.roulette_titles} · huella ${huellas.rt_2901_previas}
${H.rtPrevias.sql}

-- 6. Columnas editoriales (esperado: con_razon ${antes.con_razon} · con_advertencia ${antes.con_advertencia} · requiere_contexto ${antes.requiere_contexto} · excluidos ${antes.excluidos})
select count(*) filter (where razon is not null) as con_razon, count(*) filter (where advertencia is not null) as con_advertencia,
       count(*) filter (where requiere_contexto) as requiere_contexto, count(*) filter (where excluido_motivo is not null) as excluidos
from roulette_titles;

-- 7. Servibles por escenario hoy (esperado: chicos ${antes.servibles.chicos} · corta ${antes.servibles.corta} · larga ${antes.servibles.larga}; total ${antes.servibles.total})
select case when rt.apto_chicos then 'chicos' when coalesce(rt.runtime, 999) <= 90 then 'corta' else 'larga' end as escenario, count(*)
from roulette_titles rt join title_availability ta on ta.tmdb_id = rt.tmdb_id and ta.media_type = rt.media_type and ta.region = 'AR'
where rt.razon is not null and rt.advertencia is not null and not rt.requiere_contexto and rt.excluido_motivo is null and ta.providers && ${Y}
group by 1 order by 1;

-- 8. ANOTAR (no tiene valor esperado local): huella de los TEXTOS de los ${antes.roulette_titles} títulos actuales.
--    La foto sólo guarda si hay texto, no el texto: la posterior 7 tiene que dar EXACTAMENTE este mismo valor.
${sqlTextosPrevios}
`;

const parte = (n, tot, titulo, pre, cuerpo, post) => `${ENC(`0${n}`, `PARTE ${n} DE ${tot} — ${titulo}`)}-- Una transacción. Si una comprobación falla, la transacción entera se deshace (raise exception).

begin;

-- Comprobaciones previas de esta parte
${bloque(pre)}

${cuerpo}

-- Comprobaciones posteriores de esta parte (todavía dentro de la transacción)
${bloque(post)}

commit;
`;

const p1 = parte(1, 4, "300 títulos nuevos (sólo columnas de datos)", [
  contar("roulette_titles") , afirmar(`n = ${antes.roulette_titles}`, `roulette_titles no tiene ${antes.roulette_titles} filas`),
  contar(W300), afirmar("n = 0", "algún título de los 300 ya existe"),
], [
  "insert into roulette_titles (tmdb_id, media_type, title, year, runtime, genres, edad, apto_chicos, vote_count, vote_average) values",
  R.map((r) => `  (${r.id}, 'movie', ${q(r.title)}, ${r.year ?? "NULL"}, ${r.runtime ?? "NULL"}, ${arr(r.genres)}, ${q(r.edad)}, ${r.apto}, ${r.vc}, ${r.va == null ? "NULL" : r.va + "::numeric"})`).join(",\n"),
  "on conflict (tmdb_id, media_type) do nothing;",
].join("\n"), [
  contar("roulette_titles"), afirmar(`n = ${despues.roulette_titles}`, `roulette_titles no quedó en ${despues.roulette_titles}`),
  huellaEn(H.datos300.sql), afirmar(`h = '${huellas.datos_300}'`, "huella de datos de los 300 distinta"),
  huellaEn(H.rtPrevias.sql), afirmar(`h = '${huellas.rt_2901_previas}'`, "cambió algún título preexistente"),
]);

const p2 = parte(2, 4, `disponibilidad de los ${taNuevas.length} que no la tienen`, [
  contar(W300), afirmar("n = 300", "falta la parte 1"),
  contar("title_availability where region = 'AR'"), afirmar(`n = ${antes.title_availability_ar}`, `title_availability AR no tiene ${antes.title_availability_ar} filas`),
  contar(`title_availability where region = 'AR' and media_type = 'movie' and tmdb_id in (${NUEVAS_TA})`), afirmar("n = 0", "alguna disponibilidad nueva ya existe"),
], [
  `-- Los ${taPrevias.length} con disponibilidad previa (${lista(taPrevias)}) NO van acá: se conservan como están.`,
  "-- on conflict do nothing: si aun así existiera una fila, no se modifica.",
  "insert into title_availability (tmdb_id, media_type, region, providers, rent_only, checked_at) values",
  TA.filter((f) => !ta0.has(f.id)).map((f) => `  (${f.id}, 'movie', 'AR', ${arr(f.p)}, false, ${q(f.at)}::timestamptz)`).join(",\n"),
  "on conflict (tmdb_id, media_type, region) do nothing;",
].join("\n"), [
  contar("title_availability where region = 'AR'"), afirmar(`n = ${despues.title_availability_ar}`, `title_availability AR no quedó en ${despues.title_availability_ar}`),
  huellaEn(H.ta.sql(`tmdb_id in (${IDS})`)), afirmar(`h = '${huellas.ta_300_despues}'`, "huella de disponibilidad de los 300 distinta"),
  huellaEn(H.ta.sql(`tmdb_id not in (${NUEVAS_TA})`)), afirmar(`h = '${huellas.ta_3000_previas}'`, "cambió alguna disponibilidad preexistente"),
]);

const p3 = parte(3, 4, "textos (razón, advertencia, atención) sólo donde no hay", [
  contar(`${W300} and (razon is not null or advertencia is not null or atencion is not null or requiere_contexto or excluido_motivo is not null)`),
  afirmar("n = 0", "algún título de los 300 ya tiene texto, contexto o exclusión: no se pisa"),
  huellaEn(H.textos300.sql), afirmar(`h = '${huellas.textos_300_tras_parte1}'`, "estado inicial de los 300 distinto"),
], [
  "-- requiere_contexto: ninguno de los 300 lo requiere; queda en su default (false) y no se escribe.",
  "update roulette_titles rt set razon = v.razon, advertencia = v.advertencia, atencion = v.atencion",
  "from (values",
  R.map((r) => `  (${r.id}, ${q(r.razon)}, ${q(r.adv)}, ${q(r.atencion)})`).join(",\n"),
  ") as v(tmdb_id, razon, advertencia, atencion)",
  "where rt.tmdb_id = v.tmdb_id and rt.media_type = 'movie'",
  "  and rt.razon is null and rt.advertencia is null and rt.atencion is null;",
].join("\n"), [
  contar(`${W300} and razon is not null and advertencia is not null and atencion is not null`), afirmar("n = 300", "no quedaron los 300 con texto"),
  huellaEn(H.textos300.sql), afirmar(`h = '${huellas.textos_300_tras_parte3}'`, "huella de textos de los 300 distinta"),
  "  -- (la huella de los textos preexistentes se compara en la posterior 7 contra la previa 8)",
  huellaEn(H.rtPrevias.sql), afirmar(`h = '${huellas.rt_2901_previas}'`, "cambió algún título preexistente"),
]);

const p4 = parte(4, 4, `saga (collection_name) de ${conSaga.length} títulos, sólo donde no hay`, [
  contar(`${W300} and collection_name is not null`), afirmar("n = 0", "algún título de los 300 ya tiene saga: no se pisa"),
  contar(`${W300} and razon is not null`), afirmar("n = 300", "falta la parte 3"),
], [
  "update roulette_titles rt set collection_name = v.nombre",
  "from (values",
  conSaga.map((r) => `  (${r.id}, ${q(r.saga)})`).join(",\n"),
  ") as v(tmdb_id, nombre)",
  "where rt.tmdb_id = v.tmdb_id and rt.media_type = 'movie' and rt.collection_name is null;",
].join("\n"), [
  contar(`${W300} and collection_name is not null`), afirmar(`n = ${conSaga.length}`, `no quedaron ${conSaga.length} con saga`),
  huellaEn(H.textos300.sql), afirmar(`h = '${huellas.textos_300_final}'`, "huella final de los 300 distinta"),
  huellaEn(H.rtPrevias.sql), afirmar(`h = '${huellas.rt_2901_previas}'`, "cambió algún título preexistente"),
]);

const posteriores = `${ENC("99", "VERIFICACIONES POSTERIORES — SÓLO LECTURA")}-- Correr después de las cuatro partes. Cada consulta trae el valor esperado.

-- 1. Totales (esperado: roulette_titles ${despues.roulette_titles} · title_availability AR ${despues.title_availability_ar})
select (select count(*) from roulette_titles) as roulette_titles,
       (select count(*) from title_availability where region = 'AR') as title_availability_ar;

-- 2. Datos de los 300 (esperado: filas 300 · huella ${huellas.datos_300})
${H.datos300.sql}

-- 3. Textos, contexto y saga de los 300 (esperado: filas 300 · huella ${huellas.textos_300_final})
${H.textos300.sql}

-- 4. Disponibilidad de los 300 (esperado: filas 300 · huella ${huellas.ta_300_despues})
${H.ta.sql(`tmdb_id in (${IDS})`)}

-- 5. Las ${antes.title_availability_ar} disponibilidades previas, intactas (esperado: filas ${antes.title_availability_ar} · huella ${huellas.ta_3000_previas})
${H.ta.sql(`tmdb_id not in (${NUEVAS_TA})`)}

-- 6. Los ${antes.roulette_titles} títulos previos, intactos (esperado: filas ${antes.roulette_titles} · huella ${huellas.rt_2901_previas})
${H.rtPrevias.sql}

-- 7. Textos de los ${antes.roulette_titles} títulos previos: tiene que dar EXACTAMENTE lo anotado en la previa 8.
${sqlTextosPrevios}

-- 8. Columnas editoriales (esperado: con_razon ${despues.con_razon} · con_advertencia ${despues.con_advertencia} · requiere_contexto ${despues.requiere_contexto} · excluidos ${despues.excluidos})
select count(*) filter (where razon is not null) as con_razon, count(*) filter (where advertencia is not null) as con_advertencia,
       count(*) filter (where requiere_contexto) as requiere_contexto, count(*) filter (where excluido_motivo is not null) as excluidos
from roulette_titles;

-- 9. Servibles por escenario (esperado: chicos ${despues.servibles.chicos} · corta ${despues.servibles.corta} · larga ${despues.servibles.larga}; total ${despues.servibles.total})
select case when rt.apto_chicos then 'chicos' when coalesce(rt.runtime, 999) <= 90 then 'corta' else 'larga' end as escenario, count(*)
from roulette_titles rt join title_availability ta on ta.tmdb_id = rt.tmdb_id and ta.media_type = rt.media_type and ta.region = 'AR'
where rt.razon is not null and rt.advertencia is not null and not rt.requiere_contexto and rt.excluido_motivo is null and ta.providers && ${Y}
group by 1 order by 1;

-- 10. Ninguno de la reserva (${reserva.length}) entró (esperado: 0 y 0)
select (select count(*) from roulette_titles where media_type = 'movie' and tmdb_id in (${lista(reserva)})) as reserva_en_rt,
       (select count(*) from title_availability where region = 'AR' and media_type = 'movie' and tmdb_id in (${lista(reserva)})) as reserva_en_ta;
`;

const reversion = `${ENC("90", "REVERSIÓN COMPLETA DE ESTA AMPLIACIÓN")}-- Correr SÓLO si hay que deshacer la carga. Una transacción, en orden inverso a la carga:
-- primero la disponibilidad que insertó la parte 2 (${taNuevas.length} filas; las ${taPrevias.length} previas de chips NO se tocan),
-- después los 300 títulos (con ellos se van sus textos y sagas, partes 3 y 4).
-- Si después de la carga entró otra cosa en estas tablas, las comprobaciones abortan y hay que revisar a mano.

begin;

${bloque([
  contar(W300), afirmar("n in (0, 300)", "los 300 están a medias: revisar a mano"),
  contar("roulette_titles"), afirmar(`n in (${antes.roulette_titles}, ${despues.roulette_titles})`, "roulette_titles tiene filas ajenas a esta carga"),
  contar("title_availability where region = 'AR'"), afirmar(`n in (${antes.title_availability_ar}, ${despues.title_availability_ar})`, "title_availability tiene filas ajenas a esta carga"),
])}

delete from title_availability where region = 'AR' and media_type = 'movie' and tmdb_id in (${NUEVAS_TA});

delete from roulette_titles where media_type = 'movie' and tmdb_id in (${IDS});

${bloque([
  contar("roulette_titles"), afirmar(`n = ${antes.roulette_titles}`, `roulette_titles no volvió a ${antes.roulette_titles}`),
  contar("title_availability where region = 'AR'"), afirmar(`n = ${antes.title_availability_ar}`, `title_availability no volvió a ${antes.title_availability_ar}`),
  huellaEn(H.ta.sql(`tmdb_id not in (${NUEVAS_TA})`)), afirmar(`h = '${huellas.ta_3000_previas}'`, "las disponibilidades previas no coinciden"),
  huellaEn(H.rtPrevias.sql), afirmar(`h = '${huellas.rt_2901_previas}'`, "los títulos previos no coinciden"),
])}

commit;
`;

const archivos = {
  "00-verificaciones-previas.sql": previas,
  "01-parte-1-de-4-titulos.sql": p1,
  "02-parte-2-de-4-disponibilidad.sql": p2,
  "03-parte-3-de-4-textos.sql": p3,
  "04-parte-4-de-4-sagas.sql": p4,
  "90-reversion.sql": reversion,
  "99-verificaciones-posteriores.sql": posteriores,
};
for (const f of [...Object.keys(archivos), "auditoria.json", "MANIFIESTO.json"]) if (existsSync(join(DIR, f))) throw new Error(`${f} ya existe: no se sobrescribe`);

// ── Auditoría automática (sobre el TEXTO generado, sin ejecutarlo)
const problemas = [];
const sinCom = (s) => s.replace(/^--.*$/gm, "").replace(/do \$\$[\s\S]*?end \$\$;/g, "");
const carga = [p1, p2, p3, p4].map(sinCom).join("\n");
const prohibidas = ["delete", "drop", "truncate", "alter", "grant", "revoke", "create", "do update", "excluido_motivo =", "requiere_contexto ="];
const enCarga = prohibidas.filter((w) => new RegExp(`\\b${w.replace(/ /g, "\\s+")}`, "i").test(carga));
if (enCarga.length) problemas.push(`sentencias no permitidas en la carga: ${enCarga}`);
const escrituras = [...carga.matchAll(/\b(insert\s+into|update)\s+([a-z_]+)/gi)].map((m) => `${m[1].toLowerCase().replace(/\s+/, " ")} ${m[2]}`);
const permitidas = new Set(["insert into roulette_titles", "insert into title_availability", "update roulette_titles"]);
if (escrituras.some((w) => !permitidas.has(w))) problemas.push(`escritura fuera de lo permitido: ${escrituras}`);
const sets = [...carga.matchAll(/\bset\s+([\s\S]*?)\s+from/gi)].map((m) => m[1].replace(/\s+/g, " "));
const setsEsperados = ["razon = v.razon, advertencia = v.advertencia, atencion = v.atencion", "collection_name = v.nombre"];
if (JSON.stringify(sets) !== JSON.stringify(setsEsperados)) problemas.push(`SET inesperados: ${JSON.stringify(sets)}`);
const guardas = [/rt\.razon is null and rt\.advertencia is null and rt\.atencion is null;/, /rt\.collection_name is null;/, /on conflict \(tmdb_id, media_type\) do nothing;/, /on conflict \(tmdb_id, media_type, region\) do nothing;/];
for (const g of guardas) if (!g.test(carga)) problemas.push(`falta la guarda ${g}`);
const tuplasIds = (s) => [...s.matchAll(/^\s*\((\d+),/gm)].map((m) => +m[1]);
const idsPorParte = { p1: tuplasIds(sinCom(p1)), p2: tuplasIds(sinCom(p2)), p3: tuplasIds(sinCom(p3)), p4: tuplasIds(sinCom(p4)) };
const todosIds = Object.values(idsPorParte).flat();
const ajenos = todosIds.filter((id) => !ids.includes(id));
if (ajenos.length) problemas.push(`filas para ids fuera de los 300: ${ajenos.slice(0, 10)}`);
const deReserva = todosIds.filter((id) => reserva.includes(id));
if (deReserva.length) problemas.push(`filas de la reserva: ${deReserva}`);
const dePrevios = todosIds.filter((id) => rt0.has(id));
if (dePrevios.length) problemas.push(`filas para títulos existentes: ${dePrevios.slice(0, 10)}`);
const taInsert = idsPorParte.p2.filter((id) => ta0.has(id));
if (taInsert.length) problemas.push(`la parte 2 incluye disponibilidades existentes: ${taInsert}`);
if (idsPorParte.p1.length !== 300 || new Set(idsPorParte.p1).size !== 300) problemas.push(`parte 1: ${idsPorParte.p1.length} filas`);
if (idsPorParte.p2.length !== taNuevas.length) problemas.push(`parte 2: ${idsPorParte.p2.length} filas`);
if (idsPorParte.p3.length !== 300) problemas.push(`parte 3: ${idsPorParte.p3.length} filas`);
if (idsPorParte.p4.length !== conSaga.length) problemas.push(`parte 4: ${idsPorParte.p4.length} filas`);
for (const [f, s] of Object.entries(archivos)) {
  const b = (s.match(/^begin;$/gm) ?? []).length, c = (s.match(/^commit;$/gm) ?? []).length;
  if (f.startsWith("0") && f !== "00-verificaciones-previas.sql" && (b !== 1 || c !== 1)) problemas.push(`${f}: begin ${b} commit ${c}`);
}
for (const f of ["00-verificaciones-previas.sql", "99-verificaciones-posteriores.sql"]) {
  if (/\b(insert|update|delete|drop|alter|truncate|grant|create|begin|commit)\b/i.test(sinCom(archivos[f]).replace(/'[^']*'/g, ""))) problemas.push(`${f} no es sólo lectura`);
}
const rev = sinCom(reversion);
const delTa = rev.match(/delete from title_availability[^;]*tmdb_id in \(([^)]*)\)/)?.[1].split(", ").map(Number) ?? [];
const delRt = rev.match(/delete from roulette_titles[^;]*tmdb_id in \(([^)]*)\)/)?.[1].split(", ").map(Number) ?? [];
if (delTa.some((id) => ta0.has(id)) || delTa.length !== taNuevas.length) problemas.push("la reversión borraría disponibilidad previa");
if (delRt.some((id) => rt0.has(id)) || delRt.length !== 300) problemas.push("la reversión borraría títulos previos");
// Simulación: carga → reversión vuelve exactamente a la foto
const rtIds1 = new Set([...rt0.keys(), ...idsPorParte.p1]);
const ta2 = new Map(ta1); for (const id of delTa) ta2.delete(id);
const rtIds2 = new Set(rtIds1); for (const id of delRt) rtIds2.delete(id);
const reversionExacta = rtIds2.size === rt0.size && [...rt0.keys()].every((id) => rtIds2.has(id)) && ta2.size === ta0.size && [...ta0].every(([id, r]) => ta2.get(id) === r);
if (!reversionExacta) problemas.push("la reversión simulada no vuelve a la foto");
// Las filas preexistentes no se modifican: ningún UPDATE ni INSERT alcanza un id de la foto.
const previasIntactas = { roulette_titles: { filas: rt0.size, modificadas: dePrevios.length }, title_availability: { filas: ta0.size, modificadas: taInsert.length, ya_existian_entre_los_300: taPrevias.map((id) => ({ tmdb_id: id, titulo: estado.reserva[id].title, providers: ta0.get(id).p, checked_at: ta0.get(id).at, coincide_con_local: true, tratamiento: "se conserva (no está en la parte 2; on conflict do nothing)" })) } };
// Ningún proveedor excluido vuelve servible un título
const servibleSoloPorExcluido = T.filter((t) => !(t.providers ?? []).some((p) => yump.has(p)));
if (servibleSoloPorExcluido.length) problemas.push(`servibles sólo por un proveedor no soportado: ${servibleSoloPorExcluido.map((t) => t.tmdb_id)}`);
const vencidas = T.filter((t) => dispVencida(t, Date.now(), 30)).map((t) => t.tmdb_id);
if (vencidas.length) problemas.push(`disponibilidad vencida: ${vencidas}`);

for (const [f, s] of Object.entries(archivos)) writeFileSync(join(DIR, f), s, "utf8");
const lista_archivos = Object.entries(archivos).map(([f, s]) => ({ archivo: f, bytes: Buffer.byteLength(s), sha256: sha(s) }));
const auditoria = {
  generado_at: new Date().toISOString(), propuesta: { archivo: PROPUESTA, sha256: sha(readFileSync(PROPUESTA)) }, foto: { archivo: FOTO, at: foto.at, sha256: sha(readFileSync(FOTO)) },
  problemas, ok: problemas.length === 0,
  filas: { titulos: idsPorParte.p1.length, disponibilidad_insertada: idsPorParte.p2.length, disponibilidad_preexistente: taPrevias.length, textos: idsPorParte.p3.length, sagas: idsPorParte.p4.length, requiere_contexto_true: 0, reserva_incluida: deReserva.length },
  escrituras: [...new Set(escrituras)], sets, sentencias_prohibidas_en_carga: enCarga,
  antes, despues, huellas, previasIntactas,
  reversion: { borra_disponibilidad: delTa.length, borra_titulos: delRt.length, exacta: reversionExacta },
  servibleSoloPorExcluido: servibleSoloPorExcluido.length, disponibilidad_vencida: vencidas.length,
  archivos: lista_archivos,
};
writeFileSync(join(DIR, "auditoria.json"), JSON.stringify(auditoria, null, 1) + "\n", "utf8");
writeFileSync(join(DIR, "MANIFIESTO.json"), JSON.stringify({ nota: "Paquete preparado localmente, NO ejecutado. Orden: 00 → 01 → 02 → 03 → 04 → 99. 90 sólo para deshacer.", archivos: [...lista_archivos, { archivo: "auditoria.json", sha256: sha(readFileSync(join(DIR, "auditoria.json"))) }] }, null, 1) + "\n", "utf8");
const { archivos: _a, previasIntactas: pi, ...corto } = auditoria;
console.log(JSON.stringify({ ...corto, ya_existian: pi.title_availability.ya_existian_entre_los_300.map((x) => `${x.tmdb_id} ${x.titulo}`) }, null, 1));
if (problemas.length) process.exitCode = 1;
