import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claveMemoReco, crearMemo, tocarDatosReco, versionDatosReco, VIGENCIA_MEMO_MS } from "./reco-memo.ts";

test("la clave cambia con la cuenta, las plataformas, el Home y la versión de datos; no con el orden de plataformas", () => {
  const base = claveMemoReco("u1", ["n", "d", "m"], "movie:1,tv:2", 3);
  assert.equal(claveMemoReco("u1", ["m", "n", "d"], "movie:1,tv:2", 3), base);
  assert.notEqual(claveMemoReco("u2", ["n", "d", "m"], "movie:1,tv:2", 3), base);
  assert.notEqual(claveMemoReco("u1", ["n", "d"], "movie:1,tv:2", 3), base);
  assert.notEqual(claveMemoReco("u1", ["n", "d", "m"], "movie:1,tv:3", 3), base);
  assert.notEqual(claveMemoReco("u1", ["n", "d", "m"], "movie:1,tv:2", 4), base);
});

test("una escritura del usuario sube la versión: el riel guardado deja de servir", () => {
  const memo = crearMemo<string[]>();
  const antes = claveMemoReco("u1", ["n"], "h");
  memo.guardar(antes, ["movie:9"]);
  assert.deepEqual(memo.leer(antes), ["movie:9"]);
  const v = versionDatosReco();
  tocarDatosReco();
  assert.equal(versionDatosReco(), v + 1);
  assert.equal(memo.leer(claveMemoReco("u1", ["n"], "h")), undefined);
});

test("vence a los 5 minutos y guarda una sola entrada por cuenta y plataformas", () => {
  let t = 0;
  const memo = crearMemo<number>(VIGENCIA_MEMO_MS, () => t);
  memo.guardar("u1|n|0|h1", 1);
  memo.guardar("u1|n|0|h2", 2);           // otro Home de la misma cuenta: reemplaza
  assert.equal(memo.tamaño(), 1);
  assert.equal(memo.leer("u1|n|0|h1"), undefined);
  memo.guardar("u2|n|0|h1", 3);           // otra cuenta: convive
  assert.equal(memo.tamaño(), 2);
  t = VIGENCIA_MEMO_MS;
  assert.equal(memo.leer("u1|n|0|h2"), 2);
  t = VIGENCIA_MEMO_MS + 1;
  assert.equal(memo.leer("u1|n|0|h2"), undefined);
});

test("todas las escrituras que usa el recomendador invalidan el riel guardado", () => {
  const ud = readFileSync(new URL("./userdata.ts", import.meta.url), "utf8");
  for (const fn of ["setItem", "olvidarDescarte"]) {
    const cuerpo = ud.slice(ud.indexOf(`export async function ${fn}`), ud.indexOf("\nexport ", ud.indexOf(`export async function ${fn}`) + 10));
    assert.ok(cuerpo.includes("tocarDatosReco()"), fn);
  }
  const like = readFileSync(new URL("../components/LikeButton.tsx", import.meta.url), "utf8");
  assert.ok(like.includes("tocarDatosReco()"), "votar");
});
