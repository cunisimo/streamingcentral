// «Quizás buscabas…»: las reglas puras de lib/busqueda-tolerancia.ts. Los
// casos salen de consultas reales probadas contra TMDB el 05/12/2026.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cercania, convieneSugerir, distancia, elegirSugerencias, normalizar, variantes, MAX_SUGERENCIAS,
} from "./busqueda-tolerancia.ts";

test("normalizar: mayúsculas, tildes, signos y espacios de más", () => {
  assert.equal(normalizar("  El   PÁDRINO: parte II "), "el padrino parte ii");
  assert.equal(normalizar("¡Relatos salvajes!"), "relatos salvajes");
});

test("distancia: una letra de menos, de más, cambiada o dos invertidas valen 1", () => {
  assert.equal(distancia("interstelar", "interstellar"), 1, "falta una");
  assert.equal(distancia("matrixx", "matrix"), 1, "sobra una");
  assert.equal(distancia("titanuc", "titanic"), 1, "cambiada");
  assert.equal(distancia("stranger thnigs", "stranger things"), 1, "invertidas");
  assert.equal(distancia("avengres", "avengers"), 1, "invertidas");
  assert.ok(distancia("matrix", "batman") > 1);
});

test("convieneSugerir: sólo con pocos títulos, consulta de ≥ 5 letras y sin números", () => {
  assert.equal(convieneSugerir("intersellar", 0), true);
  assert.equal(convieneSugerir("interstelar", 2), true, "2 títulos chicos: igual se sugiere aparte");
  assert.equal(convieneSugerir("batman", 24), false, "con resultados de sobra no se gasta nada");
  assert.equal(convieneSugerir("hulk", 0), false, "muy corta: una letra cambiada ya es otra palabra");
  assert.equal(convieneSugerir("titanc", 0), false, "6 letras: daba «Titanes», ruido");
  assert.equal(convieneSugerir("1917", 0), false, "números: no se adivina");
});

test("variantes: recorta la palabra larga a su mitad y descarta lo que sigue; como mucho dos", () => {
  assert.deepEqual(variantes("intersellar"), ["inters"]);
  assert.deepEqual(variantes("volver al futro"), ["vol", "volver al fut"]);
  assert.deepEqual(variantes("el secreto de sus ojso"), ["el secr", "el secreto de sus ojs"]);
  assert.ok(variantes("la casa de papel de lujo").length <= 2);
});

test("cercania: título entero o su comienzo, pero el comienzo termina en un límite de palabra", () => {
  assert.equal(cercania("piratas del carive", "Piratas del Caribe: La maldición del Perla Negra"), 1);
  assert.equal(cercania("el padrno", "El Padrino"), 1);
  // 🔴 «titanc» no es «Titanes»: «titane» está a 1, pero no termina en palabra.
  assert.ok(cercania("titanc", "Titanes") > 1);
});

const c = (id: number, nombres: string[], popularidad = 1) =>
  ({ item: id, clave: `movie:${id}`, nombres, popularidad });

test("elegirSugerencias: sólo distancia ≤ 1, la más parecida y después la más popular", () => {
  const r = elegirSugerencias("intersellar", [
    c(1, ["Interstellar Wars", "Interstellar Wars"], 12),
    c(2, ["Interestelar", "Interstellar"], 90),
    c(3, ["Intersección", "Intersection"], 50),
  ], new Set());
  // Las dos primeras están a 1 (por el original y por el comienzo); gana la más
  // popular. «Intersección» queda lejos.
  assert.deepEqual(r, [2, 1]);
});

test("elegirSugerencias: una mucho menos conocida que la mejor es ruido y no se muestra", () => {
  const r = elegirSugerencias("interstelar", [c(1, ["Ella Interestelar", "Interstellar Ella"], 0.5), c(2, ["Interestelar", "Interstellar"], 30)], new Set());
  assert.deepEqual(r, [2]);
});

test("elegirSugerencias: nunca repite lo que la búsqueda original ya muestra", () => {
  const r = elegirSugerencias("interstelar", [c(1, ["Interstelar"]), c(2, ["Interestelar", "Interstellar"], 90)], new Set(["movie:1"]));
  assert.deepEqual(r, [2]);
});

test("elegirSugerencias: nada parecido → nada (no se inventan sugerencias)", () => {
  assert.deepEqual(elegirSugerencias("zzqxvw", [c(1, ["Zorro"]), c(2, ["Zoolander"])], new Set()), []);
});

test("elegirSugerencias: tope de sugerencias", () => {
  const muchos = Array.from({ length: 8 }, (_, i) => c(i, [`Avengers ${i}`], i));
  assert.equal(elegirSugerencias("avengres", muchos.map((m, i) => ({ ...m, nombres: ["Avengers"], clave: `movie:${i}` })), new Set()).length, MAX_SUGERENCIAS);
});

// --- Caso del dueño (05/12/2026): palabra incompleta + un error -------------

test("🔴 «interestella»: última palabra incompleta con una letra de más → cerca de Interestelar y de Interstellar", () => {
  assert.equal(cercania("interestella", "Interestelar"), 1, "«interestel(a)» + una l de más");
  assert.equal(cercania("interestella", "Interstellar"), 1, "el original: «inter(e)stella»");
  // Antes del arreglo daba 2 contra los dos: el comienzo sólo se probaba cortado en un espacio.
});

test("«interestella» elige Interestelar entre lo que trae la variante «intere», sin sumar ruido", () => {
  // Candidatos reales de TMDB para «intere» (página 1), recortados.
  const r = elegirSugerencias("interestella", [
    c(1, ["Intereses ocultos", "Hidden Interests"], 3),
    c(157336, ["Interestelar", "Interstellar"], 30),
    c(3, ["Interestatal 60", "Interstate 60"], 2),
    c(4, ["Interferencia", "Interference"], 4),
  ], new Set());
  assert.deepEqual(r, [157336]);
});

test("las otras formas siguen bien: exacto, original, incompleta sin error", () => {
  assert.equal(cercania("interestelar", "Interestelar"), 0);
  assert.equal(cercania("interstellar", "Interstellar"), 0);
  assert.equal(cercania("interestellar", "Interestelar"), 1);
  assert.equal(cercania("interestel", "Interestelar"), 0, "prefijo exacto dentro de la palabra");
});
