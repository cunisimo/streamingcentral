// «Yump Play» · racha del INVITADO (P-08, aprobada el 24/11/2026). PURO.
// Es local: sale del registro del dispositivo (intentos-nucleo) y no se
// transfiere a una cuenta. Misma regla que la de la cuenta (trivia_racha, 027):
//   - cuenta un desafío diario COMPLETADO (las 5 entregadas), con errores o agotadas;
//   - una partida cerrada por abandono la corta;
//   - los días sin tanda no la cortan; el desafío de hoy, mientras está abierto,
//     tampoco;
//   - el archivo no suma (no deja registro de intento).
// No da puntos ni toca el ranking.
import type { Registros } from "./intentos-nucleo.ts";

/** Un día publicado: su fecha y si su desafío ya cerró (00:30 del día siguiente). */
export interface DiaPublicado { fecha: string; cerrado: boolean }

export function rachaInvitado(registros: Registros, dias: DiaPublicado[]): number {
  const porFecha = new Map<string, Registros[string]>();
  for (const r of Object.values(registros)) if (r.origen === "invitado") porFecha.set(r.fecha, r);
  const orden = [...dias].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  let n = 0;
  for (const d of orden) {
    const r = porFecha.get(d.fecha);
    if (r?.estado === "terminada" && r.resultado?.completa === true) n++;
    else if (!d.cerrado) continue;
    else break;
  }
  return n;
}

/** «Racha de 1 día» / «Racha de 6 días». */
export const textoRacha = (n: number) => `Racha de ${n} ${n === 1 ? "día" : "días"}`;
