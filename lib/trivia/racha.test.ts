import assert from "node:assert/strict";
import { test } from "node:test";
import type { Registros } from "./intentos-nucleo.ts";
import { rachaInvitado, textoRacha } from "./racha-nucleo.ts";

const completo = (fecha: string) => ({ origen: "invitado" as const, fecha, estado: "terminada" as const, resultado: { aciertos: 2, decimas: 300, completa: true } });

test("racha local: completados seguidos, aunque tengan errores", () => {
  const r: Registros = { "1": completo("2026-11-20"), "2": completo("2026-11-21"), "3": completo("2026-11-22") };
  assert.equal(rachaInvitado(r, [{ fecha: "2026-11-20", cerrado: true }, { fecha: "2026-11-21", cerrado: true }, { fecha: "2026-11-22", cerrado: true }]), 3);
});

test("racha local: el día sin tanda no corta; el de hoy abierto tampoco", () => {
  const r: Registros = { "1": completo("2026-11-19"), "2": completo("2026-11-21") };
  // 20/11 sin tanda (no está en la lista) y 22/11 abierto sin jugar.
  assert.equal(rachaInvitado(r, [{ fecha: "2026-11-19", cerrado: true }, { fecha: "2026-11-21", cerrado: true }, { fecha: "2026-11-22", cerrado: false }]), 2);
});

test("racha local: un abandono o un día publicado sin jugar la cortan", () => {
  const abandono: Registros = { "1": completo("2026-11-20"), "2": { ...completo("2026-11-21"), resultado: { aciertos: 1, decimas: 900, completa: false } } };
  assert.equal(rachaInvitado(abandono, [{ fecha: "2026-11-20", cerrado: true }, { fecha: "2026-11-21", cerrado: true }]), 0);
  const sinJugar: Registros = { "1": completo("2026-11-20") };
  assert.equal(rachaInvitado(sinJugar, [{ fecha: "2026-11-20", cerrado: true }, { fecha: "2026-11-21", cerrado: true }]), 0);
  // En curso (sin terminar) y ya cerrado: corta.
  const enCurso: Registros = { "1": completo("2026-11-20"), "2": { origen: "invitado", fecha: "2026-11-21", estado: "en-curso" } };
  assert.equal(rachaInvitado(enCurso, [{ fecha: "2026-11-20", cerrado: true }, { fecha: "2026-11-21", cerrado: true }]), 0);
});

test("racha local: las marcas de cuenta no cuentan (no se transfiere) y el texto", () => {
  const r: Registros = { "1": { origen: "cuenta", fecha: "2026-11-21" } };
  assert.equal(rachaInvitado(r, [{ fecha: "2026-11-21", cerrado: true }]), 0);
  assert.equal(textoRacha(1), "Racha de 1 día");
  assert.equal(textoRacha(6), "Racha de 6 días");
});
