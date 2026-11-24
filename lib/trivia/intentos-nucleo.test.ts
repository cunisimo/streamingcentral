// «Yump Play»: intento diario (regla del dueño, 21/11/2026, docs/YUMP-PLAY.md P-10).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  CLAVE_INTENTOS, _reiniciarMemoria, actualizarInvitado, decidirIntento, esCompetitiva, leerIntentos,
  marcarInicioCuenta, podar, puedeEmpezar, registrarInicioInvitado, type Store,
} from "./intentos-nucleo.ts";

const HOY = "2026-11-21";
function storeMem(): Store & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return { datos, getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => { datos.set(k, v); } };
}
const roto: Store = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); } };
beforeEach(() => _reiniciarMemoria());

// Los siete recorridos pedidos, en la parte que decide este módulo. Que el
// reloj no se reinicie y que la base no duplique se prueban con el backend.
test("1 · el invitado que recarga recupera su intento, no empieza otro", () => {
  const s = storeMem();
  assert.equal(registrarInicioInvitado(s, "47", HOY, HOY), true, "el bloqueo se registra al empezar");
  actualizarInvitado(s, "47", { token: "t1", estado: "en-curso" });
  const local = leerIntentos(s)["47"]; // lo que ve la pestaña nueva después de recargar
  assert.equal(local.token, "t1");
  assert.equal(decidirIntento({ conSesion: false, competitiva: null, local }), "seguir-invitado");
  assert.equal(registrarInicioInvitado(s, "47", HOY, HOY), false, "no hay segundo inicio");
});

test("2 · el invitado que terminó e inicia sesión no puede empezar otro intento", () => {
  const s = storeMem();
  registrarInicioInvitado(s, "47", HOY, HOY);
  actualizarInvitado(s, "47", { estado: "terminada", resultado: { aciertos: 3, decimas: 712 } });
  const d = decidirIntento({ conSesion: true, competitiva: null, local: leerIntentos(s)["47"] });
  assert.equal(d, "ver-invitado");
  assert.equal(puedeEmpezar(d), false);
  assert.equal(esCompetitiva(d), false);
});

test("3 · iniciar sesión en plena partida de invitado la deja como invitado", () => {
  const s = storeMem();
  registrarInicioInvitado(s, "47", HOY, HOY);
  const d = decidirIntento({ conSesion: true, competitiva: null, local: leerIntentos(s)["47"] });
  assert.equal(d, "seguir-invitado");
  assert.equal(esCompetitiva(d), false, "no se convierte");
  marcarInicioCuenta(s, "47", HOY, HOY);
  assert.equal(leerIntentos(s)["47"].origen, "invitado", "una marca de cuenta no pisa el intento del invitado");
});

test("4 · cerrar sesión no habilita otro intento en ese entorno", () => {
  const inv = storeMem(); registrarInicioInvitado(inv, "47", HOY, HOY);
  assert.equal(decidirIntento({ conSesion: false, competitiva: null, local: leerIntentos(inv)["47"] }), "seguir-invitado");
  const cta = storeMem(); marcarInicioCuenta(cta, "47", HOY, HOY);
  assert.equal(decidirIntento({ conSesion: false, competitiva: null, local: leerIntentos(cta)["47"] }), "usado-por-cuenta");
  assert.equal(registrarInicioInvitado(cta, "47", HOY, HOY), false);
  // Otra cuenta en el mismo dispositivo sí puede competir: eso lo decide el servidor.
  assert.equal(decidirIntento({ conSesion: true, competitiva: null, local: leerIntentos(cta)["47"] }), "libre");
});

test("5 · la cuenta con partida competitiva recupera la original, aunque haya invitado local", () => {
  const s = storeMem(); registrarInicioInvitado(s, "47", HOY, HOY);
  const local = leerIntentos(s)["47"];
  assert.equal(decidirIntento({ conSesion: true, competitiva: { terminada: false }, local }), "retomar-competitiva");
  assert.equal(decidirIntento({ conSesion: true, competitiva: { terminada: true }, local }), "ver-competitiva");
  assert.equal(leerIntentos(s)["47"].origen, "invitado", "el registro del invitado no se toca");
});

test("6 · un desafío distinto no queda bloqueado", () => {
  const s = storeMem(); registrarInicioInvitado(s, "47", HOY, HOY);
  assert.equal(decidirIntento({ conSesion: false, competitiva: null, local: leerIntentos(s)["48"] ?? null }), "libre");
  assert.equal(registrarInicioInvitado(s, "48", "2026-11-22", "2026-11-22"), true);
});

test("7 · el archivo no pasa por el bloqueo", () => {
  // El archivo no lee ni escribe el registro: jugar uno no deja nada.
  const s = storeMem();
  assert.equal(s.datos.size, 0);
  assert.equal(decidirIntento({ conSesion: false, competitiva: null, local: null }), "libre");
});

test("storage roto: el bloqueo sigue en memoria dentro de la pestaña", () => {
  assert.equal(registrarInicioInvitado(roto, "47", HOY, HOY), true);
  assert.equal(registrarInicioInvitado(roto, "47", HOY, HOY), false);
  assert.equal(leerIntentos(roto)["47"].estado, "iniciando");
});

test("lectura defensiva: JSON roto o adulterado no libera ni rompe", () => {
  const s = storeMem();
  s.datos.set(CLAVE_INTENTOS, "{no es json");
  assert.deepEqual(leerIntentos(s), {});
  s.datos.set(CLAVE_INTENTOS, JSON.stringify({ "47": { origen: "invitado", fecha: HOY }, "48": { origen: "admin", fecha: HOY }, "49": { origen: "cuenta", fecha: "ayer" } }));
  const r = leerIntentos(s);
  assert.deepEqual(Object.keys(r), ["47"]);
  assert.equal(r["47"].estado, "en-curso", "un invitado sin estado cuenta como en curso, nunca como libre");
});

test("el registro sólo guarda lo necesario: sin datos de la cuenta (decisión del 21/11)", () => {
  const s = storeMem();
  s.datos.set(CLAVE_INTENTOS, JSON.stringify({
    "47": { origen: "cuenta", fecha: HOY, userId: "uuid-de-la-cuenta", email: "x@y.z", alias: "Pepa", estado: "terminada", token: "t" },
    "48": { origen: "invitado", fecha: HOY, estado: "en-curso", token: "t", userId: "uuid", nombre: "Pepa" },
  }));
  marcarInicioCuenta(s, "49", HOY, HOY); // reescribe el registro saneado
  const guardado = JSON.parse(s.datos.get(CLAVE_INTENTOS)!) as Record<string, Record<string, unknown>>;
  assert.deepEqual(Object.keys(guardado["47"]).sort(), ["fecha", "origen"]);
  assert.deepEqual(Object.keys(guardado["49"]).sort(), ["fecha", "origen"]);
  assert.deepEqual(Object.keys(guardado["48"]).sort(), ["estado", "fecha", "origen", "token"]);
  // La baja de una cuenta no toca este registro: el bloqueo sigue.
  assert.equal(decidirIntento({ conSesion: false, competitiva: null, local: leerIntentos(s)["48"] }), "seguir-invitado");
  assert.equal(registrarInicioInvitado(s, "48", HOY, HOY), false);
});

test("un intento terminado no vuelve atrás y el origen no cambia", () => {
  const s = storeMem(); registrarInicioInvitado(s, "47", HOY, HOY);
  actualizarInvitado(s, "47", { estado: "terminada" });
  actualizarInvitado(s, "47", { estado: "en-curso", token: "viejo" });
  assert.equal(leerIntentos(s)["47"].estado, "terminada");
  assert.equal(actualizarInvitado(s, "50", { estado: "en-curso" }), false, "sin registro no se crea uno");
});

test("poda: se conservan los últimos 40 días (racha local del invitado)", () => {
  const r = { "40": { origen: "invitado" as const, fecha: "2026-10-11", estado: "terminada" as const }, "41": { origen: "cuenta" as const, fecha: "2026-10-12" } };
  assert.deepEqual(Object.keys(podar(r, HOY)), ["41"]);
});
