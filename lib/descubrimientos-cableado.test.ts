// Cableado del piso de descubrimientos en lib/home.ts. lib/home.ts es
// `server-only` y depende de TMDB, así que se verifica sobre el fuente (como los
// demás tests de cableado); la lógica se prueba en lib/descubrimientos.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// El checkout puede tener CRLF (core.autocrlf): se normaliza antes de buscar.
const home = readFileSync("lib/home.ts", "utf8").replace(/\r\n/g, "\n");
const cuerpo = (nombre: string) => {
  const i = home.indexOf(`function ${nombre}(`);
  assert.ok(i >= 0, `falta ${nombre}`);
  const j = home.indexOf("\n}\n", i);
  return home.slice(i, j);
};

test("el piso usa el módulo puro y el interruptor RIELES_DESCUBRIMIENTOS", () => {
  assert.match(home, /from "\.\/descubrimientos"/);
  assert.match(home, /descubrimientosActivos\(\)/);
  assert.match(home, /aplicarPisoDescubrimientos\(/);
});

test("sólo los rieles de género llevan piso: miniseries no", () => {
  assert.match(cuerpo("genreRail"), /idsDescubrimiento\(/);
  assert.doesNotMatch(cuerpo("miniseriesRail"), /idsDescubrimiento|descubrimiento/i);
});

test("el piso NO pide páginas nuevas: sólo reusa el pool que quedó del riel", () => {
  const armar = cuerpo("armarRiel");
  const i = armar.indexOf("aplicarPisoDescubrimientos(");
  assert.ok(i > 0);
  // Entre el final del bucle y el piso no puede haber otra página extra.
  const tramo = armar.slice(armar.lastIndexOf("while (out.length < limite)"), i);
  const despuesDelBucle = tramo.slice(tramo.indexOf("\n  }\n"));
  assert.doesNotMatch(despuesDelBucle, /pedirExtra\(|pedirPaginaExtra\(|categoryCandidates\(/);
});

test("el tope de sagas se puede liberar, y el piso lo recibe para no romperlo", () => {
  assert.match(cuerpo("topeDeSagas"), /liberar/);
  assert.match(cuerpo("armarRiel"), /liberar:/);
});

test("los contadores de supervivencia salen en el log [home] DESCUBRIMIENTOS", () => {
  assert.match(home, /contarSupervivencia\(/);
  assert.match(home, /\[home\] DESCUBRIMIENTOS/);
});
