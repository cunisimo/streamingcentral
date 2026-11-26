// Etapa 3 · núcleo de torneos (PROPUESTA, docs/YUMP-PLAY-ETAPA3.md §3).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  campeones, clasificar, definitivoDesde, desafioCuenta, diaDelTorneo, estadoTorneo, iniciosPosibles,
  mensajeComoTexto, mensajeInvitacionTorneo, mesSiguienteCompleto, periodoTorneo, seSuperpone, textoPeriodo, urlInvitacion,
} from "./torneo-nucleo.ts";

test("duraciones: 7 y 15 días consecutivos desde mañana, extremos incluidos", () => {
  assert.deepEqual(periodoTorneo("semana", "2026-11-26"), { inicio: "2026-11-27", fin: "2026-12-03", dias: 7 });
  assert.deepEqual(periodoTorneo("quincena", "2026-11-26"), { inicio: "2026-11-27", fin: "2026-12-11", dias: 15 });
  assert.equal(textoPeriodo(periodoTorneo("semana", "2026-11-26")), "Del vie 27/11 al jue 3/12 · 7 días");
});

test("un torneo nunca empieza el mismo día en que se crea", () => {
  assert.throws(() => periodoTorneo("semana", "2026-11-26", "2026-11-26"));
  assert.deepEqual(periodoTorneo("semana", "2026-11-26", "2026-11-30"), { inicio: "2026-11-30", fin: "2026-12-06", dias: 7 });
  assert.equal(iniciosPosibles("2026-11-26")[0], "2026-11-27");
  assert.equal(iniciosPosibles("2026-11-26").length, 14);
});

test("un mes completo es el próximo mes calendario (28 a 31 días)", () => {
  assert.deepEqual(mesSiguienteCompleto("2026-11-26"), { inicio: "2026-12-01", fin: "2026-12-31", dias: 31 });
  assert.deepEqual(mesSiguienteCompleto("2026-12-01"), { inicio: "2027-01-01", fin: "2027-01-31", dias: 31 });
  assert.deepEqual(mesSiguienteCompleto("2027-01-15"), { inicio: "2027-02-01", fin: "2027-02-28", dias: 28 });
  assert.deepEqual(periodoTorneo("mes", "2026-11-26", "2026-11-30"), { inicio: "2026-12-01", fin: "2026-12-31", dias: 31 });
});

test("estados: pendiente, activo, 24 h en revisión y terminado", () => {
  const p = { inicio: "2026-11-11", fin: "2026-11-25", dias: 15 };
  assert.equal(estadoTorneo(p, "2026-11-10T23:59"), "pendiente");
  assert.equal(estadoTorneo(p, "2026-11-11T00:00"), "activo");
  assert.equal(estadoTorneo(p, "2026-11-25T23:59"), "activo");
  assert.equal(estadoTorneo(p, "2026-11-26T00:10"), "en_revision");
  assert.equal(estadoTorneo(p, "2026-11-27T00:00"), "terminado");
  assert.equal(definitivoDesde(p), "2026-11-27");
});

test("sólo cuentan los desafíos con fecha dentro del período, aunque cruce de mes", () => {
  const p = periodoTorneo("semana", "2026-11-26");
  assert.equal(desafioCuenta(p, "2026-11-26"), false);
  assert.equal(desafioCuenta(p, "2026-11-27"), true);
  assert.equal(desafioCuenta(p, "2026-12-03"), true);
  assert.equal(desafioCuenta(p, "2026-12-04"), false);
  assert.equal(diaDelTorneo(p, "2026-11-30"), 4);
  assert.equal(diaDelTorneo(p, "2026-12-04"), null);
});

test("mensaje de invitación: la estructura exacta del dueño con datos dinámicos", () => {
  const m = mensajeInvitacionTorneo("Semana de cine", 7, urlInvitacion("Ab3_x"));
  assert.equal(mensajeComoTexto(m),
    "¡Hola! Sumate al torneo \"Semana de cine\" que armé en Yump Play. 🏆\n\n" +
    "Son preguntas rápidas de cine y series, una vez al día por 7 días, y cada segundo cuenta. Respondé rápido y mirá si me pasás en la tabla 👇\n" +
    "https://app.yump.ar/g/Ab3_x");
});

test("clasificación: aciertos, luego menos tiempo; empate exacto comparte puesto; sin partidas, sin puesto", () => {
  const f = clasificar([
    { id: "a", nombre: "A", avatar: null, aciertos: 20, decimas: 900, partidas: 5 },
    { id: "b", nombre: "B", avatar: null, aciertos: 22, decimas: 1200, partidas: 5 },
    { id: "c", nombre: "C", avatar: null, aciertos: 20, decimas: 900, partidas: 4 },
    { id: "d", nombre: "D", avatar: null, aciertos: 20, decimas: 950, partidas: 5 },
    { id: "e", nombre: "E", avatar: null, aciertos: 0, decimas: 0, partidas: 0 },
  ]);
  assert.deepEqual(f.map((x) => [x.id, x.pos, x.empate]), [["b", 1, false], ["a", 2, true], ["c", 2, true], ["d", 4, false], ["e", null, false]]);
  assert.deepEqual(campeones(f).map((x) => x.id), ["b"]);
  assert.deepEqual(campeones(clasificar([{ id: "a", nombre: "A", avatar: null, aciertos: 3, decimas: 10, partidas: 1 }])), []);
});

test("los torneos de un grupo no se superponen", () => {
  const actual = { inicio: "2026-11-23", fin: "2026-11-29", dias: 7 };
  assert.equal(seSuperpone({ inicio: "2026-11-29", fin: "2026-12-05", dias: 7 }, [actual]), true);
  assert.equal(seSuperpone({ inicio: "2026-11-30", fin: "2026-12-06", dias: 7 }, [actual]), false);
});
