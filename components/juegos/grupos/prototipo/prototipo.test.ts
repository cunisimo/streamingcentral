// Etapa 3 · el prototipo de grupos y torneos es SÓLO para revisar: no es producto,
// no toca la base, no viaja en Android y no altera lo aprobado de la etapa 2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { excluidaDeApp } from "../../../../scripts/build-capacitor.mjs";
import { prototipoGruposHabilitado } from "../../../../lib/grupos/prototipo-habilitado.ts";

const leer = (rel: string) => readFileSync(new URL(`../../../../${rel}`, import.meta.url), "utf8");
const proto = leer("components/juegos/grupos/prototipo/PrototipoGrupos.tsx");
const datos = leer("components/juegos/grupos/prototipo/datos.ts");

test("guardas: 404 en producción y fuera del artefacto Android", () => {
  assert.equal(prototipoGruposHabilitado({ NODE_ENV: "production" }), false);
  assert.equal(prototipoGruposHabilitado({ NODE_ENV: "development" }), true);
  assert.match(leer("app/revision-local/grupos/page.tsx"), /if \(!prototipoGruposHabilitado\(\)\) notFound\(\);/);
  assert.equal(excluidaDeApp("revision-local/grupos/page.tsx"), true);
});

test("sin backend: el prototipo no consulta ni escribe en la base", () => {
  for (const src of [proto, datos]) {
    assert.doesNotMatch(src, /supabase|\.rpc\(|clienteTrivia|useClienteTrivia|fetch\(/);
  }
});

test("el reconocimiento del torneo nunca es el trofeo dorado del Don Tito de Oro", () => {
  assert.doesNotMatch(proto, /TROFEO|trofeo\.webp|trofeo-sm\.webp|jt-insignia"|jt-btn-oro/);
  assert.doesNotMatch(proto, /trofeo=\{(?!false\})/);
  assert.match(proto, /className=\{`jt-gr-medalla/);
});

test("cada torneo y clasificación identifica su juego", () => {
  assert.match(datos, /juego: JuegoTorneo/);
  assert.match(proto, /kicker=\{`Torneo · \$\{NOMBRE_JUEGO\.trivia\}`\}/);
  assert.match(proto, /function JuegoChip/);
});

test("lo aprobado no cambia: ni la subnavegación real de la trivia ni la portada de Yump Play", () => {
  assert.doesNotMatch(leer("components/juegos/trivia/RankingPiezas.tsx"), /Grupos|grupos/);
  const area = leer("components/juegos/AreaPantalla.tsx").replace(/^\s*\/\/.*$/gm, "");
  // (El texto alternativo aprobado del hero menciona «el ranking»: se miran las piezas, no las palabras.)
  assert.doesNotMatch(area, /Podio|CompetenciaTrivia|api\.ranking|\/grupos|Mis grupos/);
});

test("las decisiones pendientes se marcan como propuesta en pantalla", () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7]) assert.match(proto, new RegExp(`<Propuesta n=\\{${n}\\} />`), `falta la marca de la decisión ${n}`);
});
