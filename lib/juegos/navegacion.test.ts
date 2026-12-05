// «Yump Play» · navegación y portadas (05/12/2026). Pruebas ESTRUCTURALES sobre el código: fijan
// lo que pidió el dueño para que una edición futura no lo deshaga en silencio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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

test("navegación compacta: Inicio de Yump, Yump Play y Trivia Yump, con texto (no sólo un logo)", () => {
  const nav = leer("components/juegos/NavYump.tsx");
  assert.match(nav, /href="\/"[\s\S]*Inicio<span className="jt-nav-largo"> de Yump<\/span>/);
  assert.match(nav, /href="\/jugar" aria-current/);
  assert.match(nav, /href="\/jugar\/trivia" aria-current[^>]*>Trivia Yump<\/Link>/);
  assert.match(nav, /aria-label="Navegación de Yump Play"/);
  // Tamaño táctil y foco visible.
  const css = leer("app/globals.css");
  assert.match(css, /\.jt-nav-l\{[^}]*min-height:44px/);
  assert.match(css, /\.jt-nav-l:focus-visible\{outline:2px solid var\(--accent\)/);
});

test("cada pantalla de /jugar tiene la salida al Inicio de Yump", () => {
  for (const p of PANTALLAS) assert.match(leer(p), /<NavYump\b/, p);
});

test("Mi vitrina conserva su vuelta a Mi cuenta", () => {
  assert.match(leer("components/juegos/vitrina/MiVitrinaPantalla.tsx"), /migas=\{\["\/cuenta", "Mi cuenta"\]\}/);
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
  // «Volver a Trivia Yump» desde la partida y el resultado.
  assert.match(t, /onClick=\{\(\) => ir\(null\)\}>Volver a Trivia Yump<\/button>/);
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
