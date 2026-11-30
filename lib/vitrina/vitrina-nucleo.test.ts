// «Mi vitrina» (dueño, 27/11/2026): una tarjeta por juego con premios, la colección de cada
// juego agrupada por tipo, y cada victoria conservada por separado.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TIPOS_PREMIO, coleccionDeJuego, fechaLarga, mesYAnio, tarjetasVitrina, textoPremios, textoVictoria,
  type JuegoVitrina, type TipoPremio, type Victoria,
} from "./vitrina-nucleo.ts";

const TRIVIA: JuegoVitrina = { id: "trivia", nombre: "Trivia Yump" };
const OTRO: JuegoVitrina = { id: "otro", nombre: "Otro" };
const dt = (mes: string, fecha: string, compartido = false): Victoria => ({ id: `dt-${mes}`, juego: "trivia", tipo: "don-tito-oro", fecha, mes, compartido });
const to = (id: string, fecha: string): Victoria => ({ id, juego: "trivia", tipo: "torneo", fecha, evento: `Torneo ${id}` });

test("Mi vitrina: sólo los juegos con premios, con su total, en el orden del catálogo", () => {
  const vs = [dt("2026-10", "2026-11-02"), to("a", "2026-10-01"), to("b", "2026-09-01")];
  assert.deepEqual(tarjetasVitrina(vs, [OTRO, TRIVIA]), [{ juego: TRIVIA, total: 3 }]);
  assert.deepEqual(tarjetasVitrina([], [TRIVIA, OTRO]), [], "sin premios: ninguna tarjeta (estado vacío)");
});

test("colección: agrupa por tipo sin combinar victorias; la más reciente primero", () => {
  const vs = [dt("2026-06", "2026-07-02"), to("a", "2026-10-07"), dt("2026-10", "2026-11-02"), to("b", "2026-11-17"), dt("2026-08", "2026-09-02", true)];
  const g = coleccionDeJuego(vs, "trivia");
  assert.deepEqual(g.map((x) => [x.tipo.id, x.cantidad]), [["don-tito-oro", 3], ["torneo", 2]]);
  assert.deepEqual(g[0].victorias.map((v) => v.mes), ["2026-10", "2026-08", "2026-06"]);
  assert.deepEqual(g[1].victorias.map((v) => v.id), ["b", "a"]);
  // Agrupar es presentación: cada victoria sigue ahí, una por una.
  assert.equal(g.reduce((n, x) => n + x.victorias.length, 0), vs.length);
  for (const x of g) assert.equal(x.cantidad, x.victorias.length);
});

test("colección: un tipo sin victorias no aparece y una victoria de tipo desconocido no se pierde", () => {
  const vs = [to("a", "2026-10-07"), { id: "z", juego: "trivia", tipo: "nuevo", fecha: "2026-11-01", evento: "Algo" }];
  const g = coleccionDeJuego(vs, "trivia");
  assert.deepEqual(g.map((x) => x.tipo.id), ["torneo", "nuevo"]);
  assert.equal(g[1].tipo.nombre, "Otros premios");
});

test("preparada para otros juegos: cada juego trae sus propios tipos, sin tocar la vitrina", () => {
  const tipos: TipoPremio[] = [...TIPOS_PREMIO, { juego: "otro", id: "x", nombre: "Premio X", distincion: "generica", forma: "evento" }];
  const vs = [to("a", "2026-10-07"), { id: "o1", juego: "otro", tipo: "x", fecha: "2026-11-01", evento: "E" }];
  assert.deepEqual(tarjetasVitrina(vs, [TRIVIA, OTRO]).map((t) => [t.juego.id, t.total]), [["trivia", 1], ["otro", 1]]);
  assert.deepEqual(coleccionDeJuego(vs, "otro", tipos).map((x) => x.tipo.nombre), ["Premio X"]);
  assert.deepEqual(coleccionDeJuego(vs, "trivia", tipos).map((x) => x.tipo.id), ["torneo"]);
});

test("catálogo actual: sólo los premios que existen, con el oro sólo para el Don Tito de Oro", () => {
  assert.deepEqual(TIPOS_PREMIO.map((t) => `${t.juego}:${t.id}:${t.distincion}`), ["trivia:don-tito-oro:oro", "trivia:torneo:medalla"]);
});

test("cómo se lee cada victoria: premio mensual con mes y año; torneo con nombre y fecha", () => {
  const [oro, torneo] = TIPOS_PREMIO;
  assert.deepEqual(textoVictoria(dt("2026-10", "2026-11-02"), oro), { principal: "Octubre de 2026", secundario: null });
  assert.deepEqual(textoVictoria(dt("2026-08", "2026-09-02", true), oro), { principal: "Agosto de 2026", secundario: "Compartido" });
  assert.deepEqual(textoVictoria(to("a", "2026-11-08"), torneo), { principal: "Torneo a", secundario: "8 de noviembre de 2026" });
  assert.equal(mesYAnio("2026-01"), "Enero de 2026");
  assert.equal(fechaLarga("2026-12-31"), "31 de diciembre de 2026");
  assert.equal(textoPremios(1), "1 premio");
  assert.equal(textoPremios(8), "8 premios");
});
