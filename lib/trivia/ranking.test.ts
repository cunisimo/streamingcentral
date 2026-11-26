import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { enlaceWhatsapp } from "../compartir.ts";
import {
  mensajePremio, mesCorto, mesLargo, mesSiguiente, mesTitulo, nombreVisible, podio, premiosSinPresentar,
  textoInsignia, tiempoMes, yoEnFilas, type FilaRanking, type Ranking,
} from "./ranking-nucleo.ts";

const fila = (pos: number, extra: Partial<FilaRanking> = {}): FilaRanking =>
  ({ pos, empate: false, aciertos: 10 - pos, decimas: 100 * pos, partidas: 3, nombre: `J${pos}`, avatar: "popcorn", eliminada: false, ...extra });

test("ranking: meses en español y siguiente mes con cambio de año", () => {
  assert.equal(mesLargo("2026-11"), "noviembre 2026");
  assert.equal(mesTitulo("2026-11"), "Noviembre 2026");
  assert.equal(mesCorto("2026-09"), "Sep 2026");
  assert.equal(mesSiguiente("2026-12"), "2027-01");
  assert.equal(mesSiguiente("2026-01"), "2026-02");
  assert.throws(() => mesLargo("2026-13"));
});

test("ranking: tiempo acumulado con coma decimal y horas", () => {
  assert.equal(tiempoMes(247), "24,7 s");
  assert.equal(tiempoMes(1801), "3:00,1");
  assert.equal(tiempoMes(36000), "1:00:00,0");
  assert.equal(tiempoMes(43234), "1:12:03,4");
  assert.throws(() => tiempoMes(-1));
});

test("ranking: nombre visible; nunca un correo", () => {
  assert.equal(nombreVisible({ nombre: "Ana", eliminada: false }), "Ana");
  assert.equal(nombreVisible({ nombre: null, eliminada: false }), "Jugador de Yump");
  assert.equal(nombreVisible({ nombre: "Ana", eliminada: true }), "Cuenta eliminada");
});

test("ranking: podio en orden 2-1-3 y con menos de tres", () => {
  assert.deepEqual(podio([fila(1), fila(2), fila(3), fila(4)]).map((p) => p.lugar), [2, 1, 3]);
  assert.deepEqual(podio([fila(1)]).map((p) => p.lugar), [1]);
  // Empate exacto en el primer puesto: los dos con lugar visual 1 y 2, mismo puesto mostrado.
  const emp = podio([fila(1, { empate: true }), fila(1, { empate: true }), fila(3)]);
  assert.deepEqual(emp.map((p) => p.fila.pos), [1, 1, 3]);
});

test("ranking: ¿la posición propia ya se ve?", () => {
  const r: Ranking = { mes: "2026-11", estado: "en_curso", definitivo_desde: "", participantes: 4, filas: [fila(1), fila(2, { yo: true })], yo: fila(2, { yo: true }), con_sesion: true, meses: [] };
  assert.equal(yoEnFilas(r), true);
  assert.equal(yoEnFilas({ ...r, filas: [fila(1)] }), false);
});

test("premio: insignia con mes y año, mensaje en texto plano y enlace a la vitrina", () => {
  assert.equal(textoInsignia("2026-10"), "Trivia Yump · Don Tito de Oro · Oct 2026");
  const m = mensajePremio({ mes: "2026-10", aciertos: 87, decimas: 43234, partidas: 22, compartido: false, visto: false });
  assert.equal(m.texto.split("\n")[0], "🏆 Gané el Don Tito de Oro de octubre 2026 en la Trivia Yump.");
  assert.equal(m.texto.split("\n")[1], "87 aciertos en 1:12:03,4, en 22 partidas.");
  assert.equal(m.url, "https://app.yump.ar/jugar/trivia/vitrina");
  assert.ok(!m.texto.includes("*"));
  assert.equal(decodeURIComponent(enlaceWhatsapp(m).split("?text=")[1]), m.texto + m.url);
  assert.match(mensajePremio({ mes: "2026-10", aciertos: 5, decimas: 50, partidas: 1, compartido: true, visto: false }).texto, /empate exacto.*\n5 aciertos en 5,0 s, en 1 partida\./);
});

test("premio: se presentan sólo los no vistos, el más reciente primero", () => {
  const p = (mes: string, visto: boolean) => ({ mes, aciertos: 1, decimas: 1, partidas: 1, compartido: false, visto });
  assert.deepEqual(premiosSinPresentar([p("2026-09", false), p("2026-10", true), p("2026-11", false)]).map((x) => x.mes), ["2026-11", "2026-09"]);
});

test("migración 027: reglas y permisos fijados en el SQL", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/027_trivia_ranking.sql", import.meta.url), "utf8");
  // Orden y empate: aciertos desc, décimas asc, rank() (mismo puesto en empate exacto).
  assert.match(sql, /rank\(\) over \(order by c\.aciertos desc, c\.decimas asc\)/);
  // Un solo redondeo, sobre la suma exacta.
  assert.match(sql, /div\(m\.us \+ 99999, 100000\)/);
  // El cierre espera el instante definitivo y usa candado.
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /trivia_mes_definitivo_desde\(p_mes\)\) then raise exception 'trivia_mes_abierto'|clock_timestamp\(\) < trivia_mes_definitivo_desde\(p_mes\)/);
  // P-06: definitivo a las 00:00 del día 2 (026), sin margen extra.
  assert.match(sql, /trivia_mes_definitivo_desde\(p_mes date\)[\s\S]*?select trivia_cierre_mensual\(p_mes\) \$\$/);
  const s26 = readFileSync(new URL("../../supabase/migrations/026_trivia_partidas.sql", import.meta.url), "utf8");
  assert.match(s26, /trivia_cierre_mensual\(p_fecha date\)[\s\S]*?interval '1 month'\)::date \+ 1\)::timestamp at time zone 'America\/Argentina\/Buenos_Aires'/);
  // D-03: el nombre del perfil, sin el nombre comunitario; vacío o con «@» → null.
  const ini = sql.indexOf("create or replace function trivia_persona");
  const persona = sql.slice(ini, sql.indexOf("$$;", ini));
  assert.match(persona, /pr\.display_name/);
  assert.match(persona, /position\('@' in n\) > 0 then null/);
  assert.doesNotMatch(persona, /nombre_comunitario|email/);
  // P-08: la racha es sólo de la cuenta.
  assert.match(sql, /grant execute on function trivia_racha\(\) to authenticated;/);
  // Premio idempotente y desvinculado al borrar la cuenta.
  assert.match(sql, /unique \(mes, juego, tipo, user_id\)/);
  assert.match(sql, /trivia_premios[\s\S]*user_id uuid references auth\.users \(id\) on delete set null/);
  // Nada interno expuesto.
  for (const fn of ["trivia_cerrar_mes(date)", "trivia_cerrar_pendientes()", "trivia_mensual_calc(date)", "trivia_totalizar(date)", "trivia_persona(uuid)"]) {
    assert.ok(sql.includes(`revoke all on function ${fn} from public, anon, authenticated;`), fn);
    assert.ok(!new RegExp(`grant execute on function ${fn.replace(/[()]/g, "\\$&")}`).test(sql), fn);
  }
  const down = readFileSync(new URL("../../supabase/migrations/027_trivia_ranking_down.sql", import.meta.url), "utf8");
  for (const t of ["trivia_premios", "trivia_ranking_final", "trivia_meses", "trivia_mensual", "trivia_desafios_totalizados", "trivia_partida_totales"]) assert.ok(down.includes(`drop table if exists ${t};`), t);
});

test("ajustes visuales de la etapa 2: reglas en acordeón, llamita del líder provisional y respuestas desplegables", () => {
  const leer = (p: string) => readFileSync(new URL(`../../components/juegos/trivia/${p}`, import.meta.url), "utf8");
  const ranking = leer("RankingPantalla.tsx");
  // Reglas: acordeón cerrado por defecto, con aria-expanded, conservando la explicación del tiempo.
  assert.match(ranking, /function ReglasRanking\(\)[\s\S]*useState\(false\)[\s\S]*aria-expanded=\{abierto\}[\s\S]*Cómo funciona el ranking/);
  assert.ok(ranking.includes("se redondea una sola vez, al final"));
  // Llamita sólo en meses no cerrados (en curso o en revisión); el trofeo sólo en cerrados.
  assert.ok(leer("RankingPiezas.tsx").includes("trofeo={cerrado && fila.pos === 1} lider={!cerrado && fila.pos === 1}"));
  assert.ok(ranking.includes("<Podio r={r} />"));
  assert.match(leer("RankingPiezas.tsx"), /\{!trofeo && lider && <Llamita \/>\}/);
  // Respuestas: botón con aria-expanded/aria-controls y la indicación que cambia al abrir.
  const recorrido = leer("Recorrido.tsx");
  assert.match(recorrido, /<button type="button" aria-expanded=\{ab\} aria-controls=\{det\}/);
  assert.ok(recorrido.includes(`"Ver respuesta correcta"`) && recorrido.includes(`"Ocultar respuesta"`));
});

test("ajustes finales de la etapa 2: llamita sobre el borde, previa del invitado y volver desde el archivo", () => {
  const leer = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  // Llamita anclada al contenedor del avatar, superpuesta al borde inferior derecho (no lejos).
  const css = leer("app/globals.css");
  const llama = /\.jt-escalon \.jt-av \.jt-llama\{position:absolute;right:(-?\d+)px;bottom:(-?\d+)px/.exec(css);
  assert.ok(llama && Number(llama[1]) >= -10 && Number(llama[2]) >= -8, "llamita sobre el borde");
  // 26/11: dentro de un círculo negro con borde sutil, la llama centrada.
  assert.match(css, /\.jt-escalon \.jt-av \.jt-llama\{[^}]*border-radius:50%;background:#000;border:1px solid [^;]+;display:grid;place-items:center/);
  assert.match(leer("components/juegos/trivia/RankingPiezas.tsx"), /<span className="jt-llama" role="img" aria-label="Líder provisional"/);
  // Previa del invitado: título con el plazo del desafío (no un 20 fijo), sin globo ni «Don Tito:».
  const trivia = leer("components/juegos/trivia/TriviaPantalla.tsx");
  const previa = trivia.slice(trivia.indexOf("function PreviaInvitado"), trivia.indexOf("function PreviaCompetitiva"));
  assert.match(previa, /<h2 className="jt-previa-inv-t">\{plazoS\} segundos por pregunta/);
  assert.ok(!previa.includes("Don Tito:") && !previa.includes("jt-globo") && !previa.includes("20 segundos"));
  assert.ok(previa.indexOf("</h2>") < previa.indexOf("tito-claqueta"), "Don Tito a la derecha del título");
  assert.ok(previa.includes("Jugás sin competir"));
  // 26/11: el bloque «Tu partida queda en este dispositivo» se quitó (sólo visual).
  assert.ok(!previa.includes("Tu partida queda en este dispositivo") && !previa.includes("no se transfiere a tu cuenta"));
  const caso = trivia.slice(trivia.indexOf(`case "previa-invitado"`), trivia.indexOf(`case "previa":`));
  assert.ok(caso.indexOf("<PreviaInvitado") < caso.indexOf("Iniciar sesión y competir") && caso.indexOf("Iniciar sesión y competir") < caso.indexOf("Jugar sin iniciar sesión"));
  assert.ok(!caso.includes("jt-nota"), "sin aclaraciones repetidas debajo de los botones");
  // Archivo: «Volver a la trivia de hoy» arriba, como botón secundario, antes del listado.
  const archivo = leer("components/juegos/trivia/ArchivoPantalla.tsx");
  const volver = archivo.indexOf("Volver a la trivia de hoy");
  assert.ok(volver > 0 && volver < archivo.indexOf("lista?.map") && archivo.includes(`className="jt-btn jt-btn-sec jt-btn-ch jt-volver-hoy" href="/jugar/trivia"`));
  assert.equal(archivo.split("Volver a la trivia de hoy").length, 2);
});

test("cada juego contiene su competencia: la portada general no muestra ni consulta la de la trivia", () => {
  const leer = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  const area = leer("components/juegos/AreaPantalla.tsx");
  for (const x of ["CompetenciaTrivia", "PresentacionPremio", "AreaTrivia", ".ranking(", ".misPremios(", ".vitrina(", ".racha(", "premioVisto"]) assert.ok(!area.includes(x), x);
  // La portada de la trivia reúne la celebración y la competencia.
  const trivia = leer("components/juegos/trivia/TriviaPantalla.tsx");
  assert.match(trivia, /function Portada\([\s\S]*<PresentacionPremio \/>\{children\}<CompetenciaTrivia \/>/);
  // La vitrina es de la trivia; /jugar/vitrina queda como alias.
  assert.ok(leer("app/jugar/trivia/vitrina/page.tsx").includes("VitrinaPantalla"));
  assert.ok(leer("app/jugar/vitrina/page.tsx").includes("VitrinaPantalla"));
  assert.ok(!leer("components/juegos/trivia/CompetenciaTrivia.tsx").includes(`href="/jugar/vitrina"`));
});
