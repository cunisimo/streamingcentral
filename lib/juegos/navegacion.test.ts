// «Yump Play» · navegación y portadas (05/12/2026). Pruebas ESTRUCTURALES sobre el código: fijan
// lo que pidió el dueño para que una edición futura no lo deshaga en silencio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const leer = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const sinComentarios = (s: string) => s.replace(/^\s*\/\/.*$/gm, "");

const PANTALLAS = [
  "components/juegos/AreaPantalla.tsx",
  "components/juegos/trivia/TriviaPantalla.tsx",
  "components/juegos/trivia/RankingPantalla.tsx",
  "components/juegos/trivia/PremioPantalla.tsx",
  "components/juegos/trivia/ArchivoPantalla.tsx",
  "components/juegos/VitrinaPantalla.tsx",
  "components/juegos/torneos/MisTorneosPantalla.tsx",
  "components/juegos/torneos/TorneoPantalla.tsx",
  "components/juegos/torneos/CrearTorneoPantalla.tsx",
  "components/juegos/torneos/InvitacionPantalla.tsx",
];

test("volver: una flecha con nombre accesible «Volver», en el mismo lugar, sin migas", () => {
  const nav = leer("components/juegos/NavYump.tsx");
  assert.match(nav, /className="jt-volver" href=\{volver\} aria-label="Volver"/);
  assert.match(nav, /className="jt-volver" onClick=\{volver\} aria-label="Volver"/);
  assert.doesNotMatch(sinComentarios(nav), /history\.back|router\.back/);
  const css = leer("app/globals.css");
  assert.match(css, /\.jt-volver\{[^}]*width:44px;height:44px/);
  assert.match(css, /\.jt-volver:focus-visible\{outline:2px solid var\(--accent\)/);
  for (const p of [...PANTALLAS, "components/juegos/torneos/TorneoPiezas.tsx", "components/juegos/trivia/RankingPiezas.tsx", "components/juegos/vitrina/MiVitrinaPantalla.tsx"]) {
    assert.doesNotMatch(leer(p), /jt-migas|migas=|>Volver a |‹ Volver/, p);
  }
});

test("volver: destino interno fijo por pantalla (enlace directo o recarga incluidos)", () => {
  const destinos: [string, string][] = [
    ["components/juegos/AreaPantalla.tsx", "/"],
    ["components/juegos/trivia/TriviaPantalla.tsx", "/jugar"],
    ["components/juegos/trivia/RankingPantalla.tsx", "/jugar/trivia"],
    ["components/juegos/trivia/PremioPantalla.tsx", "/jugar/trivia"],
    ["components/juegos/VitrinaPantalla.tsx", "/jugar/trivia"],
    ["components/juegos/trivia/ArchivoPantalla.tsx", "/jugar/trivia"],
    ["components/juegos/torneos/MisTorneosPantalla.tsx", "/jugar/trivia"],
    ["components/juegos/torneos/TorneoPantalla.tsx", "/jugar/torneos"],
    ["components/juegos/torneos/CrearTorneoPantalla.tsx", "/jugar/torneos"],
    ["components/juegos/torneos/InvitacionPantalla.tsx", "/jugar/torneos"],
    ["components/juegos/vitrina/MiVitrinaPantalla.tsx", "/cuenta"],
  ];
  for (const [p, d] of destinos) assert.ok(leer(p).includes(`<NavYump volver="${d}"`), `${p} → ${d}`);
  // Partida y resultado vuelven a la portada: back real si se abrieron desde ella; si no, replace.
  const t = leer("components/juegos/trivia/TriviaPantalla.tsx");
  assert.match(t, /if \(desdePortada\.current\) \{ desdePortada\.current = false; router\.back\(\); \} else router\.replace\(ruta\);/);
  assert.equal((t.match(/<NavYump volver=\{aPortada\}/g) ?? []).length, 2);
});

test("Mi vitrina conserva su vuelta a Mi cuenta", () => {
  assert.ok(leer("components/juegos/vitrina/MiVitrinaPantalla.tsx").includes(`<NavYump volver="/cuenta" />`));
});

test("portada de Yump Play: hero a todo el ancho, fuera de la tarjeta y sin botón de juego", () => {
  const area = sinComentarios(leer("components/juegos/AreaPantalla.tsx"));
  const hero = area.slice(area.indexOf('<section className="jt-hero-area-img"'), area.indexOf("</section>"));
  assert.ok(area.indexOf("jt-hero-area-img") < area.indexOf('className="jt-wrap" style={{ maxWidth: 1100'), "el hero va fuera del contenedor angosto");
  assert.doesNotMatch(hero, /<Link|<button|href=/);
  const css = leer("app/globals.css");
  assert.match(css, /\.jt-hero-area-img\{width:100%;/);
  assert.match(css, /\.jt-hero-area-img img\{[^}]*object-fit:contain/);
  assert.doesNotMatch(area, /\.ranking\(|\.racha\(|<Racha|Competencia|torneo/i);
});

test("portada de Trivia Yump: un estado por situación, con los botones pedidos", () => {
  const t = leer("components/juegos/trivia/TriviaPantalla.tsx");
  for (const x of ["Jugar la trivia de hoy", "Continuar trivia", "Ya completaste la trivia de hoy", "Ver mi resultado", "Hoy no hay trivia nueva"]) assert.ok(t.includes(x), x);
  // «¡Que empiece la función!» sólo como bienvenida breve de la primera pregunta (no es un botón).
  assert.ok(!t.includes("Que empiece la función"));
  assert.match(leer("components/juegos/trivia/Recorrido.tsx"), /vista\.orden === 1 \? "¡Que empiece la función!"/);
  // Sin desafío: no promete uno próximo.
  const sin = t.slice(t.indexOf(`case "sin-desafio"`), t.indexOf(`case "anterior"`));
  assert.doesNotMatch(sin, /mañana|próximo/i);
});

test("la portada nunca muestra sola el resumen de las cinco respuestas; el resultado es a pedido", () => {
  const t = leer("components/juegos/trivia/TriviaPantalla.tsx");
  const portada = t.slice(t.indexOf("function Portada("));
  assert.doesNotMatch(portada, /<ResultadoTrivia|<Recorrido/);
  assert.match(t, /if \(vistaUrl === "resultado" && estado\.tipo === "terminada" && estado\.r\)/);
  // La partida sólo se muestra si ya está empezada: recargar nunca arranca un intento.
  assert.match(t, /if \(vistaUrl === "partida" && estado\.tipo === "empezada"\)/);
  // Durante la partida se avisa que el reloj sigue, sin impedir salir.
  assert.match(t, /si salís, el reloj no se detiene/);
});

test("explicaciones: «Cómo se juega» en un acordeón cerrado debajo de la acción", () => {
  const t = leer("components/juegos/trivia/TriviaPantalla.tsx");
  assert.ok(!t.includes("jt-opcion-modo"), "la caja «Partida competitiva» se retiró");
  assert.match(t, /<Acordeon titulo="Cómo se juega">/);
  assert.match(leer("components/juegos/NavYump.tsx"), /useState\(false\)[\s\S]*aria-expanded=\{abierto\}/);
  const portada = t.slice(t.indexOf("function Portada("));
  assert.ok(portada.indexOf("{desafio}") < portada.indexOf("<ComoSeJuega"));
});

test("aviso del ranking público: sólo dentro de «Cómo se juega», no en la portada", () => {
  const t = leer("components/juegos/trivia/TriviaPantalla.tsx");
  const aviso = "Tu nombre de perfil, avatar y resultados serán visibles en el ranking público de Trivia Yump.";
  assert.equal(t.split(aviso).length - 1, 1);
  const como = t.slice(t.indexOf("function ComoSeJuega("));
  assert.ok(como.indexOf(aviso) > 0 && como.indexOf(aviso) < como.indexOf("</Acordeon>"));
  assert.ok(t.indexOf("function ComoSeJuega(") < t.indexOf(aviso));
});

test("torneo: bienvenida en programado y en juego; nunca invita a jugar si terminó", () => {
  const t = leer("components/juegos/torneos/TorneoPantalla.tsx");
  assert.match(t, /titulo=\{bienvenida \? `Bienvenido al torneo “\$\{t\.nombre\}”` : t\.nombre\}/);
  assert.ok(t.includes("Poné a prueba tu lado cinéfilo. Cada acierto suma y cada segundo cuenta."));
  assert.match(t, /const bienvenida = t\.estado === "pendiente" \|\| t\.estado === "activo";/);
  // La trivia del día sólo aparece en un torneo en juego.
  assert.match(t, /\{participa && <TriviaDeHoy \/>\}/);
  assert.equal((t.match(/<TriviaDeHoy \/>/g) ?? []).length, 1);
  assert.ok(t.includes("Hasta entonces, la trivia diaria no suma a este torneo."));
  // Invitación: confirmación clara y sin el «‹ Invitación» que volvía a sí misma.
  const inv = leer("components/juegos/torneos/InvitacionPantalla.tsx");
  assert.ok(inv.includes("¿Confirmás tu participación?"));
  assert.doesNotMatch(inv, /migas=\{\[token \? rutaInvitacion/);
  // Nombres largos sin desborde.
  assert.match(leer("app/globals.css"), /\.jt-cab h1,\.jt-boleto h1,[^{]*\{overflow-wrap:anywhere\}/);
});

test("portada de Yump Play: «Juegos» en negrita, naranja de la paleta y con aire debajo", () => {
  assert.ok(leer("components/juegos/AreaPantalla.tsx").includes(`<h2 id="h-juegos" className="jt-titulo-juegos">Juegos</h2>`));
  assert.match(leer("app/globals.css"), /\.jt-titulo-juegos\{[^}]*font-weight:800;[^}]*color:var\(--accent\);margin:0 0 20px\}/);
});

test("portada de Trivia Yump: accesos con imagen, sin listar torneos; racha sin explicación", () => {
  const c = leer("components/juegos/trivia/CompetenciaTrivia.tsx");
  for (const [href, titulo] of [["/jugar/torneos", "Mis torneos"], ["/jugar/trivia/premio", "Don Tito de Oro"], ["/jugar/trivia/vitrina", "Vitrina de campeones"], ["/jugar/trivia/archivo", "Archivo de desafíos"]]) {
    assert.ok(c.includes(`{ href: "${href}", titulo: "${titulo}"`), titulo);
  }
  assert.doesNotMatch(c, /torneosMios|ResumenTorneos|MasDeTrivia|Reconocimiento personal/);
  // La vitrina de campeones es la pública de la trivia, no Mi vitrina.
  assert.doesNotMatch(c, /href: "\/cuenta\/vitrina"/);
  for (const f of ["mod-torneos", "mod-premio", "mod-vitrina", "mod-archivo"]) {
    assert.ok(existsSync(new URL(`../../public/juegos/trivia/${f}.webp`, import.meta.url)), f);
  }
  const css = leer("app/globals.css");
  assert.match(css, /\.jt-accesos\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /\.jt-acceso:focus-visible\{outline:3px solid var\(--accent\)/);
});

test("Don Tito de Oro: explicaciones en un único acordeón cerrado, abajo", () => {
  const p = leer("components/juegos/trivia/PremioPantalla.tsx");
  assert.equal((p.match(/<Acordeon /g) ?? []).length, 1);
  const acc = p.slice(p.indexOf('<Acordeon titulo="Sobre el Don Tito de Oro">'));
  for (const x of ["Qué recibe quien gana", "Cuándo se entrega", "Qué no incluye"]) assert.ok(acc.includes(x), x);
  const fuera = p.slice(0, p.indexOf("<Acordeon "));
  assert.doesNotMatch(fuera, /Qué recibe quien gana|Sin premios materiales/);
  assert.match(fuera, /<h1 id="tit-premio"[^>]*className="jt-premio-titulo">Don Tito de Oro<\/h1>/);
  assert.ok(fuera.includes("Ver la vitrina de campeones"));
});

test("ranking: movimiento respecto de ayer sólo con la referencia de la base (030)", () => {
  const sql = leer("supabase/migrations/030_trivia_ranking_movimiento.sql");
  assert.match(sql, /con_mov := not cerrado and m = actual;/);
  assert.match(sql, /rank\(\) over \(order by a\.aciertos desc, div\(a\.us \+ 99999, 100000\) asc\)/);
  assert.match(sql, /where t\.mes = m and d\.fecha < trivia_hoy_ar\(\)/);
  assert.doesNotMatch(sql, /create table|alter table|drop table|cron\./i);
  const down = leer("supabase/migrations/030_trivia_ranking_movimiento_down.sql");
  assert.doesNotMatch(down, /'ayer'|con_mov/);
  const r = leer("components/juegos/trivia/RankingPantalla.tsx");
  assert.equal((r.match(/Cambio respecto de ayer/g) ?? []).length, 1);
  assert.match(r, /const conMov = !!r\?\.con_movimiento;/);
});

test("áreas seguras: la barra de Yump Play baja con el inset del aparato, sin margen fijo ni duplicarlo", () => {
  const css = leer("app/globals.css");
  // El espacio sale del aparato (env(safe-area-inset-top) vía --safe-t), no de un número fijo.
  assert.match(css, /--safe-t:env\(safe-area-inset-top,0px\)/);
  assert.match(css, /\.jt-nav-cont\{[^}]*padding-top:var\(--safe-t\)/);
  // Donde ya hay TopBar (que suma --safe-t), no se agrega de nuevo.
  assert.match(css, /\.topbar~main \.jt-nav-cont\{padding-top:0\}/);
  assert.match(css, /\.topbar~main \.jt-nav-cont::before\{content:none\}/);
  // Velo de la barra de estado y subnav fijo debajo de ella.
  assert.match(css, /\.jt-nav-cont::before\{[^}]*position:fixed;top:0;[^}]*height:var\(--safe-t\)/);
  assert.match(css, /\.jt-subnav\{[^}]*position:sticky;top:var\(--safe-t\)/);
  // Ninguna regla de la barra usa un margen superior fijo para esquivar la barra de estado.
  assert.doesNotMatch(css, /\.jt-nav(-cont)?\{[^}]*(padding|margin)-top:\s*\d+px/);
  // Todas las pantallas del circuito usan la barra compartida.
  for (const p of PANTALLAS) assert.match(leer(p), /<NavYump /, p);
});
