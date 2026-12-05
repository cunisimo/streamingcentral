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

test("ajustes visuales de la etapa 2: reglas en acordeón, corona del líder provisional y respuestas desplegables", () => {
  const leer = (p: string) => readFileSync(new URL(`../../components/juegos/trivia/${p}`, import.meta.url), "utf8");
  const ranking = leer("RankingPantalla.tsx");
  // Reglas: acordeón cerrado por defecto, con aria-expanded, conservando la explicación del tiempo.
  assert.match(ranking, /function ReglasRanking\(\)[\s\S]*useState\(false\)[\s\S]*aria-expanded=\{abierto\}[\s\S]*Cómo funciona el ranking/);
  assert.ok(ranking.includes("se redondea una sola vez, al final"));
  // Corona (antes llamita, 05/12) sólo en meses no cerrados (en curso o en revisión); el trofeo sólo en cerrados.
  assert.ok(leer("RankingPiezas.tsx").includes("trofeo={cerrado && fila.pos === 1} lider={!cerrado && fila.pos === 1}"));
  assert.ok(ranking.includes("<Podio r={r} />"));
  assert.match(leer("RankingPiezas.tsx"), /\{!trofeo && lider && <Corona \/>\}/);
  // Respuestas: botón con aria-expanded/aria-controls y la indicación que cambia al abrir.
  const recorrido = leer("Recorrido.tsx");
  assert.match(recorrido, /<button type="button" aria-expanded=\{ab\} aria-controls=\{det\}/);
  assert.ok(recorrido.includes(`"Ver respuesta correcta"`) && recorrido.includes(`"Ocultar respuesta"`));
});

test("ajustes finales: corona sobre el borde superior del avatar, previa del invitado y volver desde el archivo", () => {
  const leer = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  // 05/12: la corona va centrada sobre el borde SUPERIOR del círculo (no tapa la cara) y el
  // podio deja lugar arriba para que no se recorte. El fuego queda sólo para la racha.
  const css = leer("app/globals.css");
  assert.match(css, /\.jt-av \.jt-corona\{position:absolute;left:50%;top:0;transform:translate\(-50%,-62%\)/);
  assert.match(css, /\.jt-podio \.jt-escalon \.jt-av\{margin-top:14px\}/);
  assert.ok(!css.includes(".jt-llama"));
  assert.match(leer("components/juegos/trivia/RankingPiezas.tsx"), /<span className="jt-corona" role="img" aria-label="Líder provisional"/);
  // 05/12: la previa del invitado se reemplazó por la portada con una línea compacta de reglas
  // (valores del desafío y de la regla del juego, nunca un «20» fijo) y el login primero.
  const trivia = leer("components/juegos/trivia/TriviaPantalla.tsx");
  assert.match(trivia, /\{PREGUNTAS\} preguntas · \{seg\} segundos por pregunta · un solo intento/);
  assert.ok(!trivia.includes("20 segundos"));
  const libre = trivia.slice(trivia.indexOf(`case "libre"`), trivia.indexOf(`case "empezada"`));
  assert.ok(libre.indexOf("Iniciar sesión y competir") < libre.indexOf("Jugar la trivia de hoy como invitado"));
  // Archivo (05/12): la flecha «Volver» lleva a Trivia Yump; desde una práctica, a la lista.
  const archivo = leer("components/juegos/trivia/ArchivoPantalla.tsx");
  assert.ok(archivo.includes(`<NavYump volver="/jugar/trivia" />`));
  assert.match(archivo, /<NavYump volver=\{\(\) => \{ history\.replaceState\(history\.state, "", location\.pathname\); setJuego\(null\); \}\} \/>/);
  assert.doesNotMatch(archivo, /Volver a Trivia Yump|Volver al archivo/);
});

test("cada juego contiene su competencia: la portada general no muestra ni consulta la de la trivia", () => {
  const leer = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  const area = leer("components/juegos/AreaPantalla.tsx");
  for (const x of ["CompetenciaTrivia", "PresentacionPremio", "AreaTrivia", ".ranking(", ".misPremios(", ".vitrina(", ".racha(", "premioVisto"]) assert.ok(!area.includes(x), x);
  // La portada de la trivia (05/12, segunda revisión): desafío, motivadores, accesos con imagen,
  // ranking corto y, al final, «Cómo se juega».
  const trivia = leer("components/juegos/trivia/TriviaPantalla.tsx");
  assert.match(trivia, /function Portada\([\s\S]*\{desafio\}[\s\S]*<Racha \/>[\s\S]*<PresentacionPremio \/>[\s\S]*<AccesosTrivia \/>[\s\S]*<CompetenciaTrivia \/>[\s\S]*<ComoSeJuega /);
  // La vitrina es de la trivia; /jugar/vitrina queda como alias.
  assert.ok(leer("app/jugar/trivia/vitrina/page.tsx").includes("VitrinaPantalla"));
  assert.ok(leer("app/jugar/vitrina/page.tsx").includes("VitrinaPantalla"));
  assert.ok(!leer("components/juegos/trivia/CompetenciaTrivia.tsx").includes(`href="/jugar/vitrina"`));
});

test("movimiento: sube, baja, igual, nuevo; nunca desde el orden actual", async () => {
  const { movimiento, textoMovimiento } = await import("./ranking-nucleo.ts");
  assert.deepEqual(movimiento({ pos: 1, ayer: 2 }), { tipo: "subio", puestos: 1 });
  assert.deepEqual(movimiento({ pos: 3, ayer: 1 }), { tipo: "bajo", puestos: 2 });
  assert.deepEqual(movimiento({ pos: 2, ayer: 2 }), { tipo: "igual" });
  assert.deepEqual(movimiento({ pos: 4, ayer: null }), { tipo: "nuevo" });
  assert.deepEqual(movimiento({ pos: 4 }), { tipo: "nuevo" });
  // Empate de ayer en el 2.º puesto que hoy queda 2.º: mismo puesto (no «subió»).
  assert.deepEqual(movimiento({ pos: 2, ayer: 2 }), { tipo: "igual" });
  assert.equal(textoMovimiento({ tipo: "subio", puestos: 1 }), "Subió 1 puesto");
  assert.equal(textoMovimiento({ tipo: "bajo", puestos: 3 }), "Bajó 3 puestos");
  assert.equal(textoMovimiento({ tipo: "nuevo" }), "Nuevo: sin puesto ayer");
});
