// «Yump Play»: catálogo del área y reglas puras del panel editorial de la trivia.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LIMITES_TRIVIA, REGLAS_RECOMENDADAS, claveComparacion, diasEntre, diasSinTanda, hayErrores,
  normalizarPregunta, nuevoIdOpcion, validarBorradorPregunta, validarPreguntaLista, validarTanda,
  type CamposPregunta, type PreguntaEnTanda,
} from "./editorial-nucleo.ts";
import { JUEGOS, NOMBRE_AREA, juegoPorId, juegosDisponibles, type Juego } from "../juegos/catalogo.ts";

const OK: CamposPregunta = {
  texto: "[PRUEBA] ¿Quién dirigió la película de prueba?",
  opciones: [
    { id: "op7k2m9x1q", texto: "Directora uno" },
    { id: "opz3n8w4r0", texto: "Director dos" },
    { id: "op5t6y7u8i", texto: "Directora tres" },
    { id: "op1a2s3d4f", texto: "Director cuatro" },
  ],
  correctaId: "op5t6y7u8i",
  explicacion: "[PRUEBA] Explicación breve.",
  fuenteNombre: "Fuente de prueba",
  fuenteUrl: "https://es.wikipedia.org/wiki/Prueba",
  titulos: [{ tipo: "movie", tmdbId: 278 }],
};
const con = (p: Partial<CamposPregunta>): CamposPregunta => ({ ...OK, ...p });

test("el área se llama «Yump Play» y la portada sólo lista juegos disponibles", () => {
  assert.equal(NOMBRE_AREA, "Yump Play");
  assert.deepEqual(juegosDisponibles().map((j) => j.id), ["trivia"]);
  // Mundialito tiene interruptor propio (034, nace apagado): sólo aparece con él encendido.
  assert.deepEqual(juegosDisponibles(undefined, { mundialito: true }).map((j) => j.id), ["trivia", "mundialito"]);
  assert.equal(juegoPorId("mundialito")?.premio, null, "Mundialito no premia a las personas");
  const futuro: Juego = { id: "trivia", nombre: "Otro", descripcion: "", ruta: "/jugar/otro", disponible: false, premio: null, imagen: "" };
  assert.equal(juegosDisponibles([...JUEGOS, futuro]).length, 1, "un juego no disponible no aparece (ni como «próximamente»)");
  assert.equal(juegoPorId("trivia")?.premio, "Don Tito de Oro");
  assert.equal(juegoPorId("nada"), null);
  for (const j of JUEGOS) assert.match(j.ruta, /^\/jugar\/[a-z-]+$/, "ruta fija, sin parámetros dinámicos");
});

test("una pregunta completa está lista; el borrador incompleto se puede guardar", () => {
  assert.deepEqual(validarPreguntaLista(OK), {});
  const vacia = normalizarPregunta({});
  assert.deepEqual(validarBorradorPregunta(vacia), {}, "un borrador vacío se guarda");
  const e = validarPreguntaLista(vacia);
  assert.ok(e.texto && e.opciones && e.correcta && e.explicacion);
  assert.equal(e.fuenteNombre, undefined, "la fuente no es obligatoria (E-01)");
});

test("4 opciones, distintas, con ids opacos y una correcta entre ellas", () => {
  assert.ok(validarPreguntaLista(con({ opciones: OK.opciones.slice(0, 3) })).opciones);
  assert.ok(validarBorradorPregunta(con({ opciones: [...OK.opciones, { id: "opextra001", texto: "x" }] })).opciones);
  const repetida = OK.opciones.map((o, i) => (i === 1 ? { ...o, texto: "  DIRECTORA   úno " } : o));
  assert.equal(validarPreguntaLista(con({ opciones: repetida })).opciones, "Hay dos opciones iguales.");
  assert.ok(validarBorradorPregunta(con({ opciones: OK.opciones.map((o, i) => (i === 0 ? { ...o, id: "a" } : o)) })).opciones,
    "un id corto como «a» delataría la posición");
  assert.ok(validarBorradorPregunta(con({ opciones: OK.opciones.map((o) => ({ ...o, id: "op7k2m9x1q" })) })).opciones);
  assert.ok(validarBorradorPregunta(con({ correctaId: "otraopcion1" })).correcta);
  assert.ok(validarPreguntaLista(con({ correctaId: "" })).correcta);
});

test("ids nuevos: 10 caracteres del alfabeto permitido y no se repiten", () => {
  const ids = new Set(Array.from({ length: 500 }, () => nuevoIdOpcion()));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[a-z0-9]{10}$/);
});

test("largos, fuente y títulos vinculados", () => {
  assert.ok(validarBorradorPregunta(con({ texto: "x".repeat(LIMITES_TRIVIA.texto + 1) })).texto);
  assert.ok(validarBorradorPregunta(con({ fuenteUrl: "javascript:alert(1)" })).fuenteUrl);
  assert.deepEqual(validarPreguntaLista(con({ fuenteNombre: "", fuenteUrl: "" })), {}, "E-01 aprobada: la fuente es OPCIONAL");
  assert.ok(validarPreguntaLista(con({ fuenteNombre: "", fuenteUrl: "" }), { ...REGLAS_RECOMENDADAS, fuenteObligatoria: true }).fuenteNombre, "el parámetro sigue funcionando");
  assert.ok(validarPreguntaLista(con({ fuenteNombre: "", fuenteUrl: "ftp://x" })).fuenteUrl, "si hay URL, se valida igual");
  assert.ok(validarBorradorPregunta(con({ titulos: [{ tipo: "movie", tmdbId: 1 }, { tipo: "movie", tmdbId: 1 }] })).titulos);
  assert.ok(validarBorradorPregunta(con({ titulos: [{ tipo: "movie", tmdbId: -3 }] })).titulos);
  assert.deepEqual(validarPreguntaLista(con({ titulos: [] })), {}, "vincular fichas es opcional");
});

test("normalizar: texto plano, sin controles ni saltos en las líneas", () => {
  const n = normalizarPregunta({ texto: "  ¿Hola\n mundo?\u0007 ", opciones: [{ id: " op7k2m9x1q ", texto: "<b>uno</b>" }], titulos: [{ tipo: "x", tmdbId: "5" }] });
  assert.equal(n.texto, "¿Hola mundo?");
  assert.equal(n.opciones[0].id, "op7k2m9x1q");
  assert.equal(n.opciones[0].texto, "<b>uno</b>", "no interpreta HTML: se muestra como texto");
  assert.equal(n.titulos[0].tmdbId, 5);
  assert.equal(claveComparacion("Él  ¡Señor!"), "el senor");
});

const preg = (i: number, usadaEn: string[] = []): PreguntaEnTanda => ({ id: `p${i}`, campos: OK, usadaEn });
const cinco = () => [1, 2, 3, 4, 5].map((i) => preg(i));

test("tanda: exactamente 5 preguntas listas, distintas, revisada y para un día futuro", () => {
  const hoy = "2026-11-21";
  assert.deepEqual(validarTanda({ fecha: "2026-11-22", preguntas: cinco(), revisada: true }, hoy), []);
  assert.ok(validarTanda({ fecha: "2026-11-21", preguntas: cinco(), revisada: true }, hoy).length, "no el día en curso");
  assert.ok(validarTanda({ fecha: "2026-11-22", preguntas: cinco().slice(0, 4), revisada: true }, hoy).length);
  assert.ok(validarTanda({ fecha: "2026-11-22", preguntas: [...cinco().slice(0, 4), preg(1)], revisada: true }, hoy).length);
  assert.ok(validarTanda({ fecha: "2026-11-22", preguntas: cinco(), revisada: false }, hoy).length);
  const noLista = cinco(); noLista[2] = { ...noLista[2], campos: con({ explicacion: "" }) };
  assert.deepEqual(validarTanda({ fecha: "2026-11-22", preguntas: noLista, revisada: true }, hoy), ["La pregunta 3 no está lista."]);
});

test("reuso (E-02 aprobada): 180 días desde la última publicación; nunca, si se configura así", () => {
  const hoy = "2026-11-21";
  const p = cinco(); p[0] = preg(1, ["2026-01-10"]);
  assert.equal(validarTanda({ fecha: "2026-11-22", preguntas: p, revisada: true }, hoy, { ...REGLAS_RECOMENDADAS, ventanaReusoDias: null }).length, 1);
  const r180 = REGLAS_RECOMENDADAS;
  assert.deepEqual(validarTanda({ fecha: "2026-11-22", preguntas: p, revisada: true }, hoy, r180), [], "316 días > 180");
  p[0] = preg(1, ["2026-10-01"]);
  assert.equal(validarTanda({ fecha: "2026-11-22", preguntas: p, revisada: true }, hoy, r180).length, 1);
  p[0] = preg(1, ["2026-11-22"]);
  assert.deepEqual(validarTanda({ fecha: "2026-11-22", preguntas: p, revisada: true }, hoy), [], "la propia fecha no cuenta como reuso");
  const n = normalizarPregunta({ titulos: [{ tipo: "movie", tmdbId: 278, nombre: " Sueños  de fuga ", anio: 1994 }] });
  assert.deepEqual(n.titulos[0], { tipo: "movie", tmdbId: 278, nombre: "Sueños de fuga", anio: 1994 }, "el título vinculado guarda nombre y año para el enlace");
});

test("calendario: días entre fechas y días sin tanda, cruzando meses y años", () => {
  assert.equal(diasEntre("2026-12-31", "2027-01-01"), 1);
  assert.equal(diasEntre("2026-03-01", "2026-02-28"), -1);
  assert.deepEqual(diasSinTanda("2026-11-29", "2026-12-02", ["2026-11-30", "2026-12-02"]), ["2026-11-29", "2026-12-01"]);
  assert.deepEqual(diasSinTanda("2026-12-30", "2027-01-01", []), ["2026-12-30", "2026-12-31", "2027-01-01"]);
  assert.equal(hayErrores({}), false);
});
