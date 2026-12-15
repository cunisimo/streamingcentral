import assert from "node:assert/strict";
import test from "node:test";
import { accionesDe, avisos, calendario, faltantes, grupoDe, inicioIso, intercambiar, localAR, mananaA, mezclar, motivoValido, pasoListo, type DatosBorrador } from "./editorial.ts";

const t = (i: number) => ({ tipo: "movie" as const, tmdb_id: i, titulo: `T${i}`, anio: 2000, poster: null });
const completo: DatosBorrador = { nombre: "Noches de terror", tema: "Terror", bajada: "Las de miedo", portada: null, titulos: Array.from({ length: 16 }, (_, i) => t(i + 1)) };
const AHORA = Date.parse("2027-03-01T12:00:00-03:00");

test("hora de Argentina explícita: datetime-local ↔ ISO con -03:00", () => {
  assert.equal(inicioIso("2027-03-05T21:00"), "2027-03-05T21:00:00-03:00");
  assert.equal(inicioIso(""), "");
  assert.equal(inicioIso("mañana"), "");
  assert.equal(localAR("2027-03-06T00:00:00Z"), "2027-03-05T21:00");
  // A las 22 h de Argentina (ya es otro día en UTC), «mañana» sigue siendo el día argentino siguiente.
  assert.equal(mananaA(12, Date.parse("2027-03-01T22:30:00-03:00")), "2027-03-02T12:00");
});

test("calendario: cuatro rondas de 48 h y cierre 8 días después", () => {
  const c = calendario("2027-03-05T21:00:00-03:00")!;
  assert.deepEqual(c.rondas.map((r) => r.ronda), ["Octavos", "Cuartos", "Semifinales", "Final"]);
  assert.equal(Date.parse(c.rondas[1].abre) - Date.parse(c.rondas[0].abre), 48 * 3600_000);
  assert.equal(c.rondas[0].cierra, c.rondas[1].abre);
  assert.equal(Date.parse(c.cierre) - Date.parse("2027-03-05T21:00:00-03:00"), 8 * 24 * 3600_000);
  assert.equal(calendario(""), null);
});

test("faltantes: nombre y temática obligatorios, descripción opcional; impide programar incompleto, sin fecha, en el pasado o con cambios sin guardar", () => {
  assert.deepEqual(faltantes(completo, { sucio: false, inicio: "2027-03-05T21:00", ahora: AHORA }), []);
  assert.deepEqual(faltantes({ ...completo, bajada: "" }, { sucio: false, inicio: "2027-03-05T21:00", ahora: AHORA }), [], "la descripción es opcional");
  const f = faltantes({ ...completo, nombre: "ab", tema: "", bajada: " ", titulos: completo.titulos.slice(0, 9) }, { sucio: true, inicio: "", ahora: AHORA });
  assert.deepEqual(f.map((x) => x.texto), ["Falta el nombre (de 3 a 60 caracteres).", "Falta la temática.", "Faltan 7 participantes.", "Falta la fecha y hora de inicio.", "Hay cambios sin guardar."]);
  assert.deepEqual(f.map((x) => x.paso), [0, 0, 1, 4, 4]);
  assert.equal(faltantes(completo, { sucio: false, inicio: "2027-02-01T10:00", ahora: AHORA })[0].texto, "La fecha de inicio ya pasó.");
  assert.equal(faltantes({ ...completo, titulos: completo.titulos.slice(1) }, { sucio: false, inicio: "2027-03-05T21:00", ahora: AHORA })[0].texto, "Falta 1 participante.");
  assert.equal(avisos(completo).length, 1);
  assert.equal(avisos({ ...completo, portada: "ilustracion" }).length, 0);
  assert.equal(avisos({ ...completo, bajada: "" }).length, 2);
  assert.equal(pasoListo(0, { ...completo, bajada: "" }), true);
  assert.equal(pasoListo(0, completo), true);
  assert.equal(pasoListo(1, { ...completo, titulos: [] }), false);
});

test("cuadro: intercambiar dos lugares y mezclar sin perder ni repetir", () => {
  assert.deepEqual(intercambiar([1, 2, 3, 4], 0, 3), [4, 2, 3, 1]);
  assert.deepEqual(intercambiar([1, 2], 0, 5), [1, 2]);
  let k = 0;
  const m = mezclar(Array.from({ length: 16 }, (_, i) => i), () => ((k = (k * 7 + 3) % 11) / 11));
  assert.equal(new Set(m).size, 16);
  assert.notDeepEqual(m, Array.from({ length: 16 }, (_, i) => i));
});

test("grupos de la lista y acciones por estado", () => {
  assert.equal(grupoDe("en_juego"), "en_curso");
  assert.equal(grupoDe("borrador"), "borradores");
  assert.equal(grupoDe("terminado", true), "retirados");
  // Programado: no se edita; se desprograma primero.
  assert.deepEqual(accionesDe("programado", false), { editar: false, programar: false, desprogramar: true, cancelar: true, retirar: false, restaurar: false, duplicar: true, borrar: false });
  // En curso: sólo cancelar (retirar exige cancelar antes) y duplicar.
  assert.deepEqual(accionesDe("en_juego", false), { editar: false, programar: false, desprogramar: false, cancelar: true, retirar: false, restaurar: false, duplicar: true, borrar: false });
  assert.equal(accionesDe("terminado", false).cancelar, false, "un terminado conserva su resultado");
  assert.equal(accionesDe("terminado", false).retirar, true);
  assert.equal(accionesDe("cancelado", true).restaurar, true);
  assert.equal(accionesDe("cancelado", true).retirar, false);
  assert.equal(accionesDe("borrador", false).editar, true);
  assert.equal(motivoValido("  ok "), false);
  assert.equal(motivoValido("Problema de derechos"), true);
  assert.equal(motivoValido("x".repeat(201)), false);
});
