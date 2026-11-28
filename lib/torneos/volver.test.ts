// Etapa 3: volver a la invitación después de iniciar sesión (lista blanca + vencimiento) y
// el App Link `/torneo/<token>`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CLAVE_VOLVER, VIGENCIA_VOLVER_MS, guardarVolver, tomarVolver, type Almacen } from "./volver.ts";
import { rutaDeEnlace } from "../enlaces-app.ts";

function memoria(): Almacen & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return { datos, getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => void datos.set(k, v), removeItem: (k) => void datos.delete(k) };
}

test("vuelta: guarda sólo una invitación válida y se consume una vez", () => {
  const a = memoria();
  guardarVolver("/jugar/torneos/invitacion/?c=Ab3dE6gH9jKl", a, 1000);
  assert.equal(tomarVolver(a, 2000), "/jugar/torneos/invitacion/?c=Ab3dE6gH9jKl");
  assert.equal(tomarVolver(a, 2000), null, "se borra al leerla");
  for (const malo of ["/admin", "https://evil.example/jugar/torneos/invitacion/?c=Ab3dE6gH9jKl", "//evil.example", "/jugar/torneos/invitacion/?c=x", "/jugar/torneos/invitacion/?c=Ab3dE6gH9jKl&otra=1"]) {
    guardarVolver(malo, a, 1000);
    assert.equal(a.datos.has(CLAVE_VOLVER), false, malo);
  }
});

test("vuelta: vence y se revalida al leer (un valor manipulado no navega)", () => {
  const a = memoria();
  guardarVolver("/jugar/torneos/invitacion/?c=Ab3dE6gH9jKl", a, 0);
  assert.equal(tomarVolver(a, VIGENCIA_VOLVER_MS + 1), null);
  a.setItem(CLAVE_VOLVER, JSON.stringify({ ruta: "/admin/top", hasta: Date.now() + 1e6 }));
  assert.equal(tomarVolver(a), null);
  a.setItem(CLAVE_VOLVER, "no es json");
  assert.equal(tomarVolver(a), null);
  assert.equal(tomarVolver(null), null);
});

test("App Link: /torneo/<token> abre la invitación; cualquier otra forma no navega", () => {
  assert.equal(rutaDeEnlace("https://app.yump.ar/torneo/Ab3dE6gH9jKl"), "/jugar/torneos/invitacion/?c=Ab3dE6gH9jKl");
  assert.equal(rutaDeEnlace("https://app.yump.ar/torneo/Ab3dE6gH9jKl/?utm=wa"), "/jugar/torneos/invitacion/?c=Ab3dE6gH9jKl");
  for (const malo of ["https://app.yump.ar/torneo/x", "https://app.yump.ar/torneo/Ab3dE6gH9jKl/otra", "http://app.yump.ar/torneo/Ab3dE6gH9jKl",
    "https://app.yump.ar.evil.com/torneo/Ab3dE6gH9jKl", "https://app.yump.ar/torneo/%2e%2e", "https://app.yump.ar/torneos/Ab3dE6gH9jKl"]) {
    assert.equal(rutaDeEnlace(malo), null, malo);
  }
});
